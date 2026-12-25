# Mobile frontend standards

loba targets Expo SDK 58 and React Native. The current app uses fixture API adapters and illustrated maps. Use the same rider flows on each platform and allow platform-appropriate keyboard, gesture, and accessibility behavior.

The New ride picker keeps From / Starting point or To / Destination visible above search and map selection. Show saved places before typing and category filters during search. Open the map only through Choose on map.

Route selection uses an editable trip header with a swap action and a time picker for Leave now, Depart at, and Arrive by. Accept local times through the same minute seven calendar days ahead. For sample routes, calculate departures separately from the arrival deadline and hide routes that would have to leave in the past. Carry the selected dates and times into the itinerary and active journey. Cards compare duration, arrival, lines, transfer count, and boarding time in a consistent order. Flag departures that leave less time than the pickup and walk require. Show the route map after selection, alongside the itinerary.

## Code

- Keep Expo Router files in `src/app/` thin. Features own screen state and presentation, shared components own repeated controls, `src/services/` owns shared domain services, and feature `api/` or `data/` folders own feature-specific data access. [Expo Router source layout](https://docs.expo.dev/router/reference/src-directory/)
- Keep frequent animation frames on transforms and opacity. Keep the position and animation values outside React state. Resize layout once for a sheet transition, and translate the panel into place. Stop ongoing animations when the owning view leaves focus. [React Native performance](https://reactnative.dev/docs/performance.html) · [Reanimated performance](https://docs.swmansion.com/react-native-reanimated/docs/guides/performance/)
- Keep compass updates inside the location marker. Mount New Ride on first use to keep its form off the Home startup path. Keep the sheet mounted for later opens and reset its form after dismissal.
- Use the app-wide motion preference for functional motion. The Home location dot stays still while its halo fades out and back in. A directional wedge follows usable device compass readings. Preserve informative states and immediate feedback with reduced motion enabled. [Apple Motion](https://developer.apple.com/design/human-interface-guidelines/motion) · [WCAG guidance on moving content](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)
- Use stable IDs and virtualized lists for large results. Measure before replacing FlatList or adding memoization broadly. Run performance checks in a release build on physical hardware. Expo export verifies bundling and TypeScript checks contracts. Device profiling verifies frame pacing. [React Native list optimization](https://reactnative.dev/docs/optimizing-flatlist-configuration) · [React Native performance](https://reactnative.dev/docs/performance.html)

## Rider experience

- Keep Home interactive for quick stop previews. Open the full stop only through a deliberate action. Keep New Ride a dismissible, task-focused sheet with the origin and destination preserved between its form and pickers. [Apple Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets)
- Target a comfortable hit area of at least 44 points on iOS and 48 dp on Android for key actions. Keep selected, disabled, and loading states legible without relying on color alone. Check large fonts, mixed-direction text, and screen reader announcements. [Apple Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) · [Android accessibility](https://developer.android.com/guide/topics/ui/accessibility/apps)
- For route timing, distinguish schedule from live estimates, and preserve the selected route when going back. [ARIA dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) · [ARIA tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)

## Free, open-source libraries

| Library | When to use it |
| --- | --- |
| Expo Router and core Animated | Already in use for navigation and simple motion. Keep these for stable flows and straightforward feedback. [Expo animation guidance](https://docs.expo.dev/develop/user-interface/animation/) |
| Reanimated and React Native Gesture Handler | SDK-compatible versions run the native sheet gestures and Home stop preview animation. [Expo Reanimated](https://docs.expo.dev/versions/latest/sdk/reanimated/) · [Expo gestures](https://docs.expo.dev/tutorial/gestures/) |
| Gorhom Bottom Sheet | Runs native New Ride with drag dismissal, snap points, and integrated scrolling and text input. Run the keyboard and back-navigation checks on the built app. [Project](https://github.com/gorhom/react-native-bottom-sheet) · [Configuration](https://ui.gorhom.dev/components/bottom-sheet/props/) |
| Expo Haptics | Use native selection ticks for deliberate choices, a soft tap when opening or resuming a ride, stronger feedback for the End ride confirmation prompt, and success feedback when a ride starts or arrives. Keep scrolling and background updates quiet. [Expo Haptics](https://docs.expo.dev/versions/latest/sdk/haptics/) |
| Expo Image | Loads the bundled My Rides empty-state illustration. UI icons remain vector components. [Expo Image](https://docs.expo.dev/versions/latest/sdk/image/) |
| FlashList | Recycles rows in transit search. Assess on a physical device with realistic result counts. [FlashList](https://shopify.github.io/flash-list/docs/) |
| TanStack Query | Caches transit and planning search through the local API adapters with native focus handling. [TanStack Query React Native guide](https://tanstack.com/query/latest/docs/framework/react/react-native) |
| MapLibre | Renders OpenFreeMap Positron with neutral grays, white roads, pale green parks, and light blue water for Home, Explore map, planning, route previews, transit details, active rides, and profile. Home centers on the device position when foreground location is available and loads GTFS stops inside the settled map viewport. Existing illustrated maps provide a fallback when the basemap cannot load. [MapLibre Expo setup](https://maplibre.org/maplibre-react-native/docs/setup/expo/) · [OpenFreeMap quick start](https://openfreemap.org/quick_start/) |
| React Native Testing Library and Maestro | Cover accessible names and component states with Testing Library. Cover Home, New Ride, search, and back navigation on a native build with Maestro. [Expo unit testing](https://docs.expo.dev/develop/unit-testing/) · [Expo Maestro guide](https://docs.expo.dev/tutorial/cicd/e2e-tests/) |

Before adopting a dependency, verify Expo SDK compatibility and test the exact platform behavior it will replace. Profile Home stop previews, sheet expansion, keyboard dismissal, long search lists, and the active ride screen in release mode. Include TalkBack, VoiceOver, reduced motion, and interrupted transitions in the checks.

## Native updates and controls

- MapLibre draws inline and expanded maps. The Expand control opens a larger route map. The illustrated overlay remains available when tiles fail. Keep station clustering and individual screen-reader targets.
- Home queries rounded viewport bounds on initial load, pan, zoom, and recenter. Home batches rapid camera settles and defers marker updates so the map can respond while stop data loads. Wide views request geographic clusters with exact GTFS stop counts. Close views display individual stops. Updated markers fade in when motion is enabled, and tapping a cluster zooms into its area. Stop requests use map bounds without a separate device position. Failed requests show the station-data retry action. Home previews and station boards request backend departure data and label it scheduled. Station timetables use the selected Israel service day. When departure data is unavailable, stop identity stays visible.
- Follow the latest precise fix without minimum displacement or an app timer. Preserve manual exploration and apply every valid heading. Continue using balanced sampling for approximate permission and stationary idle mode. Keep the compass visible behind New Ride while Home is focused. Stop compass and location watches in the background.
- Search and station queries are stale immediately and discarded when unused. Resolve an address when the picker settles. Simulated line passages update at the service-clock minute boundary. Keep source-specific expiry and unavailable states for transit feeds.
- Use React Native paging, the Quidone wheel picker, the React Native Assets slider and TanStack Query for profile reads and writes. Serialize profile changes and keep learning disabled until confirmed.

## Interface language

First launch uses Hebrew. Profile → Preferences offers עברית and English. Save the choice on this device and apply it immediately, including navigation, dates and accessibility labels. Hebrew uses RTL and English uses LTR. Keep Home’s brand on the left, filter and recenter controls on the right, and the bottom actions in their original physical order. The journey pager always advances to the right with Previous on the left and Next on the right. Step text follows the selected language. Verify both languages during an active journey and after relaunch.
