# Decisions

| Status | Decision | Source |
| --- | --- | --- |
| Implemented | Keep the app light regardless of device appearance, including Home's floating navigation bar, map and station filters. Retain the green New Ride pill. | [Design](DESIGN.md) |
| Implemented | Use immediate Pressable feedback and MapLibre default frame pacing. Retain focus indicators, reduced-motion support and covered-map interaction guards. | [Design](DESIGN.md#motion-and-press-feedback) · [Native checks](NATIVE-RELEASE-CHECKS.md) |
| Implemented | Use interactive MapLibre previews and native paging. Follow every precise position and valid heading without app throttling or interpolation. Keep idle GPS, approximate permission limits, clustering and foreground safeguards. | [Mobile frontend](FRONTEND.md) · [Native checks](NATIVE-RELEASE-CHECKS.md) |
| Confirmed | Prioritize real-time visibility, realistic routing, meaningful alternatives, and mid-trip recovery. | [Product chat](https://chatgpt.com/c/6b204a82-21a8-83ed-b6f7-424e09ec32a2) |
| Confirmed | Learn walking speed with permission and use intelligent defaults. Omit manual walking-speed and risk settings. | [Product chat](https://chatgpt.com/c/6b204a82-21a8-83ed-b6f7-424e09ec32a2) |
| Approved in design | Orbital onboarding and optional learning off by default. The design chat reports 18 families including provisional ride completion. | [Design chat](https://chatgpt.com/c/6b218c97-9420-83ed-aa85-a8fd4afa2580) |
| Proposed | Guest access, passwordless email, and account sync. | [Design chat](https://chatgpt.com/c/6b218c97-9420-83ed-aa85-a8fd4afa2580) |
| Open | OTP vs Go RAPTOR, hosting, storage sizing, pilot geography, feed rights, freshness and launch targets. | [Architecture](ARCHITECTURE.md) · [Transit data](TRANSIT_DATA.md) |
| Open | Integrations, legal publication, retention periods, data transfers, and release order beyond the core trip. | [Partnerships](PARTNERSHIPS.md) · [Legal](LEGAL.md) |

For each new decision, record the date, owner, context, outcome, trade-offs, and source. Link superseded decisions to their replacements.

### 2026-12-23 — Rider-facing terminology

The project owner requested removing sample/test labels from the app. Rider-facing wording omits those terms, while existing simulation and freshness disclosures remain where applicable. This changes presentation only; the underlying data is unchanged.

### 2026-12-23 — Native-only mobile app

The project owner requested removal of browser support. The app now targets Android and iOS. Native map and accessibility behavior remain in scope.

## 2026-12-19 — Active journey navigation

The founder approved consolidating journey browsing on Home in the design discussion. Zen keeps one map exit. The Home banner expands to retain direct access to every step without a separate screen. [Active ride specification](DESIGN.md#active-ride)

## 2026-12-23 — App language and fixed controls

The project owner chose Hebrew by default with English available in Profile preferences. A local preference drives Expo Router and view direction independently of phone language. Home controls and journey paging keep stable physical positions for muscle memory. See [Mobile frontend](FRONTEND.md#interface-language).

### 2026-12-25 — Backend API exposure

The project owner confirmed that Go is the single API entry point for the mobile app. Python prediction stays private to the backend network. Caddy is the production ingress, and local Android devices reach the development API through USB port forwarding. [Backend plan](BACKEND_PLAN.md#initial-threat-model-owasp-asvs--api-security-top-10)

### 2026-12-25 — Home station marker budget

The project owner reported stuttering during station merges and too many markers at wide zooms. Home requests trains from zoom 11, light rail from zoom 12.5, and buses from zoom 14.5. At wider zooms, train icons are slightly larger than light rail icons. Cluster badges stay at their geographic centers. Below zoom 11 it groups only cached stops in the visible map, with counts based on those stops. Cluster updates have no animation. [Mobile behavior](FRONTEND.md) · [API contract](../contracts/openapi/loba-v1.yaml)

The location button uses zoom 15 for a precise fix. Home retains individual stops in memory as the rider pans and zooms. The overview displays clusters while keeping those stops ready for the next zoom-in. [Mobile behavior](FRONTEND.md)

### Home station visibility at city zoom

Home requests train stations at overview zooms and merges trains below zoom 8. Light rail and bus signs appear together from zoom 12.5. Light rail merges until zoom 13.5. Bus signs appear individually. [Mobile behavior](FRONTEND.md)

### Home light rail visibility

Light rail signs remain individual. They load from zoom 11.5 and fade out down to zoom 11, so they remain visible at wider zooms than bus signs. [Mobile behavior](FRONTEND.md)

### Home station zoom fades

Home shows individual stations with zoom-based fades. Trains stay visible at the widest zoom, followed by light rail and buses. Train signs are largest, followed by light rail and buses. [Mobile behavior](FRONTEND.md)

### Backend transit search

Search uses active GTFS data with a bounded, debounced request and a session-only result cache. GTFS line results open a metadata summary until the backend provides verified route stop sequences. [Mobile behavior](FRONTEND.md) · [API contract](../contracts/openapi/loba-v1.yaml)

### Transit availability without substitutes

The app shows an unavailable or retry state when backend data or the basemap cannot load. Test fixtures do not replace backend responses. Route simulation requires explicit server configuration. Ride guidance requires a backend contract with verified boarding and alighting data.
