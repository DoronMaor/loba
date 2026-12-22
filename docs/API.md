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

Put data that will come from a service behind an adapter under `apps/mobile/src/api/`. Keep fixture records and calculations there, including place and station identities, route geometry, stop names, boarding and arrival times, transfer legs, and journey scenarios. Screens call those adapters and render their returned values. Route navigation passes the selected identifier and search inputs so later screens can load the same itinerary. Static interface copy, styling, and decorative artwork belong in the frontend.

### Route fare

Each itinerary returned by the planner may carry `fare: { currency: "ILS", amountMinor: 850, basis: "sample" }`.
`amountMinor` is a nonnegative integer in agorot for the itinerary's public transit legs, not a per-leg price.
`basis` is `sample` (synthetic preview), `estimate`, or `quoted`. Only an explicit zero denotes a free fare.
An omitted or null fare is unavailable. The app formats this response without applying tariff tables or inferring a price from the service mode.
