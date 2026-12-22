import { Platform, TurboModuleRegistry } from 'react-native';
import { getNativeThemedMapStyle } from './open-free-map-config';
import { snapshotBounds, withSnapshotDeadline, type SnapshotFrame } from './map-snapshot-cache';

let nativeCooldownUntil = 0;
export async function createMapSnapshot(frame: SnapshotFrame) {
  if (Date.now() < nativeCooldownUntil) throw new Error('Snapshot temporarily unavailable');
  if (!TurboModuleRegistry.get('MLRNStaticMapModule')) throw new Error('Static maps unavailable');
  const { StaticMapImageManager } = require('@maplibre/maplibre-react-native') as typeof import('@maplibre/maplibre-react-native');
  const mapStyle = await withSnapshotDeadline(getNativeThemedMapStyle());
  // Android requests physical pixels; iOS uses points. Explicit bounds keep the
  // overlays registered with the image regardless of output resolution/density.
  const ratio = Math.min(Platform.OS === 'android' ? 2 : 1, 1024 / Math.max(frame.width, frame.height));
  // Android v11 logs some tile errors without rejecting the Promise. Native
  // capture cannot be cancelled; cool down after timeout rather than accumulating
  // expensive attempts during a network outage. Use data URIs, never disk files.
  return withSnapshotDeadline(StaticMapImageManager.createImage({mapStyle, bounds: snapshotBounds(frame),
    width: Math.max(1, Math.round(frame.width * ratio)), height: Math.max(1, Math.round(frame.height * ratio)),
    output: 'base64', logo: false}), () => {nativeCooldownUntil = Date.now() + 60_000;});
}
