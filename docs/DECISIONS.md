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
| Planned | Organize parallel work and human approvals in Paperclip. Verify runtime access and costs during bootstrap. | [AI team chat](https://chatgpt.com/c/6b22ee86-9498-83eb-8310-0ed9539c44a0) |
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

### 2026-12-25 — Paperclip company governance

The founder approved using the existing localhost Paperclip instance and an exactly five-agent startup team: CEO, CTO, Software Engineer, Product Lead, and QA & Security Engineer. The portable company definition enables only event-driven execution except for one hourly CEO actionable-work check and a daily executive report. The company uses subscription-only AI billing policy, one run per agent, board approval for new hires, coalesced routines, and no API keys in Git. Paperclip in the verified build does not enforce a company-global two-run cap and cannot limit ChatGPT subscription quota; these remain operational safeguards rather than technical guarantees. The founder also approved a narrow seccomp profile so agent sandboxes can start. [Paperclip company](PAPERCLIP_COMPANY.md)
