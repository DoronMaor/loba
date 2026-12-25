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

A future import should map Ministry GTFS route types 3 (bus), 2 (Israel Railways) and 0 (light rail). Display source line names separately from departure-specific train numbers; do not infer the train's corridor from a numeric range. See the [Ministry's GTFS field definitions](https://www.gov.il/BlobFolder/generalpage/gtfs_general_transit_feed_specifications/he/GTFS_Developer_Information_2024.11.21b.pdf).

GTFS ingestion stores optional shapes.txt points by dataset and shape ID. Line Details uses only the shape linked to the same trip as its ordered stops. For an existing active archive, apply migrations and run `loba-ingest --backfill-shapes` once to import its geometry without replacing the schedule.
