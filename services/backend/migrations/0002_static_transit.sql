-- 0002_static_transit.sql
-- Canonical static GTFS transit tables scoped by dataset_version_id for atomic activation.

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

CREATE TABLE IF NOT EXISTS routes (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    route_id TEXT NOT NULL,
    agency_id TEXT NOT NULL,
    route_short_name TEXT NOT NULL,
    route_long_name TEXT NOT NULL,
    route_type SMALLINT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('bus', 'rail', 'light_rail', 'other')),
    PRIMARY KEY (dataset_version_id, route_id)
);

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

CREATE TABLE IF NOT EXISTS stop_times (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    trip_id TEXT NOT NULL,
    stop_sequence INTEGER NOT NULL,
    stop_id TEXT NOT NULL,
    -- Seconds past Asia/Jerusalem service-day midnight (supports >= 86400 for overnight trips).
    arrival_seconds INTEGER NOT NULL CHECK (arrival_seconds >= 0),
    departure_seconds INTEGER NOT NULL CHECK (departure_seconds >= 0),
    PRIMARY KEY (dataset_version_id, trip_id, stop_sequence)
);

CREATE INDEX IF NOT EXISTS idx_stop_times_stop_dep
    ON stop_times (dataset_version_id, stop_id, departure_seconds);
