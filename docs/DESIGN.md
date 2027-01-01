# Design specification

**Selected design: [Fold Atlas](design-v2/concept-a.md).** Use the [approved Loba 2.0 direction](LOBA_DESIGN_V2.md) for the map-to-field-note hierarchy. Normal reading order is geographic context, one primary decision, then the next real action. Preserve actual map permission state, ETA provenance, signed direction when supplied, existing route identity and Back behavior. The UI must not copy the prototype’s sample timetable, printed coordinates or schematic streets into production.

Rider-facing copy omits the words “sample” and “test”. Where this document calls for sample labeling, identify simulated times or tracking without those terms instead. This wording does not make the underlying data live.

Do not show the Home stations badge or the New Ride, Compare and Itinerary field-note headings. Preserve the Home station-data error and retry action.

## Mandatory mobile color rules

Apply the appearance selected in Profile to app surfaces, maps and navigation. System follows device appearance by default. Light and Dark override the device setting. Keep the branded splash and ride guidance surfaces dark.

These rules apply to every screen, including loading, empty, error, pressed, selected and disabled states.

1. **Use one source of truth.** Define color values only in [palette.json](../apps/mobile/palette.json). App code must use tokens from the [shared theme](../apps/mobile/src/theme/index.ts). Expo configuration reads the same palette directly. Never hard-code colors in components, SVGs, map styles, shadows, gradients, animations or fixtures. Reuse an existing role before adding a token.
2. **Limit each visible screen to three hue families.** Count the entire composition, including the underlying map, markers, sheets, dialogs and banners visible together. Green, blue and red are the only permitted chromatic families. Neutrals do not count. Tints and shades count with their parent family. The only exception is the washed-yellow lower stripe on the bus stop sign. Reserve `busSignStripe` for that artwork. Never use it for status or decoration.
3. **Use one primary accent.** Green highlights primary actions, recommendations, guidance and live status. Use the shared selection treatment for horizontal choices, with a dark fill in Light mode and a light fill in Dark mode. Keep secondary actions neutral. Use blue for buses, dark navy for trains and red for light rail. Use dedicated warning and danger tokens for urgent or destructive states. A destructive confirmation may take primary emphasis in red. Remove competing green emphasis from that action.
4. **Preserve meaning without color.** Pair service colors with a mode icon and line number. Pair status, urgency and selection with text, an icon or a visible shape change. Use bright status tokens on dark panels. Maintain at least 4.5:1 contrast for body text and 3:1 for large text and essential control boundaries or indicators against adjacent colors.

### Station signs

The Home bus badge condenses the [Israeli bus-stop sign (505)](https://commons.wikimedia.org/wiki/File:Israel_road_sign_505.svg) to its pictogram field and lower route-information panel. Use the same two-part structure for train and light rail, informed by the [local rail stop sign (506)](https://commons.wikimedia.org/wiki/File:Israel_road_sign_506.svg). Use a dark navy field with a white train glyph and a red field with a white light-rail glyph. Both use a neutral lower panel; keep the washed-yellow panel exclusively for buses. Use original, distinct glyphs: a front-facing train with rails and a side-profile tram with a roof collector. Keep actual stop names and line numbers outside the artwork instead of adding tiny or invented sign text. On Home, show station signs for GTFS stops in the current viewport. Use the bus sign when the feed lacks a verified mode. Keep display-only rail fixtures separate from catalog and live services.

### Brand and journey map

Use the wordmark dot token `brandGreen` at full opacity for the current-location dot and compact heading pointer. Derive the translucent halo from that token. Frame the dot in white with a soft shadow and keep the halo smaller than the heading pointer’s reach. New Ride and Arrived must use the same complete `RideRing` with the same diameter, stroke, segment count and brand green. Only the center icon and label change.

Keep the basemap subdued. On the journey map, draw walking and transfer paths with neutral dots over a fine continuous stroke so short legs remain visible at overview zoom. Use solid rounded strokes and thin casings for vehicle legs, retaining muted mode colors on unfocused legs and a wider opaque stroke on the focused leg. Use hollow markers for transfers and the same stroke treatment in native and offline rendering.

### Visual balance and verification

Aim for roughly 60% page or map, 30% supporting surfaces such as cards and panels, and 10% emphasis. Treat these proportions as a visual guide. Never add color solely to fill a quota.

- Run `npm test -- --runInBand tests/theme/palette.test.ts` from `apps/mobile`. Extend the [palette tests](../apps/mobile/tests/theme/palette.test.ts) for new foreground and background combinations.
- Review each changed screen with its overlays and status states visible. Verify the hue limit, primary emphasis, contrast and non-color cues. Automated token checks alone cannot verify the rendered composition.

## UI copy

**Don’t over-explain intuitive controls.** If a familiar interaction needs instructions, improve the control first.

- Let the design show how to use it. In Trip time, the two number wheels and highlighted row already show how to choose a time. Omit “Local time · 24-hour clock.”
- Remove redundant captions and badges along with their spacing. Keep accessible names for controls, even when a visible explanation is unnecessary.
- Keep information that changes a rider’s decision, such as an unusual time zone, a stale prediction or simulated tracking. State it once where it matters.

## Screen families

The design chat records 18 screen families, including provisional approval for ride completion. See the original discussion for the latest state variants and reference visuals.

| Screen family | Interaction to preserve |
| --- | --- |
| Home / live map | Full-bleed map with the original Loba badge, a floating glass-style navigation bar, and a solid green New Ride action. Home shows all loaded station types without a filter control. Use system typography for the map controls, follow device appearance, and allow at least 44 points for touch targets. Place the selected stop preview above the Home actions with View stop in the header. Show approaching buses with route segments from their positions to the stop. Selecting a bus shows its destination, scheduled and expected departure from the stop, and delay status in the preview area. Label simulated tracking on the sample map. Tapping the map outside the card dismisses it and clears the bus overlay. |
| New Ride | A short entry flow with a shared From and To picker and a floating back button. Back returns from map selection to the picker and from the picker to the form, keeping selections. A labeled Search chip expands into a focused text field above the suggestions. Default the origin to Current location and offer it as a shortcut chip in the From picker. New Ride uses light, round Home and Work icons that match the Private ride chip’s compact 28-point visible height at default text size, with spoken names and separate 44-point targets. An unset Home or Work has a dashed outline in New Ride and a dashed labeled placeholder in both endpoint pickers. Choose a result or confirm a map location in Set Home or Set Work to save it locally and apply it to that endpoint. Back returns without saving and preserves the current trip. Never treat sample destinations as saved places. Use the Start ride navigation mark on Find routes, brand green when enabled and muted until the rider selects a destination. |
| Private ride integration | Model a pickup or drop-off as a journey leg |
| Route results | Compare realistic alternatives and show the trade-offs |
| Route details | Show the legs, timing, and transfer guidance |
| Active ride / Zen | Show the current action with minimal distraction. Minimize to map opens the whole journey on Home. Active ride returns to Zen or an unresolved update. |
| Active ride / live map | On Home, show the active route, relevant vehicle markers, and a compact current action. Active ride returns to Zen and Search stays available. Search retains the active ride bar while a ride is in progress. The compact top summary shows planned arrival, time left, and the timing source. Stack the timing values at larger text sizes. The itinerary glides up and fades in, then slides down and fades out, with motion skipped when Reduce Motion is enabled. Place the current instruction above the bottom bar. The center action opens the itinerary upward on the live map. From Search, it returns to the map with the itinerary closed. Keep simulation controls behind a separate simulation-only map button. End ride and Clear all in Transit Search use the same centered [confirmation dialog](../apps/mobile/src/components/ui/confirmation-dialog.tsx). Explain the consequence above the red action and use the shared Close icon in the top corner with a 44-point touch target. Back, accessibility escape and tapping outside cancel. Label sample vehicles and hide them when the feed falls back to scheduled data. |
| Transit search | Use the [shared segmented control](../apps/mobile/src/components/ui/segmented-control.tsx) for Search, Profile, trip timing, place categories, route options. Allow categories to wrap. Use 48-point segments in Search and 44-point segments in Profile. Slide the highlight between options and switch immediately with Reduce Motion. Use Profile’s title and wordmark, then the search field, Lines / Stations selector and applicable station filters. Group recent searches or results in an inset list with service badges, station signs and directional chevrons. Keep line directions, operators, known distances and stop numbers legible. |
| Line details | A draggable stop sheet over the line map, with inline departures |
| Station details | Upcoming vehicles with time remaining, scheduled time and a direct link to Line Details |
| My Rides | Browse ride history |
| Profile | Pair the localized title with the Loba wordmark. Lead with My rides, then saved places and favorites. Group appearance, language and privacy together, with font licenses last. Use inset groups, leading icons and chevrons only for navigation. Keep unavailable preview features off this screen. |
| Splash | Morphing loba mark |
| Disruption and rerouting | Explain what changed and surface the next action |
| Ride completion | Save the completed ride and clear active guidance on arrival. Return to Home and briefly show a checkmark in the main circle. |
| Journey radar / vehicle details | Expandable map, live position in stop timeline, catchability, and boarding navigation |
| Destination search | Discovery, spatial search, expanded results, and manual map selection |
| Onboarding | Animated Zen introduction and progressive orbital button that transitions into Home |

Each bus or rail ride occupies one itinerary row and one progress segment from boarding to the exit stop. Waiting to board remains a separate step. On the last stop approach, change “Enjoy the ride” to “Get off next” in Zen and on the map. Keep the step index, destination and highlighted route unchanged. Show the next walking or transfer leg under Up next. The sample simulator advances the cue within the ride. A single-stop ride starts with the exit cue.

Zen action states are Chill walk, Walk faster, Run, Wait here, Enjoy the ride, and Get off next. Pair action color with text and provide a reduced-motion alternative. For safety and accessibility, the implementation review should validate exertion cues and provide another route when feasible.

Terms acceptance, privacy acknowledgment, and personalized learning are distinct. Learning starts off. Account access and authentication methods remain open. Figma sync and animation implementation were pending in the design chat.

Each implementation needs loading, empty, offline, stale-data, and permission-denied states as applicable. Test Hebrew RTL with Latin line names and numerals, and confirm focus order, screen reader labels, readable contrast, and touch targets.

[Designing loba Home Screen](https://chatgpt.com/c/6b218c97-9420-83ed-aa85-a8fd4afa2580)

## Interaction and state contract

In the station tap preview, wrap the full station name without a line limit. Place View stop with the station details below the title.

Use the [shared X button](../apps/mobile/src/components/ui/close-button.tsx) for dismissing, clearing and removing. Use the normal 16-point icon in a 36-point circle by default. Only the station tap preview and individual recent search rows use the small-subtle variant with a muted 14-point icon in a 26-point circle. Both keep a 44-point touch target. Adjust the surrounding layout to fit and let adjacent text wrap. Give each action a localized accessibility label.

| Surface | Required rider context | Recovery |
| --- | --- | --- |
| Home | Current map area, nearby lines or arrivals, and a clear New Ride action | Offer manual origin search when location is unavailable. Show timing provenance beside departures. |
| Destination search | Search text, selected place, and enough address or station context to disambiguate similar results | Keep the query through an empty result or connectivity error. Support manual map selection. |
| Route results | Arrival estimate, walking and transfer requirements, and the specific difference between alternatives | Preserve origin and destination when refreshing. Identify changed estimates. |
| Active ride | Current action, its location, and the next time-sensitive leg | Give updates and reroute decisions a clear place in the active flow. Preserve access to the current itinerary if refresh fails. |
| Journey radar | Vehicle, stop, rider position when available, and boarding direction | Show observation age and switch to schedule context when vehicle position expires. |
| Disruption | Affected leg, new guidance, and resulting change in arrival or transfer | Show the remaining itinerary and the next feasible action when an alternative is unavailable. |

In every state, use the same terminology for scheduled and estimated times. Give each live marker a distinct accessible label. Keep the rider’s selected direction when switching line tabs. In RTL, mirror logical navigation and layouts while preserving the real orientation of maps and the chronological sequence within a journey.

## Route selection and itinerary

Use the [route comparison](design/mockups/route_start.png) and [itinerary](design/mockups/route_details.png) references for hierarchy. Both screens use the [mobile theme](../apps/mobile/src/theme/index.ts) for page backgrounds, cards and subtle borders and share a circular back button. Blue identifies a bus, navy identifies a train, and red identifies light rail. Pair each color with the service icon and line number. Reserve green for recommendations and transfer guidance.

### Compare routes

- Keep the starting point and destination editable. Swapping them retains the time preference. Label sample data near the time control.
- Offer Leave now, Depart at, and Arrive by. Trip time uses independent vertical wheels for hours (00–23) and minutes (00–59). Both wheels loop in either direction without changing the other wheel or the selected date. Snap values to the highlighted center row and keep hours on the left in both layouts. Apply commits the selection. Accept local times to the minute through the same local minute seven days ahead. Dismissal keeps the previous selection. When no route can meet the deadline, keep the locations visible and let the rider choose a later arrival.
- Keep duration, departure and arrival, legs, and transfers in the same order on every card. Compare duration with the recommended route only when it is available. Explain a tight connection using the time needed to reach the stop and the scheduled boarding time. Show route timing warnings as inline rows with a leading warning icon and wrapping text on the route surface.
- Tapping anywhere on a card gives brief press feedback and opens that route. Back immediately restores the comparison and its scroll position with the standard card styling.
- Swap rotates the control and fades the endpoint names over 150 ms while the markers stay anchored. Show progress for a new endpoint or time search, then fade the new cards in together over 150 ms. Minute-by-minute refresh keeps the cards in place. Opening a selected itinerary is a native hierarchy push. Do not animate the whole itinerary a second time. Reduced motion applies each state change immediately.

### Follow a selected route

Use the [shared itinerary](../apps/mobile/src/features/planning/components/route-itinerary.tsx) for selection and direct navigation. Use the same fitted route, map style and endpoint markers as the active Home map, without live vehicles. Tap the map icon opposite Back to open a full-screen preview with the active journey banner, step swipes, arrows, expandable itinerary and whole-route control. Close or system Back returns to the selected route without starting a ride. Lead with the destination, date, duration and arrival time. Omit the simulated times caption from the details header. Mount the map only in the preview. Omit the map action if geometry is unavailable. Keep the shared [Start ride button](../apps/mobile/src/features/planning/components/start-ride-button.tsx) in the fixed safe-area footer on route results and route details. Use a full-width charcoal pill at least 56 pixels high with a brand-green navigation arrow and white semibold text. One tap, keyboard activation or screen-reader activation starts the selected ride directly. Give light haptic feedback and shared press feedback respecting reduced motion. Disable repeat activation while starting. Show a stable-width busy button while starting and announce a retry message on failure. Ending a ride requires explicit confirmation.

1. Begin the timeline at the origin with the time the rider leaves. Keep pickup, walking, and drop-off steps in travel order.
2. Pair each boarding and exit instruction with its stop and clock time. Between them, show the service badge, ride duration, and stop count. The entire service row opens line details.
3. Place transfer time and walking guidance between the exit and the next boarding. Omit transfer guidance for direct services.
4. End at the destination. Identify the arrival day when the trip crosses midnight. Keep a connection warning above the timeline and the missed-bus estimate below it.

Check the [itinerary tests](../apps/mobile/tests/planning/route-itinerary.test.tsx) and [time boundaries](../apps/mobile/tests/lib/time/trip-time.test.ts). On device, verify long Hebrew stop names with Latin line IDs, large text, chronological screen-reader order, and access to the final step above the fixed action.

### Station Details

Use the same [map and sheet](../apps/mobile/src/features/transit/screens/transit-map-screen.tsx) and [drag behavior](../apps/mobile/src/features/transit/hooks/use-transit-sheet.ts) as Line Details. Pin the mode, station name, known boarding number and available direction control in the header. Center the selected station in the exposed map area. The fit control recenters the station. Preserve expanded results across sheet positions. Show one chronological board without timetable tabs or date filters. Lead with the service badge, destination and minutes remaining. Pair the scheduled clock time with its source in each row. Open the corresponding line and direction on tap. Scroll to the departure’s boarding stop below the sticky heading, expand it once and center its marker. Station entry takes priority over proximity. If a stop is missing or ambiguous, show a notice and leave the line unselected.

### Line Details

Search opens full-screen. Selecting a line or station opens the detail map and sheet without a sideways transition. Line and station selections within details reuse the same map and sheet height. Back restores the previous detail's scroll position, selection, and sheet position. Leaving details returns to the existing Search screen when entered from Search. Direct links and itinerary entry open the requested detail.

Line Details and Station Details show ghost placeholders while opening. Keep the map placeholder visible until MapLibre reports readiness or shows its fallback. Show ghost departure rows while a station board or expanded line stop loads, and keep existing rows visible during background refresh.

Use the journey map renderer and route fitting for the line and selected segment. Tapping a stop highlights its marker and expands up to four upcoming times for that line and direction. Tap again to collapse. Keep times in chronological order. Pair green Live and gray Scheduled styling with text and identify sample predictions. For catalog stops, the expanded row links to Station Details through the trailing #number and shared directional disclosure chevron. Use the mode sign if no public number is available. Keep a 44-point touch target and a localized spoken label. [Stop and map checks](../apps/mobile/tests/transit/line-stops.test.tsx)

Start Line Details with an edge-to-edge map and overlay Back and Favorite in its safe area. Start in a balanced view with about 40% map. Drag the rounded sheet header between map, balanced and stops positions. Keep the native map full size beneath the sheet. During a drag, translate the sheet and lower controls on the UI thread. Update camera insets and route fitting only when the snap target changes. Keep the line badge, operator, destination and direction control pinned while stops scroll. Tap the handle to expand the list or restore the balanced view. Drag down or long press the handle for map focus. Neither screen has a separate map expansion button. Keep the stop selection and scroll position across focus changes. Hide lower map controls in the compact strip. Place Fit route and any available location control at the lower trailing edge with localized accessibility labels.

Show the city when it changes, keep stop numbers in the expanded row and accessible name, and mark approaching simulated buses on the timeline. Show Toward and the destination without repeating the mode label. For a line opened without a station or itinerary endpoints, mark the geographically nearest stop only with an existing fresh precise fix and scroll there once per direction. Never override manual scrolling or stop selection when a fix arrives late. A matched itinerary retains its boarding anchor. Proximity does not establish boarding eligibility. Never persist the hint. Tapping a map stop expands and scrolls to the corresponding row. Clear the selected stop when switching directions. Show My location only while a recent, precise fix is available under existing foreground permission.

Use a single service row for all transit modes in Journey Details. Show the service badge, destination when available, localized duration and stop count. Use the same line action and ride highlight for all modes. Localize walking, transfers and distances. Rail terminal boarding rules alone do not create restriction headings.

Group consecutive stops with the same restriction under one localized heading that sticks below the pinned line summary. Pair the heading and each timeline stop with an upward triangle for pickup only, a downward triangle for drop-off only or a warning for neither. Restore the circular marker and a neutral Stops heading when the restriction ends. Omit headings altogether on unrestricted lines. Keep the restriction text in the sticky heading when a stop expands, without duplicating it inside the row. Keep the original stop indices for route geometry and offset list jumps below the sticky heading. Include Pickup only, Drop-off only or No pickup or drop-off in the accessibility label. Suppress boarding departures when pickup is prohibited. Keep the inline station link available. [Apple accessibility guidance](https://developer.apple.com/design/human-interface-guidelines/accessibility)

Tapping a vehicle marker opens a dismissible callout anchored to its position. Move the callout with the marker as the camera pans or zooms. Keep it inside the visible map and hide it while the marker is offscreen. Show direction, next stop, delay status and speed. The current line catalog supplies simulated observations without GPS coordinates, so place a simulated marker between the previous and next known stops, or at the next stop if it is the first stop. Label simulated vehicle details and marker accessibility names. The old vehicle link redirects to Line Details and opens the matching card when available.

### Line details from an itinerary

Show the entire ordered line and keep the selected segment visible in context. Use the same boarding and exit indices for the map and stop timeline. Keep stops outside the ride readable in a quieter color. Label the two boundaries “Board here” and “Get off here” with the planned times. Place transfer instructions immediately after the exit. Announce whether each stop is before, on, or after the ride.

The [planned sample patterns](../apps/mobile/src/services/planning/planning.ts) and the standalone line browser use different service areas. Keep them separate even when line numbers match. Verify both exits on line 51 with the [line ride tests](../apps/mobile/tests/planning/line-ride.test.tsx).

### Active ride

- [Zen](design/mockups/ride_zen_mode.png) keeps the current action, relevant stop, and next instruction on a dark surface. The segmented ring follows step progress. Show a line badge only for a transit step. Label the sample ride, keep simulation controls collapsed initially, and default automatic simulation to off for each new ride.
- Home is the only active journey map. Fit the whole route initially. Use a thin casing for vehicle legs and a stronger stroke for the selected segment. Keep walking dots separated. Show walking, transfer, pickup and destination icons in compact circles. Mark the final destination with a Home, Work or finish flag badge throughout the journey. The start and final destination badges use a dark fill in Light mode and a light fill in Dark mode. Pair the vehicle icon with the line number and preserve descriptive marker names for screen readers. Replace the Home header during a ride with a compact dark card showing the instruction, time and segmented step progress. Swipe or use the arrows to focus a step without advancing the ride. The floating recenter control returns to the current step while browsing and otherwise restores the whole route. Keep sample and feed status visible above the bottom controls. Tap Itinerary in the bottom bar to open the [light itinerary](design/mockups/ride_route_mode.png) with blue bus, dark navy train, red light rail and gray walking connectors. Expand the itinerary above the current step card. Limit the visible list height, with scrolling for the rest. Tap outside to collapse the panel. Keep the collapsed panel free of step text and label its control Itinerary for assistive technology. Keep the step arrows in their existing positions. Open the active itinerary centered on the live step within the scroll limits, even when the banner is previewing another step. On the route preview map, center the browsed step. Selecting a row focuses that step and collapses the list. The route map preview retains its inline itinerary panel. Restore the list's scroll position when reopening on the same step. Fade in changed active guidance and highlight its progress segment over 150 ms. Keep ETA-only updates immediate and skip transitions with reduced motion.
- Keep Active ride visible with Zen’s current action icon, segmented progress ring and urgency color even while previewing. Only show a vehicle on the live current step. Mark private pickup points separately. Label simulated routes, keep GPS separate from sample coordinates, and hide vehicle positions when stale or scheduled. Retain Search and two-step End ride confirmation. Resume an unresolved alert before returning to normal guidance.
- [Service updates](design/mockups/disruptions_zen.png) identify the affected line, what changed, and the next action. Show a compact View update button on the active map. Put the alert title in the expanded view. Animate opening unless reduced motion is enabled. Tap outside or use the X to dismiss an informational update. For a reroute, these actions collapse the update and leave both route choices available. Use an evenly padded detail surface with inline guidance and explicit actions. Keep scheduled or stale status visible in the guidance and map views. Rerouting a bus must leave the rail line unchanged.
- Minimize and automatic arrival return to the existing Home map through the navigator. Keep outgoing Zen content visible until the handoff; do not add a second page fade. Respect Reduce Motion. Avoid a separate arrival map target or a flash of the planning sheet.
- On arrival, show a completed green ring, checkmark, and Arrived label in the Home circle for 3.5 seconds. Keep the map interactive. Tapping the circle opens New ride immediately. Otherwise the plus returns automatically.

Check [returning from Zen](../apps/mobile/tests/journey/zen-return.test.tsx), [ride state and timing](../apps/mobile/tests/journey/active-journey.test.tsx) and [step browsing](../apps/mobile/tests/journey/journey-plan.test.tsx). Snap journey steps to the inner viewport width so the first and last pages stay centered. On device, review map fit, swiping, large type, RTL order, and returning from a minimized ride during a disruption.

## Design handoff

For each family, link the approved variant and record the navigation entry, interaction states, data inputs, and open decisions. Specify motion timing when it affects an action. Review the splash and onboarding morphs with reduced motion, the search flows with Hebrew keyboards, and active guidance with large text and intermittent connectivity. Treat the design chat as the reference until the Figma handoff is reconciled.

## Horizontal selections

Use the shared `SelectionOption` for horizontal tabs, filters and choices, including departure stops, dates and place shortcuts. Give the selected option a charcoal fill (`dark`) with a white label or glyph. Unselected choices are neutral with dark labels. In a single-selection group, slide and resize one fill from the previous option to the new option over 170 ms, using the measured positions in both layout directions. Independent selections expand in place. Preserve tap feedback, accessible selected and disabled states, visual order and touch targets. With reduced motion, update the fill and label immediately.

Trip Time uses the same sliding transition for the white Depart at and Arrive by selector. Green primary actions, transit colors, map and itinerary focus, progress cues, switches, and time-wheel selection bands keep their own treatments.

## Map navigation

Profile and Search use icons with localized accessibility labels. Keep the visible New Ride label alongside the plus. Center the animated green highlight on the selected control in both layout directions, with New Ride highlighted on Home.

Search and Profile slide in as full-screen destinations above the retained Home map. One floating bar stays above the screen stack while the green highlight moves to the active destination. When the bar first appears, use a subtle 10px upward fade over 240ms with a standard ease-out and no overshoot; skip this entrance when reduced motion is enabled. Home holds its camera while these panels are open and keeps the floating navigation available. Switching destinations replaces the current screen so Back returns to Home. New Ride returns to Home and opens its existing sheet. Respect reduced motion.

## Home station preview

Show the station header and a single short skeleton line while the departure board loads. Keep the bottom edge anchored above the Home navigation as the card resizes over 170 ms and the result fades in over 140 ms. Show the localized empty or unavailable message where applicable. Reduced motion keeps the loading line still and applies the result immediately.

## Motion and press feedback

See [Mobile frontend standards](FRONTEND.md) for implementation and accessibility checks.

Interactive controls use React Native Pressable through FeedbackPressable. Use immediate opacity feedback when pressed. Keep control dimensions fixed. Preserve the keyboard focus outline and the New Ride green highlight.

Use motion to show where an action starts, where it lands, or what changed. Keep the location dot still and fade its halo out and back in while Home is active. Show a directional wedge when the device reports a usable compass heading. Use a solid brand-green pill for New Ride. With reduced motion enabled, buttons use immediate visual feedback, Home’s location halo stays still, and Splash opens directly to Home.

New Ride and Trip time use the same [planning sheet](../apps/mobile/src/features/planning/components/planning-sheet.tsx). Share sizing, backdrop, handle, focus and dismissal behavior. In Trip time, scrolling either wheel must continue across 00 without a pause or a delayed reset. A flick glides and settles on a whole number. Outside the wheels, dragging down from full height collapses the sheet as it does in New Ride. Back, Escape, a downward dismissal or a backdrop tap discard pending changes.

New Ride opens over roughly two-thirds of Home, with adaptive sizing and scrolling on short screens. The map stays visible above the panel. The same panel expands for search or map selection and returns to its resting height after a selection. Trip time fits its measured content plus the handle, scrolls on short screens, and restores the New Ride height on return. Gorhom Bottom Sheet controls animation timing and keyboard positioning. Home retains its map position. Start and destination pickers stay inside the panel, and route results open after the rider confirms the search. Reduced motion opens and closes the panel immediately.

Private ride options appear as compact chips in the New Ride form. Turning on the pickup option mounts the timing slider in a compact panel and fades it into view. Turning it off removes the slider. Reduced Motion skips the transition.
