#!/usr/bin/env bash
set -euo pipefail

# Restores the latest (or specified) Restic PostgreSQL dump into the target database.
# Usage: SNAPSHOT_ID=latest ./infra/backup/restic-restore.sh

: "${RESTIC_REPOSITORY:?RESTIC_REPOSITORY is required}"
: "${RESTIC_PASSWORD:?RESTIC_PASSWORD is required}"

SNAPSHOT="${SNAPSHOT_ID:-latest}"

restic dump "${SNAPSHOT}" /loba-postgres.dump \
  | docker compose exec -T postgres \
      pg_restore -U "${POSTGRES_USER:-loba}" -d "${POSTGRES_DB:-loba}" --clean --if-exists
