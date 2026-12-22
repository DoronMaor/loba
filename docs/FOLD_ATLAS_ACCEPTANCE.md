# Fold Atlas: implementation and release checks

Approved direction: [Fold Atlas](design-v2/concept-a.md). The [interactive model](design-v2/concept-a.html) and [full journey drawing](design-v2/concept-a.svg) are design references, not screenshots of the implementation or sources of journey data. Signal Index and Relay remain research artifacts.

## What to check on a phone

| Moment | Rider task | Pass criteria |
|---|---|---|
| Home | Start a ride or inspect a nearby station | The map remains interactive above the paper note. No unverified current address, sudden camera recenter, or fake stops over the rider. |
| New Ride | Pick From and To, use saved places, change trip time | Each opens exactly once. Saved-place selections can be undone; navigation and Back preserve the draft. With large text the form remains reachable. |
| Compare and inspect | Choose a service that matches a priority | Arrival, line, changes and price are comparable; selected does not mean recommended. The amount is from the quote or explicitly unavailable, never calculated by the screen. |
| Board | Identify line, signed direction and starting stop | Service identity uses a shape, text and mode color. Missing signed direction is identified, not guessed from the end of the leg. A scheduled time is not called live. |
| Transfer | Locate the arriving and onward stops | Both stops are named when known. Zero, negative and unavailable margin are not a promise. Recovery does not silently change the selected itinerary. |
| Ride and exit | Identify the planned exit; return to the map | Planned alighting is distinct from verified arrival. Inspecting a disruption or pressing Back cannot accept its reroute. Minimize/Back retain the active session. |
| Supporting screens | Open the full line, stop board, search, favorites and privacy | Identifiers, planned segment and query survive the handoffs. Empty states and errors are not sample data disguised as live. |
| Language and reach | Repeat in Hebrew/English at large type with TalkBack | Route identifiers, ₪ and times have a readable mixed-script order. Headings, selections and buttons are discoverable. Tiles and compass do not mirror for RTL. |
| Maps and motion | Pan before/during/after a ride, including returning from Results; enable Reduce motion | The dot and station symbols remain map anchored. No second interactive map, blank map on Back, in-flight camera snap or persistent stutter. Device FPS, GPS lock, touch latency and screen reader navigation require a real handset. |

## Evidence boundaries

The generated API remains a development adapter, not nationwide service. TypeScript/Jest, Expo bundling, and browser rendering support different claims: a web render is not an Android screenshot; a bundle is not a device interaction or frame-time measurement. Missing provider evidence must remain visible in the interface.

### Verification record · 22 December 2026

- Integrated TypeScript passed; all 250 Jest assertions in 61 suites passed. These include route selection and session identity, missed-connection recovery, preventing implicit reroute acceptance, public-stop-only maps, screen-reader labels, 2× fact-row layout, and map work limits.
- Actual Expo web screens were exercised in Chromium at 320 and 390 CSS pixels. The checked route opened from Home, returned to the same quote after Back, started the session, minimized to the map, and resumed at the same step. In Hebrew, Back, the action arrow and the warning rule mirrored while the route identifier and the map geometry did not. English kept its LTR placement.
- The VM could not load external basemap tiles. The unavailable state and stop-reference fallback were exercised rather than substituting a mock map. Native touch, TalkBack, battery and frame pacing still need Android device testing.
