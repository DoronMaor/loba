package transit

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math"
	"strings"
	"sync"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/platform/cache"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ActiveDatasetInfo struct {
	ID          int64      `json:"id"`
	VersionTag  string     `json:"version"`
	ActivatedAt *time.Time `json:"activatedAt,omitempty"`
}

type Store struct {
	pool                *pgxpool.Pool
	cache               cache.Cache
	stationModesMu      sync.Mutex
	stationModesDataset int64
	stationModes        map[string]Mode
	railGraphMu         sync.Mutex
	railGraph           *railGraph
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{pool: pool, cache: cache.Noop{}}
}

// WithCache attaches an optional fail-open cache (e.g. Redis) to the store.
func (s *Store) WithCache(c cache.Cache) *Store {
	if s == nil {
		return nil
	}
	if c == nil {
		s.cache = cache.Noop{}
	} else {
		s.cache = c
	}
	return s
}

func (s *Store) cacheStore() cache.Cache {
	if s == nil || s.cache == nil {
		return cache.Noop{}
	}
	return s.cache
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

type StopModeFilter uint8

const (
	AllStops StopModeFilter = iota
	RailStops
	TrainStops
)

// ListStopsByBBox queries active GTFS stops inside [west, south, east, north].
// Mode-aware requests prioritize rail stops before filling the viewport budget with bus stops.
// The 40,000 cap matches the mobile client's full Israel station catalog bootstrap.
func (s *Store) ListStopsByBBox(ctx context.Context, west, south, east, north float64, limit int, includeMode bool, filter StopModeFilter) ([]Stop, error) {
	if limit <= 0 || limit > 40000 {
		limit = 200
	}
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return []Stop{}, nil
	}

	var modes map[string]Mode
	var railIDs []string
	if includeMode || filter != AllStops {
		modes, err = s.railStationModes(ctx, ds.ID)
		if err != nil {
			return nil, err
		}
		railIDs = make([]string, 0, len(modes))
		for id, mode := range modes {
			if filter != TrainStops || mode == ModeRail {
				railIDs = append(railIDs, id)
			}
		}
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
		  AND (NOT $10 OR stop_id = ANY($9::text[]))
		ORDER BY COALESCE(stop_id = ANY($9::text[]), false) DESC,
		         location::geometry <-> ST_SetSRID(ST_MakePoint($6, $7), 4326)
		LIMIT $8
	`, ds.ID, west, south, east, north, centerLon, centerLat, limit, railIDs, filter != AllStops)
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
		if modes != nil {
			st.Mode = modes[st.ID]
			if st.Mode == "" {
				st.Mode = ModeBus
			}
		}
		out = append(out, st)
	}
	return out, rows.Err()
}

// Cache the small rail lookup by dataset version instead of joining stop times on every map pan.
func (s *Store) railStationModes(ctx context.Context, dataset int64) (map[string]Mode, error) {
	s.stationModesMu.Lock()
	defer s.stationModesMu.Unlock()
	if s.stationModes != nil && s.stationModesDataset == dataset {
		return s.stationModes, nil
	}
	cacheKey := fmt.Sprintf("gtfs:%d:rail_modes", dataset)
	var cached map[string]Mode
	if s.cacheStore().GetJSON(ctx, cacheKey, &cached) && cached != nil {
		s.stationModes, s.stationModesDataset = cached, dataset
		return cached, nil
	}

	rows, err := s.pool.Query(ctx, `
		WITH rail_stops AS (
			SELECT st.stop_id, max(CASE r.mode WHEN 'rail' THEN 2 ELSE 1 END) AS priority
			FROM routes r
			JOIN trips t ON t.dataset_version_id = r.dataset_version_id AND t.route_id = r.route_id
			JOIN stop_times st ON st.dataset_version_id = t.dataset_version_id AND st.trip_id = t.trip_id
			WHERE r.dataset_version_id = $1 AND r.mode IN ('rail', 'light_rail')
			GROUP BY st.stop_id
		)
		SELECT station.id, max(rail.priority)
		FROM rail_stops rail
		JOIN stops s ON s.dataset_version_id = $1 AND s.stop_id = rail.stop_id
		CROSS JOIN LATERAL (VALUES (s.stop_id), (s.parent_station)) AS station(id)
		WHERE NULLIF(station.id, '') IS NOT NULL
		GROUP BY station.id
	`, dataset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	modes := make(map[string]Mode)
	for rows.Next() {
		var id string
		var priority int
		if err := rows.Scan(&id, &priority); err != nil {
			return nil, err
		}
		modes[id] = ModeLightRail
		if priority == 2 {
			modes[id] = ModeRail
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	s.cacheStore().SetJSON(ctx, cacheKey, modes, 10*time.Minute)
	s.stationModes, s.stationModesDataset = modes, dataset
	return modes, nil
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
	const detailBudget = 96
	if span < 0.025 {
		stops, err := s.ListStopsByBBox(ctx, west, south, east, north, detailBudget+1, false, AllStops)
		if err != nil {
			return result, err
		}
		if len(stops) <= detailBudget {
			result.Stops = stops
			return result, nil
		}
	}
	// Eight cells per axis plus one for partial cells at the viewport edges.
	cell := math.Exp2(math.Ceil(math.Log2(span)) - 3)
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

// SearchPoint is optional. A nil point leaves distance ordering disabled.
type SearchPoint struct {
	Lat float64
	Lon float64
}

func (p *SearchPoint) coordinates() (any, any) {
	if p == nil {
		return nil, nil
	}
	return p.Lon, p.Lat
}

// SearchStops looks up public stop names and codes across the active feed.
func (s *Store) SearchStops(ctx context.Context, query string, limit int, mode Mode, near *SearchPoint) ([]Stop, error) {
	if limit <= 0 || limit > 100 {
		limit = 40
	}
	out := make([]Stop, 0)
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return out, err
	}
	return s.searchDatasetStops(ctx, ds, query, limit, mode, near)
}

func (s *Store) searchDatasetStops(ctx context.Context, ds *ActiveDatasetInfo, query string, limit int, mode Mode, near *SearchPoint) ([]Stop, error) {
	out := make([]Stop, 0)
	modes, err := s.railStationModes(ctx, ds.ID)
	if err != nil {
		return nil, err
	}
	lon, lat := near.coordinates()
	var matchingIDs []string
	if mode != "" {
		for id, actual := range modes {
			if actual == mode {
				matchingIDs = append(matchingIDs, id)
			}
		}
		if len(matchingIDs) == 0 {
			return out, nil
		}
	}
	rows, err := s.pool.Query(ctx, `
		SELECT stop_id, COALESCE(stop_code, ''), stop_name,
		       ST_Y(location::geometry), ST_X(location::geometry), COALESCE(parent_station, ''), COALESCE(city,''),
               location <-> ST_SetSRID(ST_MakePoint($7,$8),4326)::geography
		FROM stops
		WHERE dataset_version_id = $1
		  AND ($2 = '' OR stop_code = $2 OR stop_id = $2 OR city ILIKE $3 OR
		       CASE WHEN lower($2) = upper($2) THEN stop_name LIKE $3 ELSE stop_name ILIKE $3 END)
		  AND (NOT $5 OR stop_id = ANY($6::text[]))
		ORDER BY CASE WHEN stop_code = $2 OR stop_id = $2 THEN 0
		              WHEN CASE WHEN lower($2) = upper($2) THEN stop_name = $2
		                        ELSE lower(stop_name) = lower($2) END THEN 1 ELSE 2 END,
		         location <-> ST_SetSRID(ST_MakePoint($7, $8), 4326)::geography,
		         stop_name, stop_id
		LIMIT $4
	`, pgx.QueryExecModeCacheDescribe, ds.ID, query, containsPattern(query), limit, mode != "", matchingIDs, lon, lat)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var stop Stop
		if err := rows.Scan(&stop.ID, &stop.Code, &stop.Name, &stop.Lat, &stop.Lon, &stop.ParentStation, &stop.City, &stop.DistanceMeters); err != nil {
			rows.Close()
			return nil, err
		}
		out = append(out, stop)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range out {
		out[i].Mode = modes[out[i].ID]
		if out[i].Mode == "" {
			out[i].Mode = ModeBus
		}
	}
	return out, nil
}

func containsPattern(query string) string {
	return "%" + strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(query) + "%"
}

// ListLines searches active GTFS routes by short/long name.
func (s *Store) ListLines(ctx context.Context, query string, limit int, near *SearchPoint) ([]Route, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return []Route{}, nil
	}

	lon, lat := near.coordinates()
	rows, err := s.pool.Query(ctx, `
		SELECT route_id, agency_id, route_short_name, route_long_name, route_type, mode,
		       COALESCE(origin_name, ''), COALESCE(origin_city, ''), COALESCE(terminal_name, ''), COALESCE(destination_name, ''), COALESCE(destination_city, ''), display_direction, COALESCE(agency_name, ''), boarding_points <-> ST_SetSRID(ST_MakePoint($5, $6), 4326)::geography AS distance,
               CASE WHEN $5::float8 IS NOT NULL THEN COALESCE((
                 SELECT boarding_names[p.path[1]] FROM ST_Dump(boarding_points::geometry) p
                 ORDER BY p.geom::geography <-> ST_SetSRID(ST_MakePoint($5,$6),4326)::geography, p.path
                 LIMIT 1
               ), '') ELSE '' END
		FROM routes LEFT JOIN agencies USING (dataset_version_id, agency_id)
		WHERE dataset_version_id = $1
		  AND CASE WHEN $2::text ~ '^[0-9]+[א-תA-Za-z]*$' THEN lower(route_short_name) LIKE lower($2) || '%'
		           ELSE $2 = '' OR route_id = $2 OR route_short_name ILIKE $3 OR route_long_name ILIKE $3
              OR concat_ws(' ',origin_name,origin_city,terminal_name,destination_name,destination_city) ILIKE $3 END
		ORDER BY CASE WHEN lower(route_short_name) = lower($2) THEN 0
		              WHEN starts_with(lower(route_short_name), lower($2)) THEN 1
		              ELSE 2 END,
		         distance NULLS LAST, route_short_name, route_id
		LIMIT $4
	`, pgx.QueryExecModeCacheDescribe, ds.ID, query, containsPattern(query), limit, lon, lat)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]Route, 0)
	for rows.Next() {
		var r Route
		var mode string
		if err := rows.Scan(&r.ID, &r.AgencyID, &r.ShortName, &r.LongName, &r.RouteType, &mode, &r.OriginName, &r.OriginCity, &r.TerminalName, &r.DestinationName, &r.DestinationCity, &r.DirectionID, &r.AgencyName, &r.DistanceMeters, &r.NearestStopName); err != nil {
			return nil, err
		}
		r.Mode = Mode(mode)
		out = append(out, r)
	}
	return out, rows.Err()
}

// LineStops returns one published trip's ordered stop sequence per direction.
func (s *Store) LineStops(ctx context.Context, routeID string) ([]RouteDirection, error) {
	out := make([]RouteDirection, 0)
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return out, err
	}
	cacheKey := fmt.Sprintf("gtfs:%d:line_stops:v5:%s", ds.ID, routeID)
	if s.cacheStore().GetJSON(ctx, cacheKey, &out) {
		return out, nil
	}
	rows, err := s.pool.Query(ctx, `
		WITH representative AS (
		  SELECT direction_id, trip_id, shape_id, mode FROM display_trips JOIN routes USING (dataset_version_id, route_id)
          WHERE dataset_version_id = $1 AND route_id = $2
		)
		SELECT r.direction_id, COALESCE(r.shape_id, ''), s.stop_id, COALESCE(s.stop_code, ''), s.stop_name,
		       ST_Y(s.location::geometry), ST_X(s.location::geometry), COALESCE(s.city,''), COALESCE(a.restriction,''), st.stop_sequence, st.pickup_type = 1, r.mode
		FROM representative r
		JOIN stop_times st ON st.dataset_version_id = $1 AND st.trip_id = r.trip_id
		JOIN stops s ON s.dataset_version_id = $1 AND s.stop_id = st.stop_id
		LEFT JOIN display_stop_access a ON a.dataset_version_id = $1 AND a.trip_id = r.trip_id AND a.stop_sequence = st.stop_sequence
		ORDER BY r.direction_id, st.stop_sequence
	`, ds.ID, routeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var shapeIDs []string
	var mode Mode
	for rows.Next() {
		var direction int
		var stop Stop
		var shapeID string
		if err := rows.Scan(&direction, &shapeID, &stop.ID, &stop.Code, &stop.Name, &stop.Lat, &stop.Lon, &stop.City, &stop.Restriction, &stop.StopSequence, &stop.NoPickup, &mode); err != nil {
			return nil, err
		}
		if len(out) == 0 || out[len(out)-1].ID != direction {
			out = append(out, RouteDirection{ID: direction})
			shapeIDs = append(shapeIDs, shapeID)
		}
		out[len(out)-1].Stops = append(out[len(out)-1].Stops, stop)
	}
	if err := rows.Err(); err != nil || len(shapeIDs) == 0 {
		return out, err
	}
	for i := range out {
		normalizeTerminalAccess(mode, out[i].Stops)
	}
	points, err := s.pool.Query(ctx, `SELECT shape_id, longitude, latitude FROM gtfs_shape_points
		WHERE dataset_version_id = $1 AND shape_id = ANY($2) ORDER BY shape_id, point_sequence`, ds.ID, shapeIDs)
	if err != nil {
		return nil, err
	}
	defer points.Close()
	shapes := make(map[string][][2]float64)
	for points.Next() {
		var id string
		var point [2]float64
		if err := points.Scan(&id, &point[0], &point[1]); err != nil {
			return nil, err
		}
		shapes[id] = append(shapes[id], point)
	}
	for i, id := range shapeIDs {
		if len(shapes[id]) >= 2 {
			out[i].Shape = shapes[id]
		} else if mode == ModeRail {
			if reconstructed, recErr := s.reconstructRailShape(ctx, out[i].Stops); recErr == nil && len(reconstructed) >= 2 {
				out[i].Shape = reconstructed
			}
		}
	}
	if err := points.Err(); err != nil {
		return out, err
	}
	s.cacheStore().SetJSON(ctx, cacheKey, out, 10*time.Minute)
	return out, nil
}

// GetStop fetches a single stop by GTFS stop_id on the active dataset (cached by dataset version).
func (s *Store) GetStop(ctx context.Context, stopID string) (*Stop, error) {
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return nil, err
	}
	cacheKey := fmt.Sprintf("gtfs:%d:stop:%s", ds.ID, stopID)
	var cached Stop
	if s.cacheStore().GetJSON(ctx, cacheKey, &cached) && cached.ID != "" {
		return &cached, nil
	}
	var st Stop
	err = s.pool.QueryRow(ctx, `
		SELECT stop_id, COALESCE(stop_code, ''), stop_name, COALESCE(stop_name_en, ''),
		       ST_Y(location::geometry), ST_X(location::geometry),
		       COALESCE(parent_station, ''), COALESCE(platform_code, '')
		FROM stops
		WHERE dataset_version_id = $1 AND stop_id = $2
	`, ds.ID, stopID).Scan(&st.ID, &st.Code, &st.Name, &st.NameEn, &st.Lat, &st.Lon, &st.ParentStation, &st.PlatformCode)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	if modes, err := s.railStationModes(ctx, ds.ID); err == nil {
		st.Mode = modes[st.ID]
		if st.Mode == "" {
			st.Mode = ModeBus
		}
	}
	s.cacheStore().SetJSON(ctx, cacheKey, st, 10*time.Minute)
	return &st, nil
}

// GetLine fetches a single route by GTFS route_id on the active dataset (cached by dataset version).
func (s *Store) GetLine(ctx context.Context, routeID string) (*Route, error) {
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return nil, err
	}
	cacheKey := fmt.Sprintf("gtfs:%d:line:%s", ds.ID, routeID)
	var cached Route
	if s.cacheStore().GetJSON(ctx, cacheKey, &cached) && cached.ID != "" {
		return &cached, nil
	}
	var r Route
	var mode string
	err = s.pool.QueryRow(ctx, `
		SELECT route_id, agency_id, route_short_name, route_long_name, route_type, mode, COALESCE(origin_name, ''), COALESCE(origin_city, ''), COALESCE(terminal_name, ''), COALESCE(destination_name, ''), COALESCE(destination_city, ''), display_direction, COALESCE(agency_name,'')
		FROM routes LEFT JOIN agencies USING (dataset_version_id,agency_id)
		WHERE dataset_version_id = $1 AND route_id = $2
	`, ds.ID, routeID).Scan(&r.ID, &r.AgencyID, &r.ShortName, &r.LongName, &r.RouteType, &mode, &r.OriginName, &r.OriginCity, &r.TerminalName, &r.DestinationName, &r.DestinationCity, &r.DirectionID, &r.AgencyName)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	r.Mode = Mode(mode)
	s.cacheStore().SetJSON(ctx, cacheKey, r, 10*time.Minute)
	return &r, nil
}

// Place represents a searchable location with a stable ID and coordinates.
type Place struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Detail string  `json:"detail"`
	Source string  `json:"source"`
	Lat    float64 `json:"lat"`
	Lon    float64 `json:"lon"`
	Mode   Mode    `json:"mode,omitempty"`
}

// SearchPlaces performs forward place search over active GTFS stops (Hebrew and English names/codes).
func (s *Store) SearchPlaces(ctx context.Context, query string, limit int, near *SearchPoint) ([]Place, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	out := make([]Place, 0)
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return out, err
	}
	queryHash := sha256.Sum256([]byte(strings.ToLower(strings.TrimSpace(query))))
	cacheKey := fmt.Sprintf("gtfs:%d:places:%s:%d", ds.ID, hex.EncodeToString(queryHash[:12]), limit)
	if near == nil && s.cacheStore().GetJSON(ctx, cacheKey, &out) {
		return out, nil
	}
	stops, err := s.searchDatasetStops(ctx, ds, query, limit, "", near)
	if err != nil {
		return nil, err
	}
	for _, st := range stops {
		detail := "Stop"
		if st.Code != "" {
			detail = "Stop #" + st.Code
		}
		out = append(out, Place{
			ID:     "gtfs-stop:" + st.ID,
			Name:   st.Name,
			Detail: detail,
			Source: "gtfs",
			Lat:    st.Lat,
			Lon:    st.Lon,
			Mode:   st.Mode,
		})
	}
	if near == nil {
		s.cacheStore().SetJSON(ctx, cacheKey, out, 2*time.Minute)
	}
	return out, nil
}
