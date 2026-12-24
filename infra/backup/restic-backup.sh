#!/usr/bin/env bash
set -euo pipefail

# Consistent PostgreSQL dump piped to encrypted Restic off-site repository.
# Required env: RESTIC_REPOSITORY, RESTIC_PASSWORD, POSTGRES_USER, POSTGRES_DB

: "${RESTIC_REPOSITORY:?RESTIC_REPOSITORY is required}"
: "${RESTIC_PASSWORD:?RESTIC_PASSWORD is required}"

docker compose exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-loba}" -d "${POSTGRES_DB:-loba}" --format=custom \
  | restic backup --stdin --stdin-filename "loba-postgres.dump" --tag postgres

restic forget --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
restic check --read-data-subset=5%
