# Loba missions for the first transit pilot

**Next milestone** — A rider without an account can choose a route, board, transfer and arrive in Hebrew or English, even when live updates disappear.

The [API startup code](../services/backend/cmd/api/main.go) connects only a simulator. It can show actual line names, but its times and transfers are simulated. Start with M1. M2 and the access decision in M5 can proceed alongside it. This is a proposed order based on the [product goals](PRODUCT.md) and [backend plan](BACKEND_PLAN.md).

## Build the first trip

- [ ] **M1 · Return a real scheduled journey.** Connect a timetable provider to the [routing service](../services/backend/internal/routing/service.go). Start with one direct trip on a supported service date, then add walking access, transfers and the final walk. Update [OpenAPI](../contracts/openapi/loba-v1.yaml) and the [planner](../apps/mobile/src/services/planning/planning.ts) together.
  - With simulation off, verify a direct trip and a one-transfer trip against a synthetic GTFS timetable. Check stop order, service exceptions, walking time and feasible transfers. Distinguish no service from provider failure. Show walking and transfer differences between alternatives.
- [ ] **M2 · Make departure times trustworthy.** Connect fresh observations to stop boards and planned legs. Show the time basis and freshness wherever riders decide whether to leave or board.
  - Replay fresh, expired and missing observations. Expired estimates visibly revert to schedule. With neither source, show unavailable and retry. Never substitute sample vehicles or count scheduled times as live.
- [ ] **M3 · Enable guidance for verified trips.** After M1, pass verified boarding and alighting stops, direction, times and leg identity into [active journeys](../apps/mobile/src/features/journey/). Show route geometry only when supplied. Keep guidance disabled for simulated or incomplete trips.
  - Walk through departure, boarding, transfer, alighting and arrival. Check the next action at each step, including after a language switch. End the trip and confirm guidance stops.
- [ ] **M4 · Recover from a threatened transfer.** After M1–M3, replay a delay that makes a tight connection infeasible. Replan from the relevant stop and compare remaining arrival times.
  - Show a feasible alternative and explain the change. If reassessment fails, make uncertainty explicit and offer retry. Test a case where the earliest scheduled arrival is less reliable.

## Prepare the pilot

- [ ] **M5 · Verify anonymous access and privacy.** Reconcile anonymous planning with the token verification prerequisite in the [security review](../SECURITY-REVIEW.md). Document the chosen access model in [Decisions](DECISIONS.md) before enabling production planning.
  - On a clean install, decline location and select an origin manually. Complete planning without an account or learning consent. Verify learning stays off and coordinates stay out of URLs, logs and persistent search caches.
- [ ] **M6 · Test on physical Android and iOS devices.** Follow [native release checks](NATIVE-RELEASE-CHECKS.md) and current [mobile behavior](FRONTEND.md). For basemap failure expect retry, despite the older illustrated fallback check.
  - Verify Hebrew RTL, English LTR, mixed line numbers, screen readers, light/dark contrast, map responsiveness, loss of connectivity and relaunch. Record device, build and failures.
- [ ] **M7 · Decide pilot coverage.** Compare search completion, live coverage, ETA error by time horizon and mode, connection outcomes and recovery success. Separate scheduled results from live predictions.
  - Record baselines, proposed thresholds, supported area and modes, and unresolved blockers. Obtain founder approval before production deployment or public announcements.

## Closing a mission

Add the issue or PR link, build, commands run, results and untested paths beside the mission. For rider tests include a synthetic or anonymized itinerary, feed state, expected decision and observed outcome. Keep identifiable trips and secrets out of the record.

| Check | Run from | Command |
| --- | --- | --- |
| Backend | services/backend | `go test ./...` |
| Mobile | apps/mobile | `npm.cmd run typecheck` then `npm.cmd test -- --runInBand --forceExit` |
| Line search with active local GTFS and dev API | Repository root | `./scripts/test-line-search.ps1` |

Defer private pickup and drop-off, payments, referrals, account sync and expanded offline coverage until the transit journey has been validated.
