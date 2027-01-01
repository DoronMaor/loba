package transit

import (
	"archive/zip"
	"context"
	"fmt"
	"math"
	"os"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func copyShapes(ctx context.Context, tx pgx.Tx, version int64, file *zip.File) error {
	if file != nil && file.UncompressedSize64 > 0 {
		if _, err := copyScheduleTable(ctx, tx, version, file, "gtfs_shape_points",
			[]string{"shape_id", "point_sequence", "longitude", "latitude"}, shapeValues); err != nil {
			return fmt.Errorf("import shapes.txt: %w", err)
		}
	}
	_, err := tx.Exec(ctx, "UPDATE dataset_versions SET shapes_imported = TRUE WHERE id = $1", version)
	return err
}

func shapeValues(value func(string) string) ([]any, error) {
	id := value("shape_id")
	sequence, sequenceErr := strconv.Atoi(value("shape_pt_sequence"))
	lon, lonErr := strconv.ParseFloat(value("shape_pt_lon"), 64)
	lat, latErr := strconv.ParseFloat(value("shape_pt_lat"), 64)
	if id == "" || sequenceErr != nil || sequence < 0 || lonErr != nil || latErr != nil ||
		math.IsNaN(lon) || math.IsNaN(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90 {
		return nil, fmt.Errorf("invalid shape point")
	}
	return []any{id, sequence, lon, lat}, nil
}

// BackfillActiveShapes imports geometry from the archived feed without replacing schedules.
func BackfillActiveShapes(ctx context.Context, pool *pgxpool.Pool) error {
	return backfillArchive(ctx, pool, false)
}

func BackfillActiveLabels(ctx context.Context, pool *pgxpool.Pool) error {
	return backfillArchive(ctx, pool, true)
}

func backfillArchive(ctx context.Context, pool *pgxpool.Pool, labels bool) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(481124)"); err != nil {
		return err
	}
	var version int64
	var imported bool
	err = tx.QueryRow(ctx, `SELECT id, shapes_imported FROM dataset_versions
		WHERE source_name = 'mot_israel_gtfs' AND status = 'active' ORDER BY id DESC LIMIT 1`).Scan(&version, &imported)
	if err != nil || (imported && !labels) {
		return err
	}

	archive, err := os.CreateTemp("", "loba-gtfs-shapes-*.zip")
	if err != nil {
		return err
	}
	defer os.Remove(archive.Name())
	defer archive.Close()
	rows, err := tx.Query(ctx, `SELECT content FROM gtfs_archive_parts
		WHERE dataset_version_id = $1 ORDER BY part_number`, version)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var part []byte
		if err = rows.Scan(&part); err == nil {
			_, err = archive.Write(part)
		}
		if err != nil {
			rows.Close()
			return err
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	info, err := archive.Stat()
	if err != nil {
		return err
	}
	reader, err := zip.NewReader(archive, info.Size())
	if err != nil {
		return fmt.Errorf("open archived GTFS feed: %w", err)
	}
	if labels {
		files := make(map[string]*zip.File)
		for _, file := range reader.File {
			files[file.Name] = file
		}
		if err := populateLabels(ctx, tx, version, files); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	var shapes *zip.File
	for _, file := range reader.File {
		if file.Name == "shapes.txt" {
			shapes = file
			break
		}
	}
	if err := copyShapes(ctx, tx, version, shapes); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
