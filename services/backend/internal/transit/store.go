package transit

import (
	"context"
	"math"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type ActiveDatasetInfo struct {
	ID          int64      `json:"id"`
	VersionTag  string     `json:"version"`
	ActivatedAt *time.Time `json:"activatedAt,omitempty"`
}

type Store struct {
	pool *pgxpool.Pool
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool}
}

func (s *Store) ActiveDataset(ctx context.Context) (*ActiveDatasetInfo, error) {
	if s == nil || s.pool == nil {
		return nil, nil
	}
	var info ActiveDatasetInfo
	err := s.pool.QueryRow(ctx, `
		SELECT id, version_tag, activated_at
		FROM dataset_versions
		WHERE source_name = 'mot_israel_gtfs' AND status = 'active'
		ORDER BY activated_at DESC NULLS LAST, id DESC
		LIMIT 1
	`).Scan(&info.ID, &info.VersionTag, &info.ActivatedAt)
	if err != nil {
		return nil, nil
	}
	return &info, nil
}

// ListStopsByBBox queries active GTFS stops inside [west, south, east, north], ordered from bbox center outward.
func (s *Store) ListStopsByBBox(ctx context.Context, west, south, east, north float64, limit int) ([]Stop, error) {
	if limit <= 0 || limit > 50000 {
		limit = 200
	}
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return []Stop{}, nil
	}

	centerLon := (west + east) / 2
	centerLat := (south + north) / 2
	rows, err := s.pool.Query(ctx, `
		SELECT stop_id, COALESCE(stop_code, ''), stop_name,
		       ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lon,
		       COALESCE(parent_station, '')
		FROM stops
		WHERE dataset_version_id = $1
		  AND location::geometry && ST_MakeEnvelope($2, $3, $4, $5, 4326)
		ORDER BY location::geometry <-> ST_SetSRID(ST_MakePoint($6, $7), 4326)
		LIMIT $8
	`, ds.ID, west, south, east, north, centerLon, centerLat, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]Stop, 0)
	for rows.Next() {
		var st Stop
		if err := rows.Scan(&st.ID, &st.Code, &st.Name, &st.Lat, &st.Lon, &st.ParentStation); err != nil {
			return nil, err
		}
		out = append(out, st)
	}
	return out, rows.Err()
}

type StopCluster struct {
	ID    string  `json:"id"`
	Count int     `json:"count"`
	Lat   float64 `json:"lat"`
	Lon   float64 `json:"lon"`
}

type StopMap struct {
	Stops    []Stop        `json:"stops"`
	Clusters []StopCluster `json:"clusters"`
}

// ListStopMap counts every stop in the viewport before emitting bounded map features.
func (s *Store) ListStopMap(ctx context.Context, west, south, east, north float64) (StopMap, error) {
	result := StopMap{Stops: []Stop{}, Clusters: []StopCluster{}}
	span := math.Max(east-west, north-south)
	if span < 0.05 {
		stops, err := s.ListStopsByBBox(ctx, west, south, east, north, 50000)
		result.Stops = stops
		return result, err
	}
	cell := math.Exp2(math.Ceil(math.Log2(span / 12)))
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return result, err
	}
	rows, err := s.pool.Query(ctx, `
    WITH points AS (
      SELECT stop_id, COALESCE(stop_code, '') AS code, stop_name,
        COALESCE(parent_station, '') AS parent,
        ST_X(location::geometry) AS lon, ST_Y(location::geometry) AS lat
      FROM stops
      WHERE dataset_version_id = $1
        AND location::geometry && ST_MakeEnvelope($2, $3, $4, $5, 4326)
    )
    SELECT concat(floor(lon / $6), ':', floor(lat / $6)),
      count(*), avg(lat), avg(lon), min(stop_id), min(code), min(stop_name), min(parent)
    FROM points
    GROUP BY floor(lon / $6), floor(lat / $6)
    ORDER BY floor(lon / $6), floor(lat / $6)
  `, ds.ID, west, south, east, north, cell)
	if err != nil {
		return result, err
	}
	defer rows.Close()
	for rows.Next() {
		var cluster StopCluster
		var stop Stop
		if err := rows.Scan(&cluster.ID, &cluster.Count, &cluster.Lat, &cluster.Lon,
			&stop.ID, &stop.Code, &stop.Name, &stop.ParentStation); err != nil {
			return result, err
		}
		if cluster.Count == 1 {
			stop.Lat, stop.Lon = cluster.Lat, cluster.Lon
			result.Stops = append(result.Stops, stop)
		} else {
			result.Clusters = append(result.Clusters, cluster)
		}
	}
	return result, rows.Err()
}

// ListLines searches active GTFS routes by short/long name.
func (s *Store) ListLines(ctx context.Context, query string, limit int) ([]Route, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return []Route{}, nil
	}

	rows, err := s.pool.Query(ctx, `
		SELECT route_id, agency_id, route_short_name, route_long_name, route_type, mode
		FROM routes
		WHERE dataset_version_id = $1
		  AND ($2 = '' OR route_short_name ILIKE '%' || $2 || '%' OR route_long_name ILIKE '%' || $2 || '%')
		ORDER BY route_short_name, route_id
		LIMIT $3
	`, ds.ID, query, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]Route, 0)
	for rows.Next() {
		var r Route
		var mode string
		if err := rows.Scan(&r.ID, &r.AgencyID, &r.ShortName, &r.LongName, &r.RouteType, &mode); err != nil {
			return nil, err
		}
		r.Mode = Mode(mode)
		out = append(out, r)
	}
	return out, rows.Err()
}
