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
