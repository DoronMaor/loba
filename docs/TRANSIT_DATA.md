# Transit data

| Input | Intended use | Verification before pilot |
| --- | --- | --- |
| Israeli GTFS | Stops, routes, trips, service calendars, and scheduled times | Access, update cadence, format, commercial terms, and geographic coverage |
| Israeli SIRI or other authorized live feeds | Vehicle observations and arrival predictions where available | Feed services, credentials, quotas, access terms, observation age, and ID coverage |
| OpenStreetMap or another licensed network | Walking paths, access points, and route geometry | Attribution, rights, local routing quality, and update workflow |
| Supplemental government datasets | Fill gaps in disruptions, stations, roads, or junctions | Custodian, delivery and update process, rights, and match quality |

Keep a register of each dataset's owner, endpoint, license, permitted uses, retention/caching limits, attribution, and contact. For a government request, specify the dataset, fields, intended use, required cadence and history, and delivery format. Record responses and unresolved coverage gaps.

Preserve source time, fetch time, and ingestion time. Measure end-to-end observation age and identify which routes, operators, and time periods degrade. Map observations to the correct schedule service day and trip, quarantine ambiguous matches, and validate a new schedule before activating it. Include overnight service, timezone transitions, and calendar exceptions in fixtures.

A stale or missing observation should expire from the live view according to a measured source-specific threshold. Scheduled times remain available where valid. Show freshness and provenance in the app. Datastore retention and redistribution depend on the approved rights and [legal review](LEGAL.md).

[Government data request discussion](https://chatgpt.com/c/6b2422b4-bd64-83eb-ba6b-f66696a28c0b)

### Android preview coverage

Search, route choices, line details, stations and ride guidance distinguish buses, Israel Railways trains and light rail. In the sample planner, Direct uses bus 51, Recommended connects bus 51 to light rail R1, and Fastest connects bus 66 to train RE1. RE1 is a demo ID, **not** an official railway line or departure number. Stops, itineraries, geometry, timings and vehicle positions are simulated; these examples do not imply nationwide coverage or scheduled service between the sample stops.

Map Ministry GTFS route types 3 (bus), 2 (Israel Railways) and 0 (light rail). When the rail short name is blank, use the representative trip’s numeric headsign as the display number, preserving leading zeros. Keep the destination separate and resolve navigation only by route ID. Never infer service identity from a number and do not infer the train's corridor from a numeric range. See the [Ministry's GTFS field definitions](https://www.gov.il/BlobFolder/generalpage/gtfs_general_transit_feed_specifications/he/GTFS_Developer_Information_2024.11.21b.pdf).

GTFS ingestion stores optional shapes.txt points by dataset and shape ID. Line Details uses only the shape linked to the same trip as its ordered stops. For an existing active archive, apply migrations and run `loba-ingest --backfill-shapes` once to import its geometry without replacing the schedule.

### Line stop access

The line stops API returns an optional restriction for each occurrence on its displayed trip, keyed by dataset, trip and stop sequence. In [GTFS stop_times](https://gtfs.org/documentation/schedule/reference/#stop_timestxt), pickup_type 1 means dropoff_only, drop_off_type 1 means pickup_only and both equal to 1 mean no_service. Conditional service is not a prohibition. For trains and light rail, ordinary pickup-only origins and drop-off-only termini are operational boundaries. The line API omits those section labels and reports prohibited boarding separately through noPickup. Intermediate restrictions and bus rules are preserved. Absence of a restriction is not a guarantee of service. Apply migration 0009 before updating the API and importer. Run `loba-ingest --backfill-labels` for an existing active archive before serving the new API to avoid caching incomplete results. New imports populate the restrictions automatically.

### GTFS-RT worker

The Go worker polls a configured full-snapshot GTFS-RT protobuf resource independently of the static importer. Leave `LOBA_GTFS_RT_URL` unset to disable polling. For local use, point it at a synthetic feed reachable from the worker and leave `LOBA_REALTIME_MODE=simulated`. The Compose worker shares Postgres and Redis with the API. Polling defaults to 20 seconds and vehicle freshness defaults to 180 seconds. Override these with `LOBA_GTFS_RT_POLL_SECONDS` and `LOBA_GTFS_RT_MAX_AGE_SECONDS`.

The worker loads an immutable trip, route, agency and stop index from the active schedule, checks for version changes independently, and pins one index per poll. Accepted HTTP validators are reused. A `304` records a successful check without decoding the feed or refreshing observation timestamps. Active alerts are resolved again when the catalog version changes. The worker writes an expiring current snapshot to Redis. The API serves matching snapshots through `/api/v1/vehicles` and `/api/v1/alerts`. Station boards continue serving scheduled results. Current trip updates are normalized in the snapshot for subsequent ETA integration.

Run `go test ./internal/realtime -run 'TestConditionalPolling304|TestWorkerReprojectsOn304WithoutRenewingVehicle' -v` from `services/backend` to exercise both conditional HTTP and catalog replacement with a synthetic protobuf feed. Ministry access, differential feeds, and provider-specific matching require validation before pilot use. [Backend implementation plan](BACKEND_PLAN.md#static-and-real-time-ingestion-implementation-plan)

### Ministry strategic railway layer

The normal ingest job queries the Ministry catalog ([package_show](https://data.gov.il/api/3/action/package_show?id=rail_strategic)) for [RAIL_STRATEGIC](https://data.gov.il/he/datasets/ministry_of_transport/rail_strategic) at startup and every scheduled run (04:00 Israel time by default, configurable with `LOBA_GTFS_REFRESH_TIME` in `HH:MM` format), even for unchanged or unavailable GTFS. It discovers the current shapefile (`SHP`) and active datastore segment (`CSV`) resource IDs and downloads each only on first successful fetch, resource ID change, or a changed `last_modified` timestamp. Apply migration 0010 before deploying the importer. GTFS ingestion checks the feed's HTTP `Last-Modified` header via `HEAD` before downloading the ZIP and falls back to downloading when the header is missing or unsupported. The [source metadata](https://data.gov.il/dataset/rail_strategic/resource/b624a2f5-1890-48bc-afb4-6cf8c4acf889/download/rail_strategic.pdf) specifies CC BY, Israel TM Grid and the 2016 strategic plan through 2040.

The segments DataStore response and SHP ZIP are independently retained as raw snapshots in rail_strategic_sources. `checked_at` is the last check time, `changed_at` tracks byte changes, and `source_last_modified` stores the catalog resource's published `last_modified` timestamp. A failed request, incomplete segment response or invalid archive leaves the previous snapshot and `source_last_modified` intact and logs a warning. A missing `shp_zip` row means no geometry has been acquired (for example when the download host returns HTTP 403). The segment catalog alone contains no coordinates.

This ingestion step does not generate passenger routes. The plan includes future projects. Only consider segments explicitly marked פעיל in the actual geometry file and validate connectivity and station coverage against the current timetable before displaying a reconstructed line. Attribute the Ministry and identify any modifications when publishing derived paths.
