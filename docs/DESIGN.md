# Design specification

The design chat records 18 screen families, including provisional approval for ride completion. See the original discussion for the latest state variants and reference visuals.

| Screen family | Interaction to preserve |
| --- | --- |
| Home / live map | Calm live map and circular New Ride control. Place the selected stop preview above the Home actions with View stop in the header. Show approaching buses with route segments from their positions to the stop. Selecting a bus shows its destination, scheduled and expected departure from the stop, and delay status in the preview area. Label simulated tracking on the sample map. Tapping the map outside the card dismisses it and clears the bus overlay. |
| New Ride | A short entry flow with a shared From and To picker and a floating back button. Back returns from map selection to the picker and from the picker to the form, keeping selections. A labeled Search chip expands into a focused text field above the suggestions. Default the origin to Current location and offer it as a shortcut chip in the From picker. Show Find routes in its disabled style until the rider selects a destination. |
| Private ride integration | Model a pickup or drop-off as a journey leg |
| Route results | Compare realistic alternatives and show the trade-offs |
| Route details | Show the legs, timing, and transfer guidance |
| Active ride / Zen | Show the current action with minimal distraction. View journey opens a map fitted to the whole route with a complete itinerary and swipeable step details. Browsing leaves ride progress intact. Minimize returns to the active map on Home. |
| Active ride / live map | On Home, show the active route, relevant vehicle markers, and a compact current action. Active ride returns to Zen and Search stays available. Tapping End ride turns the button red and asks “Are you sure?” A second tap ends the ride. Label sample vehicles and hide them when the feed falls back to scheduled data. |
| Lines search | Find a service by line and distinguish directions |
| Line details | Stops, Departures, and Vehicles synchronized with the expandable map |
| Station details | Arrivals, Where to?, and Timetable with date and line filters |
| My Rides | Browse ride history |
| Profile | Keep preferences focused on meaningful controls |
| Splash | Morphing loba mark |
| Disruption and rerouting | Explain what changed and surface the next action |
| Ride completion | Save the completed ride and clear active guidance on arrival. Show an arrival recap and let the rider dismiss it with Done. |
| Journey radar / vehicle details | Expandable map, live position in stop timeline, catchability, and boarding navigation |
| Destination search | Discovery, spatial search, expanded results, and manual map selection |
| Onboarding | Animated Zen introduction and progressive orbital button that transitions into Home |

Zen action states are Chill walk, Walk faster, Run, Wait here, Enjoy the ride, and Get off next. Pair action color with text and provide a reduced-motion alternative. For safety and accessibility, the implementation review should validate exertion cues and provide another route when feasible.

Terms acceptance, privacy acknowledgment, and personalized learning are distinct. Learning starts off. Account access and authentication methods remain open. Figma sync and animation implementation were pending in the design chat.

Each implementation needs loading, empty, offline, stale-data, and permission-denied states as applicable. Test Hebrew RTL with Latin line names and numerals, and confirm focus order, screen reader labels, readable contrast, and touch targets.

[Designing loba Home Screen](https://chatgpt.com/c/6b218c97-9420-83ed-aa85-a8fd4afa2580)

## Interaction and state contract

| Surface | Required rider context | Recovery |
| --- | --- | --- |
| Home | Current map area, nearby lines or arrivals, and a clear New Ride action | Offer manual origin search when location is unavailable. Show timing provenance beside departures. |
| Destination search | Search text, selected place, and enough address or station context to disambiguate similar results | Keep the query through an empty result or connectivity error. Support manual map selection. |
| Route results | Arrival estimate, walking and transfer requirements, and the specific difference between alternatives | Preserve origin and destination when refreshing. Identify changed estimates. |
| Active ride | Current action, its location, and the next time-sensitive leg | Give updates and reroute decisions a clear place in the active flow. Preserve access to the current itinerary if refresh fails. |
| Journey radar | Vehicle, stop, rider position when available, and boarding direction | Show observation age and switch to schedule context when vehicle position expires. |
| Disruption | Affected leg, new guidance, and resulting change in arrival or transfer | Show the remaining itinerary and the next feasible action when an alternative is unavailable. |

In every state, use the same terminology for scheduled and estimated times. Give each live marker a distinct accessible label. Keep the rider’s selected direction when switching line tabs. In RTL, mirror logical navigation and layouts while preserving the real orientation of maps and the chronological sequence within a journey.

## Design handoff

For each family, link the approved variant and record the navigation entry, interaction states, data inputs, and open decisions. Specify motion timing when it affects an action. Review the splash and onboarding morphs with reduced motion, the search flows with Hebrew keyboards, and active guidance with large text and intermittent connectivity. Treat the design chat as the reference until the Figma handoff is reconciled.

## Motion and press feedback

See [Mobile frontend standards](FRONTEND.md) for implementation and accessibility checks.

Interactive controls share the mobile `FeedbackPressable` component. A press eases into a compact state over 95 ms, holds while the control is down, and eases back over 160 ms on release or cancellation. The control’s shorter measured edge sets its scale. Icons at 32 points or smaller compress to 92%, regular controls up to 56 points to 96%, and larger controls to 98%. The layout and touch target keep their original dimensions. New Ride adds a green highlight while pressed.

Use motion to show where an action starts, where it lands, or what changed. Keep the location dot still and fade its halo out and back in while Home is active. Show a directional wedge when the device reports a usable compass heading. Keep Home’s New Ride ring still when idle. With reduced motion enabled, buttons use immediate visual feedback, Home’s location halo stays still, and Splash opens directly to Home.

New Ride opens over roughly two-thirds of Home, with adaptive sizing and scrolling on short screens. The map stays visible above the panel. The same panel expands over 300 ms for search or map selection. Choosing a destination or starting point returns the panel to its resting height over 245 ms, with the selection filled in. It slides up in 320 ms and slides down in 210 ms when dismissed. Home retains its map position. Start and destination pickers stay inside the panel, and route results open after the rider confirms the search. Reduced motion opens and closes the panel immediately.

Private ride options appear as compact chips in the New Ride form. Turning on the pickup option mounts the timing slider in a compact panel and fades it into view. Turning it off removes the slider. Reduced Motion skips the transition.
