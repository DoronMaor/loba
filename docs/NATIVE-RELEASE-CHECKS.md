# Native release checks

- Android 12+: grant approximate-only from a clean install, recenter, background and resume. Home should say “Approximate location” and show an area rather than a precise dot. Switching from precise to approximate must not restore the precise camera cache. Upgrade to precise in Android Settings and return; the dot and responsive tracking should resume. Existing explicit map pins should still open at the selected spot.
- In the production Android build, open Trip time, at each sheet height flick the hours and minutes wheels slowly and quickly. Confirm dragging inside a wheel changes only that wheel; dragging the handle moves the sheet and buttons remain tappable. Check TalkBack increments and Apply. Jest does not exercise the native gesture recognizer arbitration. Only change gesture ownership if this test reproduces a conflict.
- Clean-install the release APK; confirm Inter and IBM Plex Sans Hebrew at all used weights and that saved places, ride history and favorites survive restart. Font and filesystem packages were already locked and are now direct dependencies without a version or native config change. Native font embedding may be evaluated on the next planned APK cycle; keep the current font loader and compare cold-start and glyph/weight behavior first.

## Android map performance: one reproducible A/B run

Jest counts work the app requests. A native map view, GPU frame, tile-cache hit or energy saving cannot be inferred from a passing Jest test or an Expo export.

1. Compare two **release** builds: the same device, Android version, display refresh rate, brightness, permissions and network, with battery saver, debug overlays and charging in the same state. Record the Git revisions. Let the device cool between runs. Do not log raw rider coordinates.
2. Use the same sample journey and saved map area in both builds. Capture first-load and warmed-tile runs separately; never compare a cold old build against a warm new build. Repeat at least three times per build, alternating which goes first.
3. Record distinct phases in an Android Studio system trace (Perfetto): Home idle 30s; 10s pan and pinch; map-follow with the same replayed route; New Ride → Routes (stay covered 30s) → Back; open a route preview twice, expand, then close. Keep mock GPS inputs identical in both runs. Check that Back reveals the previous camera without a blank flash, station signs still select correctly, and the native location marker stays anchored across gestures and accepts actual device fixes. Repeat pan/zoom before Start, during a minimized active ride, and immediately after End; check that the ended route is no longer drawn and that recenter still works.
4. Compare phase-by-phase **actual** presented frames, missed deadlines / P95 frame duration and render-thread CPU time. Use SurfaceFlinger/FrameTimeline tracks where available; a view-hierarchy-only chart can miss OpenGL rendering. Record process memory before/after repeated preview navigation. For energy, use supported device power rails or the same external meter over repeated longer runs, not a single battery-percent delta. If no compatible counter exists, report that metric as unmeasured.
5. Accept a change only if the repeated comparison improves the intended phase without degrading gestures, the location picker, labels/attribution or Return-to-map behavior. Retain the current path where a renderer switch introduces flashing or clipping.

### Quick map regression suite (no device required)

From `apps/mobile`, run:

```sh
npm test -- --runInBand --runTestsByPath tests/map-operation-counts.test.tsx tests/station-source-perf.test.tsx tests/map-render-budget.test.tsx tests/basemap-detail.test.ts tests/location-motion.test.tsx tests/line-stops.test.tsx tests/route-itinerary.test.tsx
```

- On the same 1,200-station native-map fixture, revision `7fd59fc` mounted 1,200 projected React Native marker views; the optimized normal-vision path mounts zero, with one GeoJSON station source containing all 1,200 points. This is a **React component/object count**, not a count of actual GPU draws. With a screen reader enabled, individual station accessibility nodes are intentional.
- The station source must retain identity through 60 independent vehicle position changes. A changed station coordinate must invalidate it.
- Verify MapLibre controls frame pacing and covered maps ignore interactions. Measure native throughput on a physical device.
- Verify inline MapLibre previews pan and zoom. Expand and close a route and check that only one route map is mounted at a time. Check the illustrated fallback offline.
- Source geometry, zoom-layer eligibility, and React mount counts are CI-safe gates. Do not use CI elapsed time as a release battery or GPU benchmark.

## Native-only verification (2026-12-23)

From `apps/mobile`, `npm.cmd run typecheck` passed and `npm.cmd test -- --runInBand --forceExit` passed 54 suites and 215 tests. `npx.cmd expo export --platform android --platform ios --output-dir "$env:TEMP\loba-native-export"` bundled both platforms. Device installation and hardware accessibility checks remain untested.
