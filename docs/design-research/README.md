# Loba design fieldbook: from choosing a route to finding the right door

**Start with one journey, not a new skin.** Give a rider two realistic ways to get somewhere, let them pick one, and walk it through boarding, interchange and exit. Compare our current UI with a prototype on the *same* facts. If people board the wrong direction or mistake a schedule for a live prediction, better-looking cards have not improved the product.

## Read the studies

| Lens | What to look for | Where not to follow it |
|---|---|---|
| [Apple: design the next decision](apple.md) | A phone, watch and map carry the same journey but show different amounts of information. The closer the decision, the stronger the verb and place. | Don't import glass, iOS gesture semantics or a watch roadmap into an Android transit app. |
| [Linear: let the rider find the difference](linear.md) | Repeated rows put identity in one place and let genuine differences stand out. Good for route comparisons and a station board. | An outdoors, one-handed rider is not a seated keyboard expert. Dense typography and subtle gray state are poor defaults. |
| [Stripe: design the commitment](stripe.md) | Before the rider taps Start, make its consequence, timing source and recovery clear. A summary can be compact and unambiguous. | No conversion funnel, artificial urgency, payment-looking barcode or implied ticket purchase. |
| [Work & Co: design the handoff](work-and-co.md) | In the NYC map and Virgin America, the object on one surface is recognizable on the next. Design for screen → street sign as carefully as screen → screen. | Don't assume New York subway topology, airline boarding procedures or operator-grade data everywhere. |
| [Clay: an identifiable boarding mark](clay.md) | An information pattern can build a brand. Use Loba's Israeli mode signs as the start of a bilingual service identity. | Don't import bank gradients, a decorative motion reel or a signature animation that slows a transfer. |
| [Israeli transit and rider context](transit-israel.md) | Check the first five studies against the tasks that actually happen at a stop, on a platform and during a transfer. | An attractive screen is not evidence that its live data, fares, accessibility features or service coverage apply here. |

These are independent critiques, not a majority vote. The references are published images, linked at their sources; the reports distinguish observation from inference. Loba's checked-in mockups are not screenshots of today's Android build. The app-level claims are scoped to the cited implementation, and the competitor studies are not physical-device or usability tests.

## A recognizable Loba journey

**Before the choice, align the differences. After the choice, repeat the identity. As the moment to act approaches, change the hierarchy.**

- **Compare:** arrival and duration on the same edges, followed by the service chain, transfer/walk tradeoff, fare and a clear timing source. Show what is different between the best alternatives, not more reasons to select the first one.
- **Board:** one compact strip with **line + displayed destination**, **boarding place/side** and **when to act**. It should match the sign the rider is looking for. Use the complete direction in assistive output. Omit missing platform information; never infer it from a name or a nearby dot.
- **Change:** surface *both* sides of the handoff. Identify the arriving stop, next service/direction, and walking allowance if supported. A route highlight is context; the instruction is the decision.
- **Exit:** the stop name and action become the headline. The green ring, whole-trip ETA and brand recede. A timetable alone cannot support “get off now.”
- **Recover:** if service changes, show what changed, what remains true and the next available action. On GPS loss, preserve the itinerary without fabricating the rider's position. Distinguish example data, scheduled times, live predictions, stale observations and unavailable data.

This is an information contract, not one identical widget pasted everywhere. Home can show a compact line; Line Details keeps the full ordered line and highlight; Active Ride can use an enlarged sign-name pair. Use the existing typed API for journey facts, the existing type and color roles for presentation, and measurements from real devices for performance. Don't persist new addresses or travel histories just to personalize a mockup.

### Conflicts worth keeping

| Tension | Decision for Loba |
|---|---|
| Apple restraint vs. Linear density | Give route *comparison* a compact table rhythm; give urgent ride instructions a spacious, two-line composition. Don't enforce one density across both jobs. |
| Stripe's polished commitment vs. transit uncertainty | Be exact about what Start does, not falsely exact about when a vehicle arrives. For example, show a missing fare as unavailable, not zero. |
| Clay expression vs. Work & Co utility | Make service identification our signature. Put playfulness at a low-stakes moment, never in front of an imminent exit or service disruption. |
| Map continuity vs. reading in glare | Keep a quiet geographic context when useful, but make essential text readable without map detail, motion, color or translucency. No renderer or navigation rewrite is implied. |
| Consistency vs. Israel's multiple services/scripts | Reuse semantic roles. Preserve distinct bus, light-rail and mainline signs; show a departure train number only when supplied. Mirror UI alignment where appropriate, not route geography or R1, 470, ₪ and clocks. |

## Experiments, in order

These are proposed acceptance criteria, not results. Keep the established green action, charcoal selected options, Inter/IBM Plex Sans Hebrew, familiar Back behavior, small shortcuts and the existing transit signs as controls. Keep fixture routes, timings, language and viewport identical between A/B versions. No feature below has been implemented by this research.

| Priority | Prototype | Evidence that would justify shipping |
|---|---|---|
| **1** | **Exit-first ride cue.** Compare current Zen with action + recognizable stop name first, ring supporting. Test planned, stale and approaching states. | After a two-second glance riders can name the intended exit and whether it is time to act. Reject a faster read if it causes premature alighting. |
| **2** | **Departure ledger.** Compare the same route alternatives with fixed positions for time, line chain, key transfer/walking risk and price. | Riders choose a feasible route for an arrival deadline, and explain the tradeoff without opening every detail. A missing fare or tight transfer remains visible and comprehensible. |
| **3** | **Boarding strip, three sizes.** Reuse one service identity from chosen itinerary → Home → station preview. Match it against a physical-sign photo or a clearly labeled test fixture. | Given two opposite directions sharing a public number, riders identify the correct direction and location. Long Hebrew/English names, magnified type and TalkBack cannot lose service identity. |
| **4** | **Interchange card.** Replace a generic transfer step with “Leave [service] here → take [service] toward [destination]”, using confirmed per-leg data. | Rider names both the exit and next boarding point. If platform/entrance is unknown they don't report an invented one. Map and ordered line still agree on the relevant segment. |
| **5** | **Truth at the action.** Present scheduled, live, stale and sample values directly where they change what the rider should do; try one relevant fallback per failure. | In a blind classification exercise nobody mistakes a fixture, cached station record or old prediction for live service. An offline rider still finds the stored itinerary and knows its limits. |
| **6** | **Endpoint, not icon hunt.** Keep compact Home/Work/Private controls but clarify which endpoint each modifies. Use one shared correction flow. | On a narrow Android device a rider can set, apply, undo and swap without changing the unintended endpoint. Hebrew keyboard, large text and hardware Back preserve their draft. |

**First critique session:** build just experiments 1–3 as disposable prototypes. Ask Hebrew- and English-reading riders, including people using large text or TalkBack, to show where they would stand, what they would board and when they would exit. Record wrong choices and hesitation before asking which variant looks nicer. Try again with a missing platform, a delayed first leg, a long mixed-script name and loss of signal. Do not claim a performance or usability multiplier until a baseline and follow-up test support it.
