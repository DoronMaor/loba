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

## Static and real-time ingestion implementation plan

**Status: Credential-free GTFS-RT worker implemented.** The Go ingester stages and activates GTFS versions in Postgres. `cmd/worker` polls full GTFS-RT snapshots independently and shares a versioned Redis snapshot with the API. Local HTTP tests cover conditional polling and catalog replacement with a synthetic protobuf feed. Provider-specific SIRI mapping, GBFS pilot coverage, actual catalog memory measurements and a Compose integration run remain pending. [Runtime configuration](TRANSIT_DATA.md#gtfs-rt-worker)

| Order | Work | Acceptance criteria before live credentials |
| --- | --- | --- |
| 1 | **Build the static index** in `internal/transit`. Load the active `dataset_version_id` from Postgres into an immutable index keyed by trip, stop, and route. Include agency ownership, direction, ordered stop sequences, and service calendars and exceptions. Use version IDs on every load query and reuse the existing Israel service-day logic. Check the active version at worker startup and periodically thereafter, independently of the feed poll interval. Build and validate a replacement off the read path, recheck the active version, then publish with an atomic pointer swap. | A batch shares one index generation from start to finish. A concurrent activation cannot mix old and new rows. A failed rebuild keeps the prior index usable internally. The API suppresses old-version live matches when its schedule has moved ahead. Benchmark cold load, lookup latency, and peak memory while both versions coexist on a representative catalog. |
| 2 | **Define normalized adapters** in `internal/realtime`. Use typed records for vehicle observations, trip updates, alerts, and optional GBFS availability. Preserve provider and feed identifiers, namespace native IDs, and resolve references to the static catalog only where a mapping is known. Store instants in UTC with separate optional source observation time, fetch time, and ingestion time. Keep GTFS service date and trip start time as service-day fields. Start with a synthetic GTFS-RT protobuf adapter and the simulator. Add GBFS JSON fixtures for bike-share coverage if selected for the pilot. Use synthetic SIRI fixtures for shared behaviors pending provider specifications. | Fixture decoding produces the same canonical records across runs. Cover reused IDs across sources, overnight trips, calendar exceptions, repeated stop visits, missing timestamps, and ambiguous matches. Record bounded diagnostics for unresolved matches and omit them from schedule overlays. |
| 3 | **Add conditional polling** in `cmd/worker` and share the HTTP mechanics across adapters. Give each configured resource its own timer and validator state, keyed by endpoint and feed identity. Send `If-None-Match` and `If-Modified-Since` when validators are available. On `304`, record a successful check and skip the decoder. On `200`, advance validators only after the validated batch is accepted. Support feeds without validators, bounded response sizes, request deadlines, cancellation, and backoff with jitter and `Retry-After` handling. | A local HTTP test server proves header reuse, zero decoder calls on `304`, and recovery after malformed responses, `429`, and timeouts. Polling continues on the resident schedule during a GTFS rebuild. A `304` or a failed request cannot refresh the observation clock. Configure cadence per source, with live values set after provider quotas and observed update rates are known. |
| 4 | **Resolve alert scopes** against the pinned index before publishing. Keep the original selectors, provider alert ID, translations, and active periods. Treat each informed entity as an alternative scope and apply supplied agency, route, direction, trip, and stop constraints together within that scope. Derive affected stops and trips using indexes and service dates where relevant. Preserve explicit broad scopes when expansion would exceed a configured bound, and preserve unresolved scope separately. Re-resolve active alerts from stored selectors on a schedule swap even when the next alert poll returns `304`. | Fixtures cover agency-wide, route-wide, trip-specific, stop-specific, direction-filtered, overlapping, expired, and unresolved alerts. Results are deduplicated, version-tagged, and bounded. A removed route or stop cannot inherit an alert solely because a new entity reuses its display name. |
| 5 | **Wire the worker to API consumption.** Use the existing cache infrastructure for bounded, expiring current snapshots shared across the worker and API processes. Publish each source generation atomically with its static version, provenance, and timing metadata. Keep scheduled departures available when live data is stale, unavailable, or version-mismatched. Mark fixtures as simulated. Update the OpenAPI contract if exposing new live or alert fields. | Run the worker and API together against local feeds. Verify startup without a live feed, poll-to-read, old observations expiring after `304`, static swaps, worker restart, and scheduled fallback. Preserve Hebrew and English alert translations and test degraded results through the existing API entry points. |

Track poll outcomes, successful check age, observation age, unmatched references, alert resolution counts, index version and build duration. Keep feed secrets, raw payloads, and passenger location out of logs. Use bounded current state for the first milestone. Review provider terms and product retention decisions before adding a persistent live history. Follow the existing schedule retention behavior during this work.

### Live-feed pilot dependencies

Obtain authorized Ministry endpoints, credentials, provider documentation and samples, any required static outbound IP registration, and clearance for use and retention. Confirm feed entities and delivery semantics, including how deletions and full or differential updates work, timestamp reliability, permitted polling cadence, and identifiers shared with GTFS. Implement the provider-specific SIRI mapping once those details are confirmed. In an authorized pilot environment, measure freshness and join coverage by agency and mode, compare the fallback behavior with fixture results, and agree on freshness thresholds and pilot coverage before enabling rider-facing live data. Production enablement requires founder approval.

Run `go test ./...` and `go test -race ./internal/transit ./internal/realtime` from `services/backend`, then exercise Compose with fixture feeds. Record results and remaining provider-dependent cases in the implementation issues. [Transit data](TRANSIT_DATA.md) · [Product requirements](PRODUCT.md) · [API contracts](../contracts/openapi/loba-v1.yaml)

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

The scheduled GTFS import has a 60-minute deadline by default. Set `LOBA_GTFS_IMPORT_TIMEOUT_MINUTES` to adjust it. After the bulk load, the importer refreshes Postgres planner statistics before selecting label trips and generating boarding points. It logs schedule load and label completion separately so a timeout can be traced without exporting raw error text to Grafana.

Upcoming departure boards compute the eligible whole-second GTFS offsets per Israel service day before joining trips or calendars. PostgreSQL uses these bounds with the existing stop-time index. On January 1, 2027, replaying the same 60 local requests on dataset 4 reduced Grafana server p95 from 116 ms to 80.5 ms. The workload included 45 upcoming boards and 15 dated boards. All requests succeeded, and all dated responses matched. Fixed-time SQL comparisons also matched for upcoming, overnight, and direction-filtered boards. `go test ./...` passed in `services/backend`.

The importer refreshes at startup and daily at 04:00 in `Asia/Jerusalem`. Set `LOBA_GTFS_REFRESH_TIME` in 24-hour `HH:MM` format to change the time. If an import spans the scheduled time, it completes before the worker schedules the next day. It stores the original compressed Ministry archive in Postgres so optional feed files and unused columns remain available. It streams agencies, stops, routes, trips, timed stop times, weekly service calendars, and calendar exceptions into the versioned tables. The advisory lock serializes imports. A failed import leaves the current dataset active. A matching checksum skips a refresh after its original archive has been retained.

The departure board serves scheduled pickup times by stop or parent station and includes route identity, line, mode, destination, and pickup rules. It applies Israel service days, overnight times, and calendar additions and removals. Live disruptions and closure status require an operational realtime source. Shapes, transfers, and additional feed metadata remain in the original archive until given dedicated read models. Historical datasets and archives are retained, so Postgres storage use grows with each distinct feed.

### Transit Search

Transit labels are derived from the existing MOT archive before activation. Migrations 0007 and 0008 add passenger labels and ordered boarding names. For an existing catalog run `loba-ingest --backfill-labels` after migration. An unchanged feed also fills missing labels on the next ingest. The first published direction uses the same representative trip as Line Details. Ignore prohibited boarding and alighting endpoints. Read the city from stop_desc, split city_headsign values, and substitute the terminal for numeric train headsigns. Preserve raw schedule fields. Search covers origins, terminals, destinations and cities. Proximity labels are response-only. Station departures retain their own trip direction.

Line numbers (digits with optional Hebrew or English letters) match the beginning of the public short name only. Exact matches precede prefixes. Internal ID lookup remains available through `GET /lines/{id}`.

#### Proximity ranking

Migration 0006 backfills the active feed and collects distinct boarding stops across directions on each dataset activation. The API evaluates PostGIS spherical distances against matching routes or stations before limiting results. Exact public line numbers precede prefixes. Station codes and IDs precede exact names, then fragments. Unknown distances sort last within each tier. Names and IDs break ties.

The POST variants accept a bounded JSON point and return no-store responses. Place searches with a point bypass Redis. Keep request bodies out of telemetry and never put coordinates in URLs or persistent caches. GET remains available without location. Verify with [the search smoke test](../scripts/test-line-search.ps1).

Search queries the active GTFS dataset by line name or number, and by stop name or code. Line results expose route metadata and one ordered GTFS trip per direction. Line Details receives the published shape for the selected trip when the feed includes it. Live vehicle tracking remains separate. See the [OpenAPI contract](../contracts/openapi/loba-v1.yaml).

### Routing and guidance availability

Route planning is unavailable until a routing candidate provider is configured. The backend simulator is available only through explicit `LOBA_ENABLE_SIMULATED_ROUTING=true` and its results are labeled simulated. Live trip patterns, access legs, and guidance remain separate backend deliverables.

### Itinerary line details

Planned and stored transit legs carry the GTFS `routeId` for Line Details. The development simulator selects catalog routes by geography and mode and uses ordered stops from the same line. Its times and transfers remain simulated. Without a usable catalog route the leg has no link. Clients never infer identity from `routeShortName`.

### Transit service identity

The planner binds catalog IDs independently of display numbers for all transit modes. Run the label backfill on existing archives to populate blank rail numbers from numeric headsigns. The line API separates noPickup from passenger-facing restrictions so normal rail termini do not create sections. See [Transit data](TRANSIT_DATA.md).

### Displayed trip restrictions

Migration 0009 and the archive label importer provide per-occurrence restrictions for both directions on Line Details. See [Line stop access](TRANSIT_DATA.md#line-stop-access) for rollout and the [API contract](../contracts/openapi/loba-v1.yaml).

Scheduled departure rows include the trip direction ID alongside route ID so station boards can open the matching published line direction. The date-filtered API remains available. Line stops include the displayed trip’s stopSequence for station-to-line navigation.

### Strategic rail source ingestion

[Migration 0010](../services/backend/migrations/0010_rail_strategic.sql) stores the Ministry segment catalog and shape archive independently. [The scheduled importer](../services/backend/internal/transit/rail_strategic.go) refreshes both resources each run with bounded HTTPS requests and archive checks. See [source handling](TRANSIT_DATA.md#ministry-strategic-railway-layer). Passenger geometry reconstruction remains pending source availability and validation.
