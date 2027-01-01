# Security Review — Loba

**Date:** 2026-12-26  
**Scope:** `apps/mobile`, `services/backend`, `services/prediction`, `compose*.yaml`, `infra/caddy/Caddyfile`  
**Out of Scope:** Zen Mode (per repo policy), iOS native config (no `ios/` directory present), dependency advisory scans (`npm audit`, `govulncheck`, `pip-audit`), and unimplemented surfaces (`worker`, OTP, SIRI, accounts).  
**Result:** 0 Critical · 2 High · 13 Medium · 9 Low — **all 24 findings remediated in working tree (uncommitted)**.

---

## Findings & Remediation Summary

| # | Severity | File | Lines | Vulnerability | Confidence | Status |
|---|----------|------|-------|---------------|------------|--------|
| 1 | 🟠 HIGH | `services/backend/internal/platform/httpserver/server.go` | 64-66, 288-323 | Unauthenticated route planning & itinerary access (`auth` unwired) | 9/10 | Fixed (wired optional `auth.Middleware`, fail-closed `RequireAuth` in prod, rejected `LOBA_DEV_API_TOKEN` in prod) |
| 2 | 🟠 HIGH | `compose.yaml` | 8, 52, 69 | Hardcoded default PostgreSQL password inherited by `compose.prod.yaml` | 9/10 | Fixed (required via `:?` in `compose.yaml`; dev fallback moved to `compose.dev.yaml`) |
| 3 | 🟡 MEDIUM | `apps/mobile/src/services/api/backend-client.ts` | 41-47 | `EXPO_PUBLIC_LOBA_API_TOKEN` can be baked into release APKs | 9/10 | Fixed (gated behind `__DEV__`; cleared during `install-android-release.ps1`) |
| 4 | 🟡 MEDIUM | `apps/mobile/android/app/src/main/AndroidManifest.xml` | 17 | `allowBackup="true"` backs up Home/Work coords & ride history | 9/10 | Fixed (`android:allowBackup="false"`) |
| 5 | 🟡 MEDIUM | `apps/mobile/android/app/build.gradle` | 100-112 | Release APK signed with committed public debug keystore | 9/10 | Fixed (added `signingConfigs.release` via `LOBA_RELEASE_*` env vars; fails when `LOBA_REQUIRE_RELEASE_SIGNING=true`) |
| 6 | 🟡 MEDIUM | `services/backend/internal/platform/httpserver/server.go` | 54-66 | No rate limiting in API, Caddy, or prediction service | 9/10 | Fixed (added bounded per-IP fixed-window rate limiter via `LOBA_RATE_LIMIT_RPM`, default 120) |
| 7 | 🟡 MEDIUM | `services/backend/Dockerfile` | 5-14 | Lockfiles ignored (`go.sum`/`uv.lock`); `go mod tidy` in build | 9/10 | Fixed (Go copies `go.sum` and builds `-mod=readonly`; Python copies `uv.lock` and runs `uv sync --frozen`) |
| 8 | 🟡 MEDIUM | `apps/mobile/src/services/api/backend-client.ts` | 28-32 | Cleartext HTTP default API URL; no non-dev HTTPS check | 8/10 | Fixed (enforced `https://` in `getBackendApiBaseUrl()` when `!__DEV__`) |
| 9 | 🟡 MEDIUM | `services/backend/internal/transit/ingest.go` | 69-83, 261-395 | Unbounded GTFS ZIP decompression & in-memory buffering | 8/10 | Fixed (`io.LimitReader` 2 GiB cap per entry; streamed `copyAgencies`/`copyStops`/`copyRoutes` via `pgx.CopyFromFunc`) |
| 10 | 🟡 MEDIUM | `services/backend/internal/transit/store.go` | 80-82 | Excessive `limit` cap (50,000) & unbounded bbox on `/api/v1/stops` | 8/10 | Fixed (5° max bbox span on `/api/v1/stops`; cap lowered to 40,000 to match Israel catalog bootstrap) |
| 11 | 🟡 MEDIUM | `compose.yaml` | 18-34 | Unauthenticated internal Redis/NATS & exposed `-m 8222` | 8/10 | Fixed (removed `-m 8222` from base/prod; enabled Redis `--requirepass` and NATS `--auth` in prod) |
| 12 | 🟡 MEDIUM | `services/backend/internal/realtime/tracker.go` | 34-75 | Unbounded vehicle map & no future-timestamp validation | 8/10 | Fixed (`maxVehicles = 20000` with stale eviction; rejects zero or >2m-future `ObservedAt`) |
| 13 | 🟡 MEDIUM | `services/backend/internal/routing/service.go` | 62-75 | Missing `walkingSpeedMps` bounds check (duration overflow risk) | 8/10 | Fixed (validated `walkingSpeedMps` in `[0.4, 3.5]` and `serviceDate` as `YYYY-MM-DD`) |
| 14 | 🟡 MEDIUM | `services/backend/internal/transit/store.go` | 514 | Raw search queries embedded in Redis keys & logged on error | 8/10 | Fixed (SHA-256 hashed normalized query in cache key; removed raw key from `RedisCache` warning logs) |
| 15 | 🟡 MEDIUM | `compose.prod.yaml` | 4-37 | Unhardened `ingest` container; incomplete `prediction`/`caddy` hardening | 8/10 | Fixed (added `read_only`, `tmpfs`, `no-new-privileges`, `cap_drop: [ALL]`, and resource limits) |
| 16 | ⚪ LOW | `apps/mobile/android/app/src/main/AndroidManifest.xml` | 5-8 | Excess Android permissions (`SYSTEM_ALERT_WINDOW`, storage) | 9/10 | Fixed (removed `SYSTEM_ALERT_WINDOW`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`) |
| 17 | ⚪ LOW | `services/backend/internal/platform/httpserver/server.go` | 405-415 | Overly permissive wildcard CORS (`*`) | 9/10 | Fixed (allowlist via `LOBA_CORS_ALLOWED_ORIGINS`; restricted to `GET, POST, OPTIONS`; no wildcard in prod) |
| 18 | ⚪ LOW | `services/backend/internal/routing/service.go` | 130-136 | Weak randomness fallback (`UnixNano`) & 64-bit itinerary ID | 8/10 | Fixed (16 random bytes; fails closed on `crypto/rand` error) |
| 19 | ⚪ LOW | `services/backend/internal/platform/httpserver/server.go` | 53 | Unconditional trust of proxy IP headers (`middleware.RealIP`) | 8/10 | Fixed (gated behind `LOBA_TRUST_PROXY_HEADERS=true`) |
| 20 | ⚪ LOW | `services/backend/internal/platform/httpserver/server.go` | 304 | Raw error string returned on `POST /api/v1/routes/plan` | 8/10 | Fixed (mapped `ErrInvalidInput` to 400; logged unexpected errors server-side and returned generic 502) |
| 21 | ⚪ LOW | `services/backend/cmd/api/main.go` | 90-102 | Missing `ReadHeaderTimeout`/`IdleTimeout`; tight `WriteTimeout` | 8/10 | Fixed (`ReadHeaderTimeout: 5s`, `IdleTimeout: 60s`, `MaxHeaderBytes: 1 MiB`, handler timeout `12s`) |
| 22 | ⚪ LOW | `services/prediction/src/loba_prediction/app.py` | 81-118 | No service auth; `/openapi.json` enabled by default | 8/10 | Fixed (disabled `/openapi.json` in prod; added constant-time `X-Service-Token` check) |
| 23 | ⚪ LOW | `services/backend/internal/transit/ingest_shapes.go` | 63-77 | Missing `defer rows.Close()` in `BackfillActiveShapes` | 8/10 | Fixed (added `defer rows.Close()`) |
| 24 | ⚪ LOW | `services/backend/internal/transit/ingest.go` | 35-60 | `LOBA_GTFS_URL` lacks HTTPS scheme/host/redirect checks | 7/10 | Fixed (enforced `https://`, non-empty host, max 5 HTTPS-only redirects) |

---

## Notable Positive Controls Observed

- Parameterized SQL queries throughout (`$1..$N` and `pgx.CopyFrom`) with proper `LIKE` wildcard escaping.
- Strict JSON body caps (256 B on nearby search, 64 KiB on route planning) and coordinate validation.
- Privacy-by-design defaults: on-device coordinate rounding, no raw location trails in ride history, opt-in personalization (`consent_enabled=False`), and no query-string logging.
- No `WebView`, `eval()`, `new Function()`, `dangerouslySetInnerHTML`, or `console.*` leaks in `apps/mobile/src/`.
- Non-root container users (`nonroot` distroless for Go, UID `10001` for Python) and security headers in `infra/caddy/Caddyfile`.

---

## Verification

- `go test ./...` (`services/backend`): **PASS** (all packages ok)
- `rtk uv run pytest -q` (`services/prediction`): **PASS** (6 passed)
- `rtk npx tsc --noEmit` (`apps/mobile`): **PASS** (0 errors)

---

## Deployment Prerequisites & Follow-Ups

- Wire a concrete `auth.TokenVerifier` (e.g., Supabase JWKS) before enabling production route planning.
- Supply `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `NATS_AUTH_TOKEN`, `LOBA_INTERNAL_SERVICE_TOKEN`, and `LOBA_RELEASE_STORE_*` via your deployment secret store.
- Run `npm audit --omit=dev`, `govulncheck ./...`, and `pip-audit` in CI/staging.
- Re-audit `worker`, OTP, SIRI, and account/journey HTTP endpoints once implemented.
