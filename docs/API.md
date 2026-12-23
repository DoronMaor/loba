# API specification

Proposed HTTP resources for the first trip. Commit machine-readable contracts under `contracts/openapi/` when field names and behaviors stabilize.

| Candidate operation | Response concerns |
| --- | --- |
| Search places, stops, and lines | Stable IDs, result kind, localized label, coordinates when applicable |
| Read departures | Stop and line/direction, schedule time, estimate, provenance, observation age |
| Plan trip | Legs, planned and estimated times, route trade-offs, uncertainty and degraded sources |
| Read journey updates | Current leg, next action, updated ETA, and optional replacement itinerary |

Use explicit units, stable opaque identifiers, and offset-aware timestamps. Separate the trip's service date from timestamps for overnight transport. Define pagination, rate limits, cache policy, error shape, and authentication before publishing contracts. Support retries on reads and design idempotency for future state-changing operations.

Open decisions include guest and account authentication, polling versus streaming, location precision, and journey state lifetime. Include fixture examples for scheduled-only results, stale observations, no routes, and unavailable coverage.

## Frontend fixtures

Put shared service adapters under `apps/mobile/src/services/` and feature-owned adapters or storage under the owning feature's `api/` or `data/` folder. Keep fixture records and calculations there, including place and station identities, route geometry, stop names, boarding and arrival times, transfer legs, and journey scenarios. Screens call those adapters and render their returned values. Route navigation passes the selected identifier and search inputs so later screens can load the same itinerary. Static interface copy, styling, and decorative artwork belong in the frontend.

### Route fare

Each itinerary returned by the planner may carry `fare: { currency: "ILS", amountMinor: 850, basis: "sample" }`.
`amountMinor` is a nonnegative integer in agorot for the itinerary's public transit legs, not a per-leg price.
`basis` is `sample` (synthetic preview), `estimate`, or `quoted`. Only an explicit zero denotes a free fare.
An omitted or null fare is unavailable. The app formats this response without applying tariff tables or inferring a price from the service mode.

## Mobile adapters and backend handoff

The operations below are **proposed wire contracts**, not running endpoints. The mobile adapters currently generate preview data locally. Keep screens behind the same asynchronous read/write boundary when replacing fixtures; do not make a second request just to derive a badge, route fare, or count.

| Area | Adapter responsibilities and identity |
| --- | --- |
| Places and planning (`services/demo/mock-api.ts`, `services/planning/planning.ts`, `lib/time/trip-time.ts`) | Resolve origin **and** destination by stable place ID or an explicitly chosen coordinate, not by display name. Include depart-at/arrive-by, service date, time zone and any private pickup/drop-off inputs. Return a plan and selectable itinerary IDs, ordered legs/stops, geometry, timing, transfer count and the [fare](#route-fare). “Recommended” is a label, not a production ID. Opening details or starting a ride must use the selected itinerary, not regenerate it for the current time. |
| Transit catalog and Home (`services/transit/transit.ts`, `services/transit/transport-mode.ts`) | Query stations by actual viewport bounds. Return station IDs, mode and geographic coordinates; no nearby coverage is different from an empty covered viewport. Search and favorites share catalog IDs. A displayed line number is not a direction or trip ID: use line, direction/pattern, trip and stop/platform IDs for detail, timetable and arrival queries. Return ordered stop sequences and geographic shape coordinates, not reversed labels, pixel positions or SVG paths. On the station board, a station ID/number is not proof of a boarding point for the other direction. Without direction-specific evidence, keep the station-area map, omit the boarding pin and number, and do not reuse the forward timetable. Arrival minutes alone cannot indicate whether a rider will catch or miss a service. |
| Departures and vehicles | Query by stop/platform and service date, optionally line/direction. Return scheduled and nullable estimated timestamps, destination/headsign and observation time. Vehicle positions belong to a vehicle/trip at an observed time, not to an entire line. Mark simulation explicitly; never present generated progress as an observed position. |
| Active ride (`services/journey/journey.ts`, `services/journey/journey-sessions.ts`) | Start with the selected itinerary and return a stable session ID and guidance snapshot. Read/update by session ID. Report current leg, revisions, disruptions and their provenance. Distinguish cancel from complete; retrying the same terminal operation must not duplicate a history item. History links to that session. Whether updates arrive by polling or subscription is an adapter detail. |
| Profile and saved choices | Profile, line/station favorites and learning/preferences share one source of truth. Use explicit set/unset writes keyed by catalog ID; Profile counts and detail stars refresh from the acknowledged state. Keep missing settings distinct from disabled settings. Saved Home/Work places stay device-local unless an account-sync policy is agreed. |

### Adapter seams for the migration

- Planning: `placesClient` resolves choices and `planningClient.listPreviewRoutes/getPreviewRoute` owns itinerary snapshots. Keep `TripTime.at` as epoch milliseconds inside the app; convert to an offset-aware timestamp at the wire boundary. Pass the endpoint ID or permitted coordinates, not just its label.
- Transit: `getLineDirection(lineId, direction)` supplies stop sequence and optional shape; `getVehicleTrip(lineId, vehicleId)` must match the requested vehicle or return no match. A missing shape is not permission to draw an invented track.
- Ride: the session adapter owns start, read, end and list-history operations. Use its snapshot for both the map and active guidance. Simulator ticks belong in the generated provider, not in screens.
- Profile: `getProfile`, `setFavorite(kind,id,saved)`, and `setLearning(enabled)` return the confirmed profile, including favorite line/station IDs and a nullable walking pace. Persistence in the generated provider does not imply cloud sync.

### Example requests (illustrative, synthetic)

- `POST /plans`: `{"origin":{"placeId":"p1"},"destination":{"placeId":"p2"},"when":{"mode":"arrive","at":"2026-12-23T00:15:00+02:00","serviceDate":"2026-12-22","timeZone":"Asia/Jerusalem"}}`. The response might include `{"planId":"p-demo","itineraries":[{"id":"i-demo","fare":{"currency":"ILS","amountMinor":850,"basis":"sample"}}]}` **in addition to** the ordered legs and times. Keep the service date even when the arrival falls after midnight.
- `GET /stations?bbox=34.80,31.89,34.82,31.91` uses west,south,east,north; geographic positions use WGS84 `[longitude,latitude]`. `GET /stops/s-demo/departures?serviceDate=2026-12-22&directionId=d-demo` returns rows such as `{"tripId":"t-demo","scheduledAt":"2026-12-22T09:10:00+02:00","estimatedAt":null,"basis":"scheduled","observedAt":null}`.
- `POST /ride-sessions` with `{"planId":"p-demo","itineraryId":"i-demo"}` returns a session ID. Subsequent reads and an idempotent end request use that ID. A client-generated request key also makes start safe to retry after a lost acknowledgement.

### Local responsibilities and failure states

GPS permission, foreground location/heading acquisition, marker interpolation, camera following, gestures, haptics, animation and typography stay on device. A planning request can use a permitted fix; showing the current-location indicator does not require publishing a location stream. API responses describe transit facts, never camera positions for UI effects.

Distinguish loading, empty success, not found, unavailable coverage, and retryable failure. A delayed or failed request must not overwrite a newer query or silently select a sample destination. Keep a usable last result with an explicit stale state; when an observation expires, fall back to the schedule rather than fabricating a fresh ETA. Retry writes only with idempotent semantics; show the prior value on a failed, unacknowledged favorite/preference change.

### Switching providers

1. Record representative fixtures and contract tests for each operation, including offline/error, stale vehicles, overnight trips, missing fares and duplicate ride completion.
2. Specify the agreed wire DTOs in [contracts/openapi](../contracts/openapi/). Add a transport adapter that validates and maps DTOs to mobile models; inject it at the API boundary instead of branching on provider inside screens.
3. Run identical adapter and screen-level navigation tests with fixtures and a controlled transport. Compare plan → details → start → history, viewport → station → direction, and favorite → Profile. Switch providers by operation only after parity; keep authentication, account sync and real-feed rollout separate.

### On-device Home station catalog
The Home region repository hydrates a bounded, versioned public catalog from the app cache. A successful provider fetch starts a two-hour clock; reading it or opening another screen never extends it. Fresh hits work offline. A missing, damaged, expired, future-dated, or differently keyed record is replaced only after a valid provider response. A failed refresh does not present an expired record as current.

The current partition is the sample Home area and its linked transit catalog, not all of Israel. It contains public marker locations, station IDs/names/numbers, serving lines, line endpoints/operators and their ordered stops. The generated service has symmetric forward/reverse patterns; the reverse is derived by the transit reader. Change the public region/feed version when switching provider, coverage, or static contract. No rider locations, map browsing trail, favorites, live arrivals, predicted departures, vehicle positions or clock-dependent boards are stored in this cache.
