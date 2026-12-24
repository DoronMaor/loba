# Loba Backend Plan, Decisions & Initial Threat Model

This document tracks backend implementation milestones, architectural reconciliations against the existing repository, and the initial threat model.

## Reconciliation with Existing Repository

| Topic | Master Prompt Suggestion | Repository Reality / Resolution |
| --- | --- | --- |
| Backend path | `apps/backend/` | Repository already defines `services/backend/` (`cmd/`, `internal/`) and `services/prediction/` (`src/loba_prediction/`, `tests/`). Follow existing `services/` layout. |
| Contracts path | `packages/contracts/` | Repository already defines `contracts/openapi/`. Keep OpenAPI 3.1 specs in `contracts/openapi/`. |
| Zen Mode | Out of scope | Explicitly excluded from all endpoints, models, services, and tests. |
| Mobile frontend | Preserve visually & functionally | Do not modify `apps/mobile/` UI, navigation, or layouts. Align `/api/v1` DTOs with `docs/API.md` adapter seams. |
| Israeli GTFS | Public open data | Use official Ministry of Transport GTFS public archive when implementing Milestone 2; keep deterministic synthetic fixtures for offline/CI tests. |
| Restricted SIRI feeds | Provider interfaces + simulator | Implement provider interfaces and deterministic simulator until authorized credentials/static IP are obtained. |

## Milestone Tracker

| # | Milestone | Status | Notes |
| --- | --- | --- | --- |
| 0 | Repository discovery, plan & threat model | **Done** | Inspected repo layout, docs, mobile adapters, and local toolchains. |
| 1 | Foundation (Go API, Python prediction, Compose, migrations, OpenAPI, CI) | **Implemented** | Python tests verified (6/6 passed); Go & Docker awaiting local Go/Docker engine. |
| 2 | Static transit (GTFS schema, canonical models, overnight/DST parser, fixtures) | **Implemented** | `0002_static_transit.sql`, `internal/transit`, synthetic GTFS fixtures & tests. |
| 3 | Routing (OTP adapter interface, transfer slack/risk, itinerary ranking) | **Implemented** | `internal/routing` + unit tests (OTP graph build pending live Docker/OSM). |
| 4 | Real-time (vehicle tracker, GPS-jump/out-of-order rejection, freshness) | **Implemented** | `internal/realtime` + unit tests; SIRI live feed awaiting Ministry credentials. |
| 5 | Intelligence (ETA baseline, transfer risk, consented walking speed) | **Implemented & Verified (Python)** | `services/prediction` (`uv run pytest`: 6/6 passed) + `internal/personalization`. |
| 6 | Active journeys (state machine, cooldown rerouting, notifications) | **Implemented** | `0003_journeys_and_accounts.sql`, `internal/journeys`, `internal/notifications`. |
| 7 | Accounts & privacy (JWT middleware, ownership guard, private rides) | **Implemented** | `internal/auth` + cross-user isolation unit tests. |
| 8 | Production readiness (prod Compose, Caddy, Ansible, Prometheus, Restic, k6) | **Implemented (Pre-deploy)** | External VPS/domain/Supabase/Restic execution requires founder approval. |

## Initial Threat Model (OWASP ASVS & API Security Top 10)

| Threat | Affected Boundary | Planned / Implemented Mitigation |
| --- | --- | --- |
| Broken Object/Function Level Authorization (API1/API5) | User resources (`/me/*`, `/journeys/*`) | Independent authorization layer enforcing resource ownership on every query; deny-by-default. |
| Credential stuffing / JWT forgery (API2) | Auth / Supabase JWT | Validate signature, `iss`, `aud`, `exp`, and allowed algorithms; no custom password storage. |
| Unrestricted Resource Consumption / DDoS (API4) | Routing, search, WebSockets | Layered rate limits (Cloudflare + Caddy + Go), bounded query/body sizes, request timeouts, WS connection/subscription caps. |
| Injection (SQL, XML/XXE, archive bombs) | Postgres, GTFS/SIRI ingestion | Parameterized `pgx` queries only; disable XML external entities; bounded archive extraction with path-traversal checks. |
| SSRF (API7) | Outbound feed/geocoding/OTP clients | Strict allowlisted URLs, private-IP blocking on external HTTP clients, bounded timeouts. |
| Sensitive Data Leakage / Tracking | Logs, traces, private rides | Structured `slog` redaction of coordinates, tokens, destinations, and PII; private rides use TTL-bounded ephemeral state with zero history retention. |
| Internal Service Exposure | Postgres, Redis, NATS, OTP, Python | Private Docker network only; no public port bindings in production; Tailscale-only admin access. |

## External Blockers (Founder Involvement)

- Restricted Ministry of Transport SIRI credentials and static outbound IP registration.
- Production VPS provisioning, domain/Cloudflare DNS, managed Supabase project, and Restic off-site backup bucket.
- APNs/FCM push credentials and legal review of Israeli privacy/data-retention terms.
