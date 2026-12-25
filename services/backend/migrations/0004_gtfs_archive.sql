CREATE TABLE gtfs_archive_parts (
    dataset_version_id BIGINT NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    part_number INTEGER NOT NULL,
    content BYTEA NOT NULL,
    PRIMARY KEY (dataset_version_id, part_number)
);

ALTER TABLE stop_times ADD COLUMN pickup_type SMALLINT NOT NULL DEFAULT 0;
CREATE INDEX idx_stops_parent ON stops (dataset_version_id, parent_station) WHERE parent_station IS NOT NULL;
