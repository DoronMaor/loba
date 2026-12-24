-- 0003_journeys_and_accounts.sql
-- User accounts, consent/preferences, saved destinations, and non-private journey records.
-- Private rides are never persisted here; they live only in TTL-bounded ephemeral state.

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
