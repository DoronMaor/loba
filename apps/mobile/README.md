# loba mobile

Expo SDK 58 with React Native, TypeScript, and Expo Router. This preview runs without a backend, account, or transit feed.

## Run on Windows

From this directory:

```powershell
npm.cmd ci
npm.cmd run android
```

For Android, start a virtual device in Android Studio or connect a phone with USB debugging, then run `npm.cmd run android`. This compiles and installs the native loba app with MapLibre. Rebuild after adding or changing native dependencies. The iOS simulator requires macOS. Use `npm.cmd run typecheck` to check TypeScript.

### Run on an Android phone over USB

With the Loba debug app installed, mobile dependencies present, and local backend images available, connect the phone and enable USB debugging. Run this from the repository root:

```powershell
& .\apps\mobile\scripts\run-android-usb.ps1
```

The script starts the backend from existing images, forwards Metro and the Go API over USB, and starts Metro. Use `-Serial` with the device ID from `adb devices` when multiple phones are connected. It automatically restarts a Metro listener from this checkout on port 8081 and leaves other listeners running.

Open loba on the phone to load the JavaScript bundle. For a first install or after changing native dependencies, set the Android SDK/JDK and build/install over USB:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
npm.cmd run android
```

## Project layout

| Path | Owns |
| --- | --- |
| `src/app/` | Thin Expo Router route entries and layouts. The root route plays Splash and opens Home. |
| `src/features/` | Feature-owned screens, components, hooks, pure helpers, and local data |
| `src/services/` | Shared planning, journey, places, transit, and sample-data services |
| `src/entities/` | Shared domain types |
| `src/lib/` | Cross-cutting storage, geo, time, lifecycle, and query utilities |
| `src/components/` | Shared UI, icons, transit signs, and brand components |
| `src/animations/` | Programmatic transitions with their keyframes, timing, and playback behavior |
| `src/theme/` | Shared colors, spacing, typography and motion |
| `src/i18n/` | Localization resources and RTL support |
| [assets/](assets/README.md) | Static media shipped with the application |

Routes are thin wrappers around feature screens. Features use shared services or their own API/data modules; keep React state and presentation in the owning feature. The Home preview uses local sample data.

Product screen references live in [the mockups folder](../../docs/design/mockups). Confirm the matching reference by filename before implementing a product screen. Flag missing or ambiguous references. Keep those design references out of the runtime bundle.

Native store identifiers, icons, and signing settings belong in release setup once they are agreed.

[Expo app templates](https://docs.expo.dev/more/create-expo/) · [Expo Router source layout](https://docs.expo.dev/router/reference/src-directory/)

## Frontend preview

The root route plays the splash once per app launch and opens Home. [The keyframes](src/animations/splash/keyframes.ts) match the five named splash references. The [player](src/animations/splash/splash.tsx) applies the layout interpolation and respects reduced motion. Reload the preview to replay it.

The splash is a viewport-dependent layout transition defined in TypeScript and run with Reanimated. Keep future authored animation exports under `assets/animations/<feature>/` and verify the chosen player on each target platform. [Expo animation guidance](https://docs.expo.dev/develop/user-interface/animation/)

Home uses sample geography and stops. Drag the map, recenter it, or open a station by tapping a marker. New Ride leads to destination search, route selection, and an interactive journey preview. Lines opens mock line and station details. Profile includes privacy preferences. My Rides shows journeys completed in the current app session.

## Local API

`src/services/` and feature-owned API/data modules expose typed fixture adapters. Planning, journey, profile, and transit views use local data. No backend, network requests, credentials, or simulator location are required.

Complete an example journey to populate My Rides. Ride history and privacy preferences reset when the app reloads. Mock times and map geometry are for UI review.

## Installed frontend libraries

- New Ride uses Gorhom Bottom Sheet and Gesture Handler. Reanimated handles the Home stop card reveal.
- Transit search uses FlashList and TanStack Query. The query functions still use local API fixtures. Selection haptics are enabled on native, and Expo Image loads the bundled My Rides illustration.
- Route details uses MapLibre with local schematic geometry. Native map module failures can use the original illustrated preview. Expo Go uses the illustrated preview. Use a native rebuild to load MapLibre after plugin changes.
- `npm.cmd test -- --runInBand` runs the Expo Jest and React Native Testing Library component tests. The Maestro flow is in `.maestro/plan-ride.yaml` and uses the development package and bundle ID `com.loba.preview`. With that app installed on an emulator or device, run `maestro test .maestro/plan-ride.yaml`.

See the [frontend standards](../../docs/FRONTEND.md) for the primary documentation and platform verification guidance.
