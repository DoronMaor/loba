# Runtime assets

Place files used by the Expo app here. Use a descriptive name and add a directory when its first real asset arrives.

| Path | Use |
| --- | --- |
| `images/<feature>/` | Raster exports used by the app. Use PNG for transparency and WebP or JPEG for suitable opaque artwork. |
| `fonts/` | Licensed font files used by the app, with the relevant license alongside them. |
| `animations/<feature>/` | A shipped animation export, such as Lottie JSON or dotLottie, when a compatible player is selected. |
| `branding/` | App icon and other release artwork referenced by the Expo app configuration. |

Use static imports or literal `require()` paths for bundled artwork. Keep full-size design references and the [extracted asset sheet](../../../docs/design/assets/README.md) outside the app. Scalable UI drawn with React Native SVG lives in source next to the reusable component.

[Expo asset loading](https://docs.expo.dev/develop/user-interface/assets/) · [Expo asset format reference](https://docs.expo.dev/versions/latest/sdk/asset/)
