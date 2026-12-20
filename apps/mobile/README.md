# loba mobile

Expo SDK 58 with React Native, TypeScript, and Expo Router. This preview runs without a backend, account, or transit feed.

## Run on Windows

From this directory:

```powershell
npm.cmd ci
npm.cmd run web
```

For Android, start a virtual device in Android Studio or connect a phone with USB debugging, then run `npm.cmd run android`. This compiles and installs the native loba app with MapLibre. Rebuild after adding or changing native dependencies. The iOS simulator requires macOS. Use `npm.cmd run typecheck` to check TypeScript and `npm.cmd run build:web` to export the web bundle.

### Android development build on Windows

If loba is already installed on your USB-connected phone, run these commands from the original `apps/mobile` folder and open loba on the phone. Reuse the Metro server if it is already running on port 8081. TypeScript and UI edits reload through Metro.

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb reverse tcp:8081 tcp:8081
npx.cmd expo start --localhost --port 8081
```

Rebuild the native app after changing a native dependency or native app configuration. If Ninja reports a path longer than 260 characters, use a short physical copy of `apps/mobile`, such as `D:\lb`. Sync your changes into that copy before building. The ARM64 debug build was verified from `D:\lb` with the Gradle cache mapped to `G:\`.

```powershell
Set-Location D:\lb
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'

# Use a free drive letter to shorten the Gradle cache path.
$gradleCache = Join-Path $env:TEMP 'loba-android-gradle'
New-Item -ItemType Directory -Force -Path $gradleCache | Out-Null
subst G: $gradleCache
if ($LASTEXITCODE -ne 0) { throw 'Could not map the Gradle cache drive.' }
$env:GRADLE_USER_HOME = 'G:\'

npm.cmd run android
```

After the build finishes, run `subst G: /D` to remove the temporary drive mapping. If npm reports `EALLOWSCRIPTS` because your user `.npmrc` sets `allow-scripts`, use `npm.cmd install --allow-scripts=` for that install.

### Rebuild the Android launcher icon and splash screen

The launcher, in-app wordmark, and web favicon use the artwork in [assets/branding](assets/branding/). Android shows a system launch screen with the same dark background and centered wordmark as the first frame of the app animation. A native rebuild is required for launcher and system splash changes.

With your USB-debugging-enabled phone connected, run this from the original `apps/mobile` folder. The script uses the existing short-path build copy at `D:\lb` and installs a debug build for the connected device’s ABI. It regenerates the Android project when its config, branding, or dependency lockfile changes.

```powershell
.\scripts\rebuild-android-icon.ps1
```

If your build copy or drive letter differs, pass `-BuildDirectory` or `-GradleDrive`. The script removes any temporary drive mapping it created. Start Metro from the original `apps/mobile` folder using the commands above to load the latest app code.

### Build a standalone Android APK

Run this from the original `apps/mobile` folder for a local ARM64 APK that runs without Metro.

```powershell
.\scripts\build-android-standalone.ps1
```

Both scripts reuse the generated Android project on repeat runs. Use `-RegenerateNative` to force Expo prebuild. The standalone script uses the Gradle daemon and build cache. Gradle picks its worker count unless you pass a limit such as `-MaxWorkers 2`.

Keep Gradle’s configuration cache separate from the build cache. In this project, the configuration-cache check failed on Node commands in Expo’s generated Gradle file. The scripts use the build cache, which reuses task outputs. [React Native build-speed guide](https://reactnative.dev/docs/build-speed)

## Project layout

| Path | Owns |
| --- | --- |
| `src/app/` | Route entry files and layouts. The root route plays Splash and opens Home. |
| `src/features/` | Screen implementation, feature-local state, and feature-specific data hooks |
| `src/api/` | Shared HTTP transport, request configuration, API error normalization, and contract types |
| `src/components/` | Shared UI, including the wordmark and scalable icons |
| `src/animations/` | Programmatic transitions with their keyframes, timing, and playback behavior |
| `src/theme/` | Shared colors, spacing, typography and motion |
| `src/i18n/` | Localization resources and RTL support |
| [assets/](assets/README.md) | Static media shipped with the application |

Routes render feature screens. Features call the shared API layer for backend data. Keep future request and response types aligned with the repository contracts, and keep React state and presentation in the feature modules. The Home preview uses local sample data.

Product screen references live in [the mockups folder](../../docs/design/mockups). Confirm the matching reference by filename before implementing a product screen. Flag missing or ambiguous references. Keep those design references out of the runtime bundle.

Native store identifiers, icons, and signing settings belong in release setup once they are agreed.

[Expo app templates](https://docs.expo.dev/more/create-expo/) · [Expo Router source layout](https://docs.expo.dev/router/reference/src-directory/)

## Frontend preview

The root route plays the splash once per app launch and opens Home. [The keyframes](src/animations/splash/keyframes.ts) match the five named splash references. The [player](src/animations/splash/splash.tsx) applies the layout interpolation and respects reduced motion. Reload the preview to replay it.

The splash is a viewport-dependent layout transition defined in TypeScript and run with Reanimated. Keep future authored animation exports under `assets/animations/<feature>/` and verify the chosen player on each target platform. [Expo animation guidance](https://docs.expo.dev/develop/user-interface/animation/)

Home uses sample geography and stops. Drag the map, recenter it, or open a station by tapping a marker. New Ride leads to destination search, route selection, and an interactive journey preview. Lines opens mock line and station details. Profile includes privacy preferences. My Rides shows journeys completed in the current app session.

## Local API

`src/api/` exposes typed fixture adapters. The planning, journey, profile, and transit views use local data. No backend, network requests, credentials, or simulator location are required.

Complete an example journey to populate My Rides. Ride history and privacy preferences reset when the app reloads. Mock times and map geometry are for UI review.

## Installed frontend libraries

- New Ride uses Gorhom Bottom Sheet and Gesture Handler on native. The browser preview retains its keyboard-accessible sheet. Reanimated handles the Home stop card reveal.
- Transit search uses FlashList and TanStack Query. The query functions still use local API fixtures. Selection haptics are enabled on native, and Expo Image loads the bundled My Rides illustration.
- Route details uses MapLibre with local schematic geometry. WebGL or native map module failures can use the original illustrated preview. Expo Go uses the illustrated preview. Use a native rebuild to load MapLibre after plugin changes.
- `npm.cmd test -- --runInBand` runs the Expo Jest and React Native Testing Library component tests. The Maestro flow is in `.maestro/plan-ride.yaml` and uses the development package and bundle ID `com.loba.preview`. With that app installed on an emulator or device, run `maestro test .maestro/plan-ride.yaml`.

See the [frontend standards](../../docs/FRONTEND.md) for the primary documentation and platform verification guidance.

## Loba Live: sync a GitHub branch into Metro on Windows

Use this only in a separate clone of the `loba-live-preview` branch. The APK
is named **Loba Live** and has Android ID `com.loba.livepreview`, so it can
sit beside the existing standalone app. Nothing here needs Expo login, a
public tunnel, or a paid Expo build. Use a trusted local Wi-Fi network.

### One-time install

The PC needs Git, Node, and the Android SDK/JDK used for the normal local
Android build. Plug in the phone with USB debugging on and allow the PC
when prompted. In PowerShell:

```powershell
git clone --single-branch --branch loba-live-preview https://github.com/DoronMaor/loba.git D:\lp
cd D:\lp\apps\mobile
npm.cmd ci
npx.cmd expo run:android --device --no-bundler
```

Use an unused short folder name if `D:\lp` already exists. If the Android
SDK, JDK, or Windows path length blocks the build, use the SDK/JDK and
short-path notes in [Android development build on Windows](#android-development-build-on-windows).
The first build needs USB; later LAN sessions do not.

### Every test session

With the Android phone and PC on the same Wi-Fi, run these in two PowerShell
windows in the mobile directory:

```powershell
# Window 1: Metro
npx.cmd expo start --dev-client --lan
```

```powershell
# Window 2: GitHub sync
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\sync-live-preview.ps1
```

Scan Metro's QR code to open **Loba Live**. Commits pushed to the preview
branch are fetched about every five seconds, so budget that plus Metro's
refresh time. Nothing syncs until the change is pushed. If Windows asks
about network access, use only the private-network option for a Wi-Fi
network you trust. Stop both windows with Ctrl+C when done.

The sync process fetches only the preview branch and permits only a
fast-forward. It stops rather than overwriting local edits, resolving
diverged history, or applying dependency/native config and branding
changes blindly. If it stops, check the exact message before applying any
changes manually. Rebuild the APK for native changes. Keep secrets and
real rider data out of the public branch and all app bundles.
