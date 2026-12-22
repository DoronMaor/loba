import { getThemedMapStyle } from './open-free-map-config';
import { withSnapshotDeadline, type SnapshotFrame } from './map-snapshot-cache';

export async function createMapSnapshot(frame: SnapshotFrame) {
  const [{Map: WebMap}, style] = await withSnapshotDeadline(Promise.all([import('maplibre-gl'), getThemedMapStyle()]));
  const host = document.createElement('div');
  Object.assign(host.style, {position: 'fixed', left: '-20000px', top: '0', width: frame.width + 'px', height: frame.height + 'px', pointerEvents: 'none'});
  host.setAttribute('aria-hidden', 'true'); document.body.appendChild(host);
  let map: import('maplibre-gl').Map | undefined, timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    map = new WebMap({container: host, style, center: frame.center, zoom: frame.zoom, interactive: false,
      attributionControl: false, canvasContextAttributes: {preserveDrawingBuffer: true}, fadeDuration: 0,
      pixelRatio: Math.min(1.5, 1024 / Math.max(frame.width, frame.height))});
    const renderer = map;
    return await new Promise<string>((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Snapshot unavailable')), 12000);
      renderer.once('error', () => reject(new Error('Snapshot unavailable')));
      renderer.once('idle', () => {
        try { resolve(renderer.getCanvas().toDataURL('image/png')); } catch (e) { reject(e); }
      });
    });
  } finally { clearTimeout(timeout); map?.remove(); host.remove(); }
}
