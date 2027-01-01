package transit

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/csv"
	"encoding/hex"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const DefaultIsraelGTFSURL = "https://gtfs.mot.gov.il/gtfsfiles/israel-public-transportation.zip"

type IngestResult struct {
	VersionID int64
	Checksum  string
	Skipped   bool
	Agencies  int
	Stops     int
	Routes    int
}

// IngestGTFSFromURL checks the feed's HTTP Last-Modified header before downloading
// the archive, then validates checksum, bulk-loads static transit data into a new
// dataset_version, and atomically activates it.
func IngestGTFSFromURL(ctx context.Context, pool *pgxpool.Pool, rawURL string, logger *slog.Logger) (IngestResult, error) {
	if rawURL == "" {
		rawURL = DefaultIsraelGTFSURL
	}
	parsed, err := url.Parse(rawURL)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" {
		return IngestResult{}, fmt.Errorf("gtfs url must use https with a valid host")
	}

	client := &http.Client{
		Timeout: 5 * time.Minute,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 5 {
				return fmt.Errorf("too many redirects")
			}
			if req.URL.Scheme != "https" {
				return fmt.Errorf("refusing redirect to non-https url")
			}
			return nil
		},
	}

	var activeID int64
	var activeChecksum string
	var activeMod *time.Time
	lookupErr := pool.QueryRow(ctx, `
		SELECT v.id, v.checksum_sha256, v.source_last_modified
		FROM dataset_versions v
		WHERE v.source_name = 'mot_israel_gtfs' AND v.status = 'active'
		  AND v.shapes_imported = true
		  AND EXISTS (SELECT 1 FROM routes r WHERE r.dataset_version_id = v.id AND r.display_direction IS NOT NULL)
		  AND EXISTS (SELECT 1 FROM gtfs_archive_parts WHERE dataset_version_id = v.id)
		ORDER BY v.id DESC LIMIT 1
	`).Scan(&activeID, &activeChecksum, &activeMod)
	if lookupErr == nil && activeMod != nil {
		if remoteMod, headErr := headGTFSLastModified(ctx, client, parsed.String()); headErr == nil && !shouldDownloadGTFS(remoteMod, activeMod) {
			logger.Info("gtfs_download_skipped_not_modified",
				slog.Int64("version_id", activeID),
				slog.Time("last_modified", *remoteMod),
			)
			return IngestResult{VersionID: activeID, Checksum: activeChecksum, Skipped: true}, nil
		}
	}

	tmpFile, err := os.CreateTemp("", "loba-gtfs-*.zip")
	if err != nil {
		return IngestResult{}, fmt.Errorf("create temp zip: %w", err)
	}
	tmpPath := tmpFile.Name()
	defer os.Remove(tmpPath)

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, parsed.String(), nil)
	if err != nil {
		tmpFile.Close()
		return IngestResult{}, err
	}
	req.Header.Set("User-Agent", "loba-transit-ingest/0.1")

	logger.Info("gtfs_download_started", slog.String("host", parsed.Host))
	resp, err := client.Do(req)
	if err != nil {
		tmpFile.Close()
		return IngestResult{}, fmt.Errorf("download gtfs: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		tmpFile.Close()
		return IngestResult{}, fmt.Errorf("download gtfs: unexpected status %d", resp.StatusCode)
	}

	sourceLastModified := parseHTTPLastModified(resp.Header.Get("Last-Modified"))

	hasher := sha256.New()
	// Cap archive size to 512 MiB to protect against decompression/download bombs.
	const maxArchiveBytes = 512 * 1024 * 1024
	n, err := io.Copy(io.MultiWriter(tmpFile, hasher), io.LimitReader(resp.Body, maxArchiveBytes+1))
	if closeErr := tmpFile.Close(); closeErr != nil && err == nil {
		err = closeErr
	}
	if err != nil {
		return IngestResult{}, fmt.Errorf("save gtfs zip: %w", err)
	}

	checksum := hex.EncodeToString(hasher.Sum(nil))
	logger.Info("gtfs_download_complete", slog.Int64("bytes", n), slog.String("sha256", checksumPrefix(checksum, 12)))

	if n > maxArchiveBytes {
		return IngestResult{}, fmt.Errorf("gtfs archive exceeds %d bytes", maxArchiveBytes)
	}

	return ingestGTFSZip(ctx, pool, tmpPath, checksum, sourceLastModified, logger)
}

func parseHTTPLastModified(raw string) *time.Time {
	s := strings.TrimSpace(raw)
	if s == "" {
		return nil
	}
	t, err := http.ParseTime(s)
	if err != nil {
		return nil
	}
	u := t.UTC()
	return &u
}

func shouldDownloadGTFS(remoteMod, activeMod *time.Time) bool {
	if remoteMod == nil || activeMod == nil {
		return true
	}
	return !remoteMod.UTC().Equal(activeMod.UTC())
}

func headGTFSLastModified(ctx context.Context, client *http.Client, rawURL string) (*time.Time, error) {
	headCtx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(headCtx, http.MethodHead, rawURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "loba-transit-ingest/0.1")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("head status %d", resp.StatusCode)
	}
	return parseHTTPLastModified(resp.Header.Get("Last-Modified")), nil
}

// IngestGTFSZip stores the original feed and atomically activates its normalized rows.
func IngestGTFSZip(ctx context.Context, pool *pgxpool.Pool, zipPath, checksum string, logger *slog.Logger) (IngestResult, error) {
	return ingestGTFSZip(ctx, pool, zipPath, checksum, nil, logger)
}

func ingestGTFSZip(ctx context.Context, pool *pgxpool.Pool, zipPath, checksum string, sourceLastModified *time.Time, logger *slog.Logger) (IngestResult, error) {
	zr, err := zip.OpenReader(zipPath)
	if err != nil {
		return IngestResult{}, fmt.Errorf("open gtfs zip: %w", err)
	}
	defer zr.Close()

	files := make(map[string]*zip.File, len(zr.File))
	for _, f := range zr.File {
		if strings.Contains(f.Name, "..") {
			return IngestResult{}, fmt.Errorf("unsafe zip entry path: %s", f.Name)
		}
		files[f.Name] = f
	}

	for _, req := range []string{"agency.txt", "stops.txt", "routes.txt", "trips.txt", "stop_times.txt"} {
		if _, ok := files[req]; !ok {
			return IngestResult{}, fmt.Errorf("gtfs archive missing required file %s", req)
		}
	}

	if files["calendar.txt"] == nil && files["calendar_dates.txt"] == nil {
		return IngestResult{}, fmt.Errorf("gtfs archive missing service calendars")
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		return IngestResult{}, err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(481124)"); err != nil {
		return IngestResult{}, err
	}
	var existingID int64
	var shapesImported, labelsImported bool
	err = tx.QueryRow(ctx, `
    SELECT v.id, v.shapes_imported,
      EXISTS (SELECT 1 FROM routes r WHERE r.dataset_version_id=v.id AND r.display_direction IS NOT NULL)
    FROM dataset_versions v
    WHERE v.source_name = 'mot_israel_gtfs' AND v.checksum_sha256 = $1 AND v.status = 'active'
      AND EXISTS (SELECT 1 FROM gtfs_archive_parts WHERE dataset_version_id = v.id)
  `, checksum).Scan(&existingID, &shapesImported, &labelsImported)
	if err == nil {
		if !shapesImported {
			if err := copyShapes(ctx, tx, existingID, files["shapes.txt"]); err != nil {
				return IngestResult{}, err
			}
		}
		if !labelsImported {
			if err := populateLabels(ctx, tx, existingID, files); err != nil {
				return IngestResult{}, err
			}
		}
		if sourceLastModified != nil {
			if _, err := tx.Exec(ctx, `UPDATE dataset_versions SET source_last_modified = $2 WHERE id = $1`, existingID, sourceLastModified); err != nil {
				return IngestResult{}, err
			}
		}
		if !labelsImported || !shapesImported || sourceLastModified != nil {
			if err := tx.Commit(ctx); err != nil {
				return IngestResult{}, err
			}
		}
		return IngestResult{VersionID: existingID, Checksum: checksum, Skipped: true}, nil
	}
	if err != pgx.ErrNoRows {
		return IngestResult{}, err
	}

	versionTag := fmt.Sprintf("mot-gtfs-%s-%s", time.Now().UTC().Format("20060102-150405"), checksumPrefix(checksum, 8))
	var versionID int64
	err = tx.QueryRow(ctx,
		`INSERT INTO dataset_versions (source_name, version_tag, checksum_sha256, status, source_last_modified)
		 VALUES ('mot_israel_gtfs', $1, $2, 'staging', $3) RETURNING id`,
		versionTag, checksum, sourceLastModified,
	).Scan(&versionID)
	if err != nil {
		return IngestResult{}, fmt.Errorf("create dataset_version: %w", err)
	}

	agenciesCount, err := copyAgencies(ctx, tx, versionID, files["agency.txt"])
	if err != nil {
		return IngestResult{}, fmt.Errorf("copy agencies: %w", err)
	}

	stopsCount, err := copyStops(ctx, tx, versionID, files["stops.txt"])
	if err != nil {
		return IngestResult{}, fmt.Errorf("copy stops: %w", err)
	}

	routesCount, err := copyRoutes(ctx, tx, versionID, files["routes.txt"])
	if err != nil {
		return IngestResult{}, fmt.Errorf("copy routes: %w", err)
	}

	if stopsCount == 0 || routesCount == 0 {
		return IngestResult{}, fmt.Errorf("gtfs validation failed: stops=%d routes=%d", stopsCount, routesCount)
	}

	counts, err := copySchedules(ctx, tx, versionID, files)
	if err != nil {
		return IngestResult{}, err
	}
	// Autovacuum cannot see the staged rows until this transaction commits.
	// Label selection and boarding-point generation both need current estimates.
	if _, err := tx.Exec(ctx, "ANALYZE stops, routes, trips, stop_times"); err != nil {
		return IngestResult{}, fmt.Errorf("analyze staged transit tables: %w", err)
	}
	logger.Info("gtfs_schedule_loaded", slog.Int64("version_id", versionID), slog.Int64("trips", counts.trips), slog.Int64("stop_times", counts.stopTimes))
	if err := populateLabels(ctx, tx, versionID, files); err != nil {
		return IngestResult{}, fmt.Errorf("prepare transit labels: %w", err)
	}
	logger.Info("gtfs_labels_prepared", slog.Int64("version_id", versionID))
	if err := copyShapes(ctx, tx, versionID, files["shapes.txt"]); err != nil {
		return IngestResult{}, err
	}
	if err := copyArchive(ctx, tx, versionID, zipPath); err != nil {
		return IngestResult{}, fmt.Errorf("store original GTFS archive: %w", err)
	}

	// Atomically supersede previous active version and activate this one.
	if _, err := tx.Exec(ctx,
		`UPDATE dataset_versions SET status = 'superseded' WHERE source_name = 'mot_israel_gtfs' AND status = 'active'`,
	); err != nil {
		return IngestResult{}, err
	}
	if _, err := tx.Exec(ctx,
		`UPDATE dataset_versions
		 SET status = 'active',
		     activated_at = NOW(),
		     validation_summary = jsonb_build_object('agencies', $2::int, 'stops', $3::int, 'routes', $4::int, 'trips', $5::bigint, 'stopTimes', $6::bigint, 'serviceRules', $7::bigint)
		 WHERE id = $1`,
		versionID, agenciesCount, stopsCount, routesCount, counts.trips, counts.stopTimes, counts.serviceRules,
	); err != nil {
		return IngestResult{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return IngestResult{}, err
	}

	logger.Info("gtfs_dataset_activated",
		slog.Int64("version_id", versionID),
		slog.Int("agencies", agenciesCount),
		slog.Int("stops", stopsCount),
		slog.Int("routes", routesCount),
		slog.Int64("trips", counts.trips),
		slog.Int64("stop_times", counts.stopTimes),
	)

	return IngestResult{
		VersionID: versionID,
		Checksum:  checksum,
		Agencies:  agenciesCount,
		Stops:     stopsCount,
		Routes:    routesCount,
	}, nil
}

const maxUncompressedEntryBytes = 2 * 1024 * 1024 * 1024

func openCSV(f *zip.File) (*csv.Reader, io.Closer, map[string]int, error) {
	rc, err := f.Open()
	if err != nil {
		return nil, nil, nil, err
	}
	limited := io.LimitReader(rc, maxUncompressedEntryBytes+1)
	r := csv.NewReader(limited)
	r.FieldsPerRecord = -1
	r.LazyQuotes = true
	header, err := r.Read()
	if err != nil {
		rc.Close()
		return nil, nil, nil, err
	}
	idx := make(map[string]int, len(header))
	for i, col := range header {
		clean := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(col), "\ufeff"))
		idx[clean] = i
	}
	return r, rc, idx, nil
}

func checksumPrefix(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}

func colVal(row []string, idx map[string]int, name string) string {
	i, ok := idx[name]
	if !ok || i >= len(row) {
		return ""
	}
	return strings.TrimSpace(row[i])
}

func copyAgencies(ctx context.Context, tx pgx.Tx, versionID int64, f *zip.File) (int, error) {
	r, rc, idx, err := openCSV(f)
	if err != nil {
		return 0, err
	}
	defer rc.Close()

	seen := make(map[string]struct{})
	count := 0
	_, err = tx.CopyFrom(ctx,
		pgx.Identifier{"agencies"},
		[]string{"dataset_version_id", "agency_id", "agency_name", "agency_timezone"},
		pgx.CopyFromFunc(func() ([]any, error) {
			for {
				rec, readErr := r.Read()
				if readErr == io.EOF {
					return nil, nil
				}
				if readErr != nil {
					return nil, readErr
				}
				id := colVal(rec, idx, "agency_id")
				if id == "" {
					continue
				}
				if _, dup := seen[id]; dup {
					continue
				}
				seen[id] = struct{}{}
				tz := colVal(rec, idx, "agency_timezone")
				if tz == "" {
					tz = "Asia/Jerusalem"
				}
				count++
				return []any{versionID, id, colVal(rec, idx, "agency_name"), tz}, nil
			}
		}),
	)
	return count, err
}

func copyStops(ctx context.Context, tx pgx.Tx, versionID int64, f *zip.File) (int, error) {
	r, rc, idx, err := openCSV(f)
	if err != nil {
		return 0, err
	}
	defer rc.Close()

	// Use a temp staging table so PostGIS ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography is fast.
	if _, err := tx.Exec(ctx, `
		CREATE TEMP TABLE tmp_stops (
			stop_id TEXT,
			stop_code TEXT,
			stop_name TEXT,
			lat DOUBLE PRECISION,
			lon DOUBLE PRECISION,
			location_type SMALLINT,
			parent_station TEXT
		) ON COMMIT DROP
	`); err != nil {
		return 0, err
	}

	seen := make(map[string]struct{})
	count := 0
	if _, err := tx.CopyFrom(ctx,
		pgx.Identifier{"tmp_stops"},
		[]string{"stop_id", "stop_code", "stop_name", "lat", "lon", "location_type", "parent_station"},
		pgx.CopyFromFunc(func() ([]any, error) {
			for {
				rec, readErr := r.Read()
				if readErr == io.EOF {
					return nil, nil
				}
				if readErr != nil {
					return nil, readErr
				}
				id := colVal(rec, idx, "stop_id")
				if id == "" {
					continue
				}
				if _, dup := seen[id]; dup {
					continue
				}
				lat, err1 := strconv.ParseFloat(colVal(rec, idx, "stop_lat"), 64)
				lon, err2 := strconv.ParseFloat(colVal(rec, idx, "stop_lon"), 64)
				if err1 != nil || err2 != nil || math.IsNaN(lat) || math.IsNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180 {
					continue
				}
				locType := 0
				if raw := colVal(rec, idx, "location_type"); raw != "" {
					parsed, err := strconv.Atoi(raw)
					if err != nil || parsed < 0 || parsed > 4 {
						return nil, fmt.Errorf("stop %s has invalid location_type %q", id, raw)
					}
					locType = parsed
				}
				seen[id] = struct{}{}
				count++
				return []any{
					id,
					colVal(rec, idx, "stop_code"),
					colVal(rec, idx, "stop_name"),
					lat,
					lon,
					int16(locType),
					colVal(rec, idx, "parent_station"),
				}, nil
			}
		}),
	); err != nil {
		return 0, err
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO stops (dataset_version_id, stop_id, stop_code, stop_name, location, location_type, parent_station)
		SELECT $1, stop_id, NULLIF(stop_code, ''), stop_name,
		       ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography,
		       location_type, NULLIF(parent_station, '')
		FROM tmp_stops
	`, versionID)
	return count, err
}

func copyRoutes(ctx context.Context, tx pgx.Tx, versionID int64, f *zip.File) (int, error) {
	r, rc, idx, err := openCSV(f)
	if err != nil {
		return 0, err
	}
	defer rc.Close()

	seen := make(map[string]struct{})
	count := 0
	_, err = tx.CopyFrom(ctx,
		pgx.Identifier{"routes"},
		[]string{"dataset_version_id", "route_id", "agency_id", "route_short_name", "route_long_name", "route_type", "mode"},
		pgx.CopyFromFunc(func() ([]any, error) {
			for {
				rec, readErr := r.Read()
				if readErr == io.EOF {
					return nil, nil
				}
				if readErr != nil {
					return nil, readErr
				}
				id := colVal(rec, idx, "route_id")
				if id == "" {
					continue
				}
				if _, dup := seen[id]; dup {
					continue
				}
				rawType := colVal(rec, idx, "route_type")
				rt, err := strconv.Atoi(rawType)
				if rawType == "" || err != nil || rt < 0 {
					return nil, fmt.Errorf("route %s has invalid route_type %q", id, rawType)
				}
				seen[id] = struct{}{}
				count++
				return []any{
					versionID,
					id,
					colVal(rec, idx, "agency_id"),
					colVal(rec, idx, "route_short_name"),
					colVal(rec, idx, "route_long_name"),
					int16(rt),
					string(MapGTFSRouteType(rt)),
				}, nil
			}
		}),
	)
	return count, err
}
