# Architecture

Proposed baseline for the feasibility build. Record commitments in [Decisions](DECISIONS.md).

| Boundary | Responsibility | Candidate |
| --- | --- | --- |
| Mobile | Search, live map, route results, journey guidance, consent | React Native and TypeScript |
| App backend | Public contract, route orchestration, feed freshness, journey state | Modular Go service |
| Ingestion | Validate schedules and observations, normalize identities, preserve timestamps | Go workers |
| Routing | Generate route candidates behind an internal interface | OpenTripPlanner or Go RAPTOR prototype |
| Prediction | Estimate arrivals and transfer feasibility with confidence | Python service if the prototype warrants a separate runtime |
| Storage | Versioned schedule and geospatial data, ephemeral cache | PostgreSQL/PostGIS, Redis where justified |

Ingestion builds a validated schedule version before activation. The routing layer uses the active schedule and recent observations to generate and rank options. The app receives an itinerary with explicit prediction provenance and freshness. Preserve observability across ingestion, routing, and in-trip updates.

Use schedule-only routing when observations expire. Keep feed adapters, candidate generation, and ranking independently replaceable. Defer paid provider and hosting commitments until data access, latency, and resource usage are benchmarked.

[Tech stack discussion](https://chatgpt.com/c/6b22f138-19b0-83eb-b8f4-475024e26483)

## Read and update paths

**Schedule import.** Stage the source archive, validate its contents and service calendar, and build a routing-compatible revision. Publish the revision only after validation succeeds. A failed or repeated import leaves the active revision usable.

**Live updates.** Store the observation timestamp separately from receipt time and retain the source identifier. Match observations against the active schedule and service date. Unmatched observations feed diagnostics. Older updates cannot overwrite newer state. Expiry uses observation age.

**Trip plan.** Resolve the origin and destination, generate feasible candidates for the active schedule, apply eligible observations and walking assumptions, then rank and return an itinerary with provenance. Record the schedule revision and observation freshness in diagnostics so a field result can be investigated.

**Active trip.** Refresh the affected legs as conditions change. Keep the last valid itinerary available through transient failures. Recompute after material changes and suppress repeated recommendations for the same situation.

## Failure behavior and service boundaries

| Failure | Expected behavior |
| --- | --- |
| Schedule update is invalid | Keep the last validated revision and record why activation failed. |
| Live provider is stale or unreachable | Expire affected observations and use schedule-based results with explicit provenance. |
| Prediction component times out | Continue with eligible feed predictions or schedule estimates. Route planning stays available. |
| Mobile connection drops | Retain the last valid route and identify elapsed freshness on screen. |
| Location permission is absent | Accept a manually selected origin for route planning. |

Keep provider credentials in the backend or designated infrastructure. Keep raw device locations out of routine request logging. Define retention and authorized access before shipping persistent rider-level storage. Introduce a separately deployed prediction runtime when the benchmark demonstrates a clear operational need. See [API](API.md), [Transit data](TRANSIT_DATA.md), and [Operations](OPERATIONS.md).
