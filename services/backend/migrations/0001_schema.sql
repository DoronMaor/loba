-- Canonical database schema for loba (PostgreSQL 16 + PostGIS + pg_trgm).
-- Idempotent: safe to run on every startup without checksum locks.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Dataset versions (GTFS and other versioned sources)
CREATE TABLE IF NOT EXISTS dataset_versions (
    id BIGSERIAL PRIMARY KEY,
    source_name TEXT NOT NULL,
    version_tag TEXT NOT NULL UNIQUE,
    checksum_sha256 TEXT NOT NULL,
    source_last_modified TIMESTAMPTZ,
    status TEXT NOT NULL CHECK (status IN ('staging', 'validated', 'active', 'superseded', 'failed')),
    validation_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    shapes_imported BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    activated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_dataset_versions_active
    ON dataset_versions (source_name, status)
    WHERE status = 'active';

-- Static GTFS tables scoped by dataset_version_id for atomic activation
CREATE TABLE IF NOT EXISTS agencies (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    agency_id TEXT NOT NULL,
    agency_name TEXT NOT NULL,
    agency_timezone TEXT NOT NULL DEFAULT 'Asia/Jerusalem',
    PRIMARY KEY (dataset_version_id, agency_id)
);

CREATE TABLE IF NOT EXISTS stops (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    stop_id TEXT NOT NULL,
    stop_code TEXT,
    stop_name TEXT NOT NULL,
    stop_name_en TEXT,
    city TEXT,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    location_type SMALLINT NOT NULL DEFAULT 0,
    parent_station TEXT,
    platform_code TEXT,
    PRIMARY KEY (dataset_version_id, stop_id)
);

CREATE INDEX IF NOT EXISTS idx_stops_location_gist
    ON stops USING GIST (location);

CREATE INDEX IF NOT EXISTS idx_stops_name_trgm
    ON stops USING GIN (stop_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_stops_parent
    ON stops (dataset_version_id, parent_station)
    WHERE parent_station IS NOT NULL;

CREATE TABLE IF NOT EXISTS routes (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    route_id TEXT NOT NULL,
    agency_id TEXT NOT NULL,
    route_short_name TEXT NOT NULL,
    route_long_name TEXT NOT NULL,
    route_type SMALLINT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('bus', 'rail', 'light_rail', 'other')),
    boarding_points GEOGRAPHY(MultiPoint, 4326),
    boarding_names TEXT[],
    origin_name TEXT,
    origin_city TEXT,
    terminal_name TEXT,
    destination_name TEXT,
    destination_city TEXT,
    display_direction SMALLINT,
    PRIMARY KEY (dataset_version_id, route_id)
);

CREATE INDEX IF NOT EXISTS routes_short_prefix
    ON routes (dataset_version_id, lower(route_short_name) text_pattern_ops);

CREATE TABLE IF NOT EXISTS calendars (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    service_id TEXT NOT NULL,
    monday BOOLEAN NOT NULL,
    tuesday BOOLEAN NOT NULL,
    wednesday BOOLEAN NOT NULL,
    thursday BOOLEAN NOT NULL,
    friday BOOLEAN NOT NULL,
    saturday BOOLEAN NOT NULL,
    sunday BOOLEAN NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    PRIMARY KEY (dataset_version_id, service_id)
);

CREATE TABLE IF NOT EXISTS calendar_dates (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    service_id TEXT NOT NULL,
    service_date DATE NOT NULL,
    exception_type SMALLINT NOT NULL CHECK (exception_type IN (1, 2)),
    PRIMARY KEY (dataset_version_id, service_id, service_date)
);

CREATE TABLE IF NOT EXISTS trips (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    trip_id TEXT NOT NULL,
    route_id TEXT NOT NULL,
    service_id TEXT NOT NULL,
    direction_id SMALLINT NOT NULL DEFAULT 0,
    trip_headsign TEXT,
    shape_id TEXT,
    PRIMARY KEY (dataset_version_id, trip_id)
);

CREATE INDEX IF NOT EXISTS idx_trips_route_direction
    ON trips (dataset_version_id, route_id, direction_id, trip_id);

CREATE TABLE IF NOT EXISTS stop_times (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    trip_id TEXT NOT NULL,
    stop_sequence INTEGER NOT NULL,
    stop_id TEXT NOT NULL,
    -- Seconds past Asia/Jerusalem service-day midnight (supports >= 86400 for overnight trips).
    arrival_seconds INTEGER NOT NULL CHECK (arrival_seconds >= 0),
    departure_seconds INTEGER NOT NULL CHECK (departure_seconds >= 0),
    pickup_type SMALLINT NOT NULL DEFAULT 0,
    PRIMARY KEY (dataset_version_id, trip_id, stop_sequence)
);

CREATE INDEX IF NOT EXISTS idx_stop_times_stop_dep
    ON stop_times (dataset_version_id, stop_id, departure_seconds);

CREATE TABLE IF NOT EXISTS gtfs_archive_parts (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    part_number INTEGER NOT NULL,
    content BYTEA NOT NULL,
    PRIMARY KEY (dataset_version_id, part_number)
);

CREATE TABLE IF NOT EXISTS gtfs_shape_points (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    shape_id TEXT NOT NULL,
    point_sequence INTEGER NOT NULL,
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    PRIMARY KEY (dataset_version_id, shape_id, point_sequence)
);

CREATE TABLE IF NOT EXISTS display_stop_access (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    trip_id TEXT NOT NULL,
    stop_sequence INTEGER NOT NULL,
    restriction TEXT NOT NULL CHECK (restriction IN ('pickup_only', 'dropoff_only', 'no_service')),
    PRIMARY KEY (dataset_version_id, trip_id, stop_sequence)
);

-- Independent of GTFS versions: Ministry of Transport strategic railway layer (CC BY)
CREATE TABLE IF NOT EXISTS rail_strategic_sources (
    resource_id UUID PRIMARY KEY,
    source_url TEXT NOT NULL,
    format TEXT NOT NULL UNIQUE CHECK (format IN ('segments', 'shp_zip')),
    payload BYTEA NOT NULL CHECK (octet_length(payload) > 0),
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    source_last_modified TIMESTAMPTZ,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- User accounts, saved destinations, and non-private journeys
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    external_auth_sub TEXT NOT NULL UNIQUE,
    locale TEXT NOT NULL DEFAULT 'he' CHECK (locale IN ('he', 'en')),
    personalization_consent BOOLEAN NOT NULL DEFAULT FALSE,
    walking_speed_mps DOUBLE PRECISION,
    building_exit_seconds INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saved_destinations (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    place_id TEXT,
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_destinations_user ON saved_destinations (user_id);

CREATE TABLE IF NOT EXISTS journeys (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    idempotency_key TEXT UNIQUE,
    state TEXT NOT NULL,
    itinerary_id TEXT NOT NULL,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_journeys_user_created ON journeys (user_id, created_at DESC);

-- Deterministic representative trip per (dataset_version, route, direction)
CREATE OR REPLACE VIEW display_trips AS
SELECT DISTINCT ON (dataset_version_id, route_id, direction_id)
    dataset_version_id, route_id, direction_id, trip_id, shape_id, trip_headsign
FROM trips t
WHERE EXISTS (
    SELECT 1 FROM stop_times st
    WHERE st.dataset_version_id = t.dataset_version_id AND st.trip_id = t.trip_id
)
ORDER BY dataset_version_id, route_id, direction_id, (NULLIF(shape_id, '') IS NOT NULL) DESC, trip_id;

-- MOT uses city_destination. Never interpret internal hyphens as separators.
CREATE OR REPLACE FUNCTION passenger_destination(headsign TEXT, terminal TEXT, locality TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  WITH parts AS (
    SELECT CASE WHEN strpos(headsign, '_') > 1 THEN split_part(headsign, '_', 1) ELSE locality END AS city,
           CASE WHEN strpos(headsign, '_') > 1 THEN substr(headsign, strpos(headsign, '_') + 1) ELSE headsign END AS label
  ), cleaned AS (
    SELECT COALESCE(NULLIF(btrim(regexp_replace(label, '[[:space:]_]+', ' ', 'g')), ''), terminal) AS name,
           NULLIF(btrim(regexp_replace(city, '[[:space:]]+', ' ', 'g')), '') AS city FROM parts
  )
  SELECT concat_ws(', ', name, CASE WHEN strpos(name, city) = 0 THEN city END) FROM cleaned;
$$;

-- Keep boarding labels in the same stable order as the multipoint used for ranking.
CREATE OR REPLACE FUNCTION populate_boarding_points(version_id BIGINT) RETURNS VOID LANGUAGE sql AS $$
  WITH boarding AS (
    SELECT DISTINCT t.route_id, st.stop_id
    FROM trips t JOIN stop_times st USING (dataset_version_id, trip_id)
    WHERE t.dataset_version_id = version_id AND st.pickup_type <> 1
  ), locations AS (
    SELECT b.route_id,
           ST_Collect(s.location::geometry ORDER BY b.stop_id)::geography AS points,
           array_agg(s.stop_name ORDER BY b.stop_id) AS names
    FROM boarding b
    JOIN stops s ON s.dataset_version_id = version_id AND s.stop_id = b.stop_id
    GROUP BY b.route_id
  )
  UPDATE routes r SET boarding_points = l.points, boarding_names = l.names
  FROM locations l
  WHERE r.dataset_version_id = version_id AND r.route_id = l.route_id;
$$;

CREATE OR REPLACE FUNCTION index_active_routes() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  PERFORM populate_boarding_points(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS index_active_routes ON dataset_versions;
CREATE TRIGGER index_active_routes AFTER UPDATE OF status ON dataset_versions
FOR EACH ROW WHEN (NEW.status = 'active' AND OLD.status IS DISTINCT FROM NEW.status
                   AND NEW.source_name = 'mot_israel_gtfs')
EXECUTE FUNCTION index_active_routes();
