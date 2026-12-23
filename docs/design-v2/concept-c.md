# C · Relay / מסירה

**One decision leads; the next waits.** [Open the seven-state, English/Hebrew prototype](concept-c.html) or [inspect the English vector board](concept-c.svg). All places, routes, times and fares here are a shared comparison fixture, not a real service offer. Open the HTML locally or from a static web server; a GitHub source viewer does not run it.

## Why choose it

A departure board is strong at comparison; a map is strong at orientation. Neither should dominate a rider who already chose the ride and is looking up at a vehicle. Relay takes the *handoff* as the main information unit: the rider must match one physical sign, leave one service, or verify one exit. The typography names that object first. A narrow context strip carries what follows. The existing signed service identities travel across states, even as the reading hierarchy changes.

This is intentionally not a ticket, a chatty assistant, a payment receipt, or a progress score. The bus number and its displayed destination are different facts. A time in a sample is neither an observed vehicle nor permission to cross a street or leave a train.

| State | First read | What moves below it |
|---|---|---|
| Home | Where to? Saved Work at HaKomemiyut. | One sample nearby service; no fictional precise rider position. The curved thread is decorative, not a map. |
| New Ride | From Dizengoff Center; to the saved Work destination. | Leave at 08:10, visually distinct from a service departure. Endpoints are fixed for this study. |
| Comparison | Three arrivals with a material tradeoff: 09:00 transfer, 09:05 direct, 08:52 train + walk. | Comparable sample prices. The selected walkthrough is **not** endorsed as “best”: six walking minutes consume the entire connection. |
| Boarding | Bus **5**, displayed destination **Savidor Center**, at **Dizengoff Center**. | Scheduled 08:14; the alighting stop is the next handoff, not the final destination. |
| Transfer | Leave 5 at Savidor 08:24; walk six minutes; board R1 toward HaKomemiyut at Arlozorov 08:30. | Explicit zero spare time. If missed, check station board or revisit alternatives without changing the endpoints. No invented next trip, entrance or platform. |
| Active Ride | **HaKomemiyut** is the exit to recognize. | R1, scheduled 08:55, work stop at 09:00. No unverified stops-left count or automatic “get off now.” |
| Exit | After alighting, walk to Work. | Planned exit and arrival times; manual end of **preview**. No claims of detected arrival or available indoor guidance. |

## Visual grammar

A dark forest **focus leaf** carries one recognizable name; a supporting pale surface shows how to verify it. The green thread is the one expressive motif: it appears on Home, not as a timer demanding attention during a transfer. Mode color plus existing mode art and line ID identify service; the warning uses a border **and words**, never hue alone. In this option the seven small header ticks index prototype chapters; they must not be mistaken for actual vehicle progress. Reassess them in rider tests or remove them entirely in production.

Both languages share semantic and layout roles. All seven rider screens switch to Hebrew with logical layout, separately isolated times/line IDs and a screen-specific accessible name; the English navigation shell is labeled as such. Example: **עלייה לכיוון הקוממיות** + **R1** + **08:30 לפי לו״ז**. Text scales/reflows in HTML, which prefers locally available Inter and IBM Plex Sans Hebrew and otherwise falls back to system fonts. A native implementation should use the app's licensed bundled faces through its canonical theme. Photos, third-party map tiles, analytics and remote font calls are absent. Existing Loba mode artwork is embedded so the click-through works as a single offline file.

## What we borrowed, and refused

- Apple: change emphasis with the stage of the trip. No glass layered on top of signs or iOS-only gestures.
- Linear: align comparable arrivals and prices, but never make a small gray legend the sole warning.
- Stripe: make the consequences of a choice and the origin of a time legible. Never imply payment or a reservation.
- Work & Co: the same service identity should be recognizable on-screen and on the vehicle front.
- Clay: give the product one distinctive motif with an actual job. No ambient animation during a critical handoff.
- Transit/Israel: distinguish direction from stop, isolate mixed-script route tokens, and require affirmative physical cues before alighting.

The native source already has distinct service badges, a status-aware journey model and typed fare amounts; reuse those. The current route comparison reads many equal-weight facts and the ride page spends its strongest attention on a ring. This concept tests a different hierarchy rather than inventing a new transit backend. See [research fieldbook](../design-research/README.md), [route comparison](../../apps/mobile/src/features/planning/components/route-option.tsx) and [journey screen](../../apps/mobile/src/features/journey/screens/journey-screen.tsx).

## Where Relay might fail

- **Spatial blindness:** a strong narrative can hide “where do I stand?” Preserve an opt-in view of the existing map and complete line, especially for an unfamiliar interchange. The static prototype does not implement map gestures.
- **Loss of flexibility:** a sequential tour is not proof of a usable route browser. The production experience must preserve Back, endpoint overrides, the agreed small Home/Work/Private controls, off-route recovery and re-selection; fixed endpoints and single demonstrable route are deliberate study constraints.
- **Overconfident rhythm:** a beautiful sequence of clocks can read as a guarantee. Keep zero-margin text by the selection and by the handoff. Do not fabricate an alternative, arrival or complete national service without backend data.
- **One hero too many:** a focus leaf is unnecessary where there is no urgent action. The Home route curve is not evidence of relative distance or line geography.

## Reject or advance

Compare against the existing Android flow using identical sample facts. These are **proposed tests**, not observed usability results.

1. After a two-second boarding glance, can riders repeat **5, Savidor Center, Dizengoff Center** without confusing intended exit and displayed destination?
2. Can an English or Hebrew reader who wants less risk choose the direct route, explain the extra five minutes and unchanged fare, and identify why the transfer is fragile?
3. On the transfer screen, can riders correctly say **leave bus at Savidor, walk to Arlozorov, look for R1 toward HaKomemiyut** without being told to hurry?
4. With no live location, do riders correctly wait for the actual stop sign/announcement instead of treating 08:55 as an instruction to get off?
5. Test 360-unit width, enlarged system text and TalkBack on Android: no hidden time or clipped mixed-script destination, full service identity in logical order, touch targets at least 48 units. All transitions must remain usable with reduced motion.

**Verification:** rendered the English seven-screen SVG at 1200 pixels wide with Inkscape and visually reviewed the board. Adjusted two headings after first inspection. Exercised all 14 EN/HE rider states, their CTA progression and transfer→comparison recovery with a DOM harness. Did not physically test Android, TalkBack, browser pixel parity, outdoor readability, database behavior, or rider comprehension. No production app changes.
