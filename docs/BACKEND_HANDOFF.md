# Loba Backend & Mobile Integration Handoff

**Branch:** `feat/backend` (branched from `feat/front-init`; existing mobile UI/UX preserved, Zen Mode out of scope)
**Repo Root:** `D:\Doron\loba`

---

## 1. What Was Built (Milestones 0–8)

### Architecture & Services
- **Go Core API (`services/backend/`)**: Go 1.24 + Chi router + pgx/v5 + Redis + NATS + PostGIS/TimescaleDB.
  - Binaries: `cmd/api`, `cmd/migrate`, `cmd/ingest`, `cmd/worker`.
  - Migrations: `services/backend/migrations/0001_init_extensions_and_core.sql`, `0002_static_transit.sql`, `0003_journeys_and_accounts.sql`.
  - Packages: `internal/{platform,transit,routing,realtime,personalization,journeys,notifications,auth}/`.
  - Middleware: RequestID, RealIP, Recoverer, 15s Timeout, Gzip `Compress(5)`, CORS (`*`), structured logging.
- **Python Prediction Service (`services/prediction/`)**: FastAPI + `uv`, serving `POST /v1/eta/baseline` on port `8090`.
- **Daily Israeli MOT GTFS Ingester (`services/backend/internal/transit/ingest.go`, `cmd/ingest/main.go`)**:
  - Downloads `israel-public-transportation.zip` (~160 MB) from Ministry of Transport GTFS.
  - Atomically imports agencies, stops (PostGIS `GEOGRAPHY(POINT, 4326)`), routes, trips, timed stop times, and service calendars and exceptions into PostgreSQL. It also preserves the original compressed archive in database chunks.
  - Runs at startup and daily at 04:00 Israel time by default in the `ingest` Docker Compose service. Set `LOBA_GTFS_REFRESH_TIME` in 24-hour `HH:MM` format to change the time.
  - **Currently active dataset:** 37 agencies, **35,399 Israeli stops**, **7,981 routes**, **358,156 trips**, and **13,947,295 timed stop records**.
- **Contracts & Infra**:
  - OpenAPI spec: `contracts/openapi/loba-v1.yaml`
  - Docker Compose: `compose.yaml`, `compose.dev.yaml`, `compose.prod.yaml`
  - CI/Ops: `.github/workflows/backend-ci.yml`, `Makefile`, `infra/{caddy,ansible,monitoring,backup}/`, `tests/fixtures/gtfs/`, `tests/load/k6-smoke.js`, `docs/BACKEND_PLAN.md`.

### Mobile Frontend Integration (`apps/mobile/`)
- **`apps/mobile/src/services/api/backend-client.ts`**:
  - HTTP client for Go API routes including `/api/v1/health`, `/api/v1/transit/status`, `/api/v1/stops`, and `/api/v1/lines`.
  - Set `EXPO_PUBLIC_LOBA_API_URL` to `http://127.0.0.1:8080/api/v1` for Android over USB and forward port 8080 with `adb reverse`.
- **`apps/mobile/src/services/transit/transit.ts` & `station-catalog-cache.ts`**:
  - Removed synthetic `stops` / `homeRailStops`.
  - `stationCatalog` (`mot-israel-gtfs-v3`) fetches all Israeli stops (`bbox=[34.2, 29.4, 35.9, 33.4]`, `limit=40000`) and lines from `/api/v1/stops` and `/api/v1/lines`.
  - Cache limits raised to `50,000` items / `15 MB` to hold the full national catalog.
- **`apps/mobile/src/services/planning/planning.ts`**: Wired to `backendClient`.

---

## 2. How to Run the Backend Stack

### Start all services (Docker Compose)

The development overlay supplies a local Postgres password when the shell and `.env` omit it. The production overlay requires an explicit `POSTGRES_PASSWORD`.

```powershell
cd D:\Doron\loba
docker compose -f compose.yaml -f compose.dev.yaml up -d
```

### Rebuild after Go/Python code changes
```powershell
docker compose -f compose.yaml -f compose.dev.yaml up -d --build api prediction
```

### Apply database migrations before starting a rebuilt importer

```powershell
docker compose -f compose.yaml -f compose.dev.yaml build api ingest
docker compose -f compose.yaml -f compose.dev.yaml run --rm --no-deps --entrypoint /usr/local/bin/loba-migrate api
docker compose -f compose.yaml -f compose.dev.yaml up -d --no-deps api ingest
```

### Running Containers & Ports
| Container | Port (Host) | Purpose |
|---|---|---|
| `loba-api-1` | `127.0.0.1:8080` | Go Core API (`/api/v1/*`) |
| `loba-prediction-1` | internal (8090) | Python FastAPI prediction service |
| `loba-ingest-1` | — | Daily Israeli MOT GTFS ingester (04:00 Israel time by default) |
| `loba-postgres-1` | internal (5432) | PostgreSQL + PostGIS + TimescaleDB |
| `loba-redis-1` | internal (6379) | Redis cache |
| `loba-nats-1` | internal (4222) | NATS JetStream |

### Verify Live Endpoints
```powershell
Invoke-RestMethod http://127.0.0.1:8080/api/v1/health
Invoke-RestMethod http://127.0.0.1:8080/api/v1/transit/status
(Invoke-RestMethod "http://127.0.0.1:8080/api/v1/stops?bbox=34.2,29.4,35.9,33.4&limit=40000").stops.Count
Invoke-RestMethod "http://127.0.0.1:8080/api/v1/lines?limit=5"
```

---

## 3. Verification Status

- **Go unit tests:** `go test -v ./...` in `services/backend` — **9/9 passing**
- **Python tests:** `uv run pytest -q` in `services/prediction` — **6/6 passing**
- **Mobile TypeScript:** `tsc --noEmit` in `apps/mobile` — **0 errors**
- **Mobile Jest tests:** `59/66` suites passing (`254/283` tests). The 7 failing transit suites (`home-transit-query`, `station-catalog-cache`, `route-map`, `three-modes`, `transit-search-navigation`, `catalog-index`, `line-stops`) previously relied on the removed synthetic `stops` array and unmocked `fetch()` in Jest.

---

## 4. Home Stop Loading

Home requests real GTFS stops for the rounded, settled map viewport on initial load, pan, zoom, and recenter. Home coalesces rapid camera settles and requests grouped stop data. The API counts every stop in the requested bounds. Wide or dense views receive geographic clusters and singleton stops. A close view receives individual stops when it contains at most 96. Marker refreshes swap the result without fading the station layer. Home keeps its station-data retry action and shows a stop’s static information when departures are unavailable. Home previews and station boards read scheduled departures from `GET /api/v1/stops/{id}/departures`. The timetable provides the selected Israel service day. The national catalog remains available for transit search.

The station merge follow-up passed the mobile typecheck, the Home Jest suite, the additional viewport retention regression, and backend `go test ./...`. Local requests to `GET /api/v1/stops` verified exact counts with 9 markers for 35,399 national stops, 34 markers for 1,508 city stops, 33 markers for 131 stops in a dense close view, and 6 individual stops in a sparse close view. Physical-device rendering and frame timing remain unverified. [Mobile viewport hook](../apps/mobile/src/features/home/hooks/use-home-transit.ts) · [Backend grouping](../services/backend/internal/transit/store.go) · [Decision](DECISIONS.md#2026-12-25--home-station-marker-budget)

Home requests trains from zoom 11, light rail from zoom 12.5, and buses from zoom 14.5. Below zoom 11 it skips station requests and clusters cached stops locally. Station markers update without animation. Mobile typechecking, all 44 Home tests, and backend `go test ./...` passed. The restarted local API returned 9 overview clusters and capped the dense detail request at 96 individual stops. [Viewport query](../apps/mobile/src/features/home/hooks/use-home-transit.ts)

Home requests `includeMode=true` for stop icons and filters. The restarted local API returned 89 bus, 6 light rail, and 1 train stop for a 96-stop Jerusalem viewport. A repeat request used the cached rail lookup. Mobile typechecking, 68 targeted tests, and backend `go test ./...` passed. The map keeps each cluster badge at its original center. [Mode lookup](../services/backend/internal/transit/store.go)

Home uses `trainOnly=true` from zoom 11 and `railOnly=true` from zoom 12.5. The restarted local API returned train and light rail stops only for a wider Jerusalem request. The close request returned all three modes within its 96-stop limit, and a one-stop request prioritized rail. Mobile typechecking, 69 targeted tests, and backend `go test ./...` passed. The MapLibre style test evaluated rail symbols at both zoom thresholds and verified that bus symbols retain their size. [Viewport query](../apps/mobile/src/features/home/hooks/use-home-transit.ts) · [Station symbols](../apps/mobile/src/features/home/components/native-station-symbols.tsx)

Local API verification via PowerShell `Invoke-RestMethod` returned 1,912 stops for a western test viewport and 50 for an eastern test viewport, each with a requested limit of 5,000. The national request returned 35,399 stops with a requested limit of 40,000. Mobile verification from the repository root used `npm --prefix apps/mobile run typecheck` and `npm --prefix apps/mobile test -- --runInBand`. TypeScript passed. Jest passed 61 of 66 suites and 257 of 283 tests, including the updated Home viewport and catalog-cache tests. The five failures are the previously listed `route-map`, `three-modes`, `transit-search-navigation`, `catalog-index`, and `line-stops` suites. The follow-up stop-rendering check used `npm --prefix apps/mobile run typecheck` and `npm --prefix apps/mobile test -- --runInBand tests/home`. TypeScript and all 42 Home tests passed. A local API comparison for the same wide western viewport returned 3,739 stops under the previous limit and 800 unique stops with the quadrant budget. After rebuilding the local API, grouped requests matched the raw counts for all three test viewports. The wide western view represented 3,739 stops with 83 map features, the close view returned 286 individual stops, and the national view represented 35,399 stops with 22 map features. The native layer test covers exact count propagation, fade-in, and tapping a cluster. Physical-device map rendering and frame time remain unverified.

## 5. Scheduled departures verification

The local importer activated the full Ministry archive. A Rehovot-area stop returned 60 upcoming departures and 284 departures for the selected service day through the running API. Go tests, mobile TypeScript, and all 49 targeted Home and catalog-cache tests passed. The first import took about two minutes after downloading. The next scheduled refresh and phone rendering remain unverified.

## 6. Recommended Next Steps for Pickup

1. **Live SIRI / GTFS-RT credentials**: Configure real MOT SIRI credentials in `.env` so `realtimeFeeds.siri` transitions from `simulated` / `awaiting_credentials` to live arrivals.
2. **Update Jest mocks for the 5 remaining transit test suites**: Mock `backendClient.fetchStops` / `backendClient.fetchLines` in Jest setup or test fixtures so all 66 mobile test suites pass without synthetic production data.
