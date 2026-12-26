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

The mobile client uses the Go API for backend requests. Prediction stays on the Docker network. Any future rider-facing ETA endpoint belongs in the Go API contract. Production publishes only Caddy's HTTP and HTTPS ports. The development override binds the Go API and local infrastructure tools to loopback.

## External Blockers (Founder Involvement)

- Restricted Ministry of Transport SIRI credentials and static outbound IP registration.
- Production VPS provisioning, domain/Cloudflare DNS, managed Supabase project, and Restic off-site backup bucket.
- APNs/FCM push credentials and legal review of Israeli privacy/data-retention terms.

### Home station viewport

Grouped stop requests count every GTFS stop in the bounds. Close requests probe up to 97 stops and return all individual stops when there are at most 96. Wider or denser requests aggregate into power-of-two geographic cells. Home uses individual stop requests with the optional service mode. The store caches rail and light rail stop IDs per active GTFS dataset, including associated parent stations, to avoid joining stop times on every camera move. Home uses the same lookup to restrict its wider viewports to rail stops and prioritize rail within the close viewport budget.

### Scheduled GTFS refresh and departure boards

The importer refreshes at startup and every `LOBA_GTFS_REFRESH_INTERVAL_HOURS` hours (24 by default). It stores the original compressed Ministry archive in Postgres so optional feed files and unused columns remain available. It streams agencies, stops, routes, trips, timed stop times, weekly service calendars, and calendar exceptions into the versioned tables. The advisory lock serializes imports. A failed import leaves the current dataset active. A matching checksum skips a refresh after its original archive has been retained.

The departure board serves scheduled pickup times by stop or parent station and includes route identity, line, mode, destination, and pickup rules. It applies Israel service days, overnight times, and calendar additions and removals. Live disruptions and closure status require an operational realtime source. Shapes, transfers, and additional feed metadata remain in the original archive until given dedicated read models. Historical datasets and archives are retained, so Postgres storage use grows with each distinct feed.

### Transit Search

Search queries the active GTFS dataset by line name or number, and by stop name or code. Line results expose route metadata and one ordered GTFS trip per direction. Line Details receives the published shape for the selected trip when the feed includes it. Live vehicle tracking remains separate. See the [OpenAPI contract](../contracts/openapi/loba-v1.yaml).

### Routing and guidance availability

Route planning is unavailable until a routing candidate provider is configured. The backend simulator is available only through explicit `LOBA_ENABLE_SIMULATED_ROUTING=true` and its results are labeled simulated. Live trip patterns, access legs, and guidance remain separate backend deliverables.
