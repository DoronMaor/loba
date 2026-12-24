-- 0001_init_extensions_and_core.sql
-- Enables core PostgreSQL extensions and creates versioned dataset metadata.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS timescaledb;

CREATE TABLE IF NOT EXISTS dataset_versions (
    id BIGSERIAL PRIMARY KEY,
    source_name TEXT NOT NULL,
    version_tag TEXT NOT NULL UNIQUE,
    checksum_sha256 TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('staging', 'validated', 'active', 'superseded', 'failed')),
    validation_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    activated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_dataset_versions_active
    ON dataset_versions (source_name, status)
    WHERE status = 'active';
