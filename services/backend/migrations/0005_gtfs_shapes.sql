CREATE TABLE gtfs_shape_points (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    shape_id TEXT NOT NULL,
    point_sequence INTEGER NOT NULL,
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    PRIMARY KEY (dataset_version_id, shape_id, point_sequence)
);

ALTER TABLE dataset_versions ADD COLUMN shapes_imported BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX idx_trips_route_direction ON trips (dataset_version_id, route_id, direction_id, trip_id);
