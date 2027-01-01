import { useEffect, useRef } from 'react';
import { type FollowMode, type MapPoint } from '../lib/location-motion';

export type CameraMode = FollowMode | 'pan';

export type CameraMove = { center: MapPoint; zoom?: number; bearing?: number; pitch?: number };

export function useMapCameraMotion(center: MapPoint, zoom: number, key: number | undefined,
  mode: CameraMode | undefined, animate: boolean | undefined, reduced: boolean, ready: boolean,
  move: (target: CameraMove, duration: number) => void) {
  const [longitude, latitude] = center;
  const framedZoom = useRef(zoom);
  const framedKey = useRef(key);
  useEffect(() => {
    if (!ready || mode === 'explore') return;
    const center: MapPoint = [longitude, latitude];
    const duration = animate && !reduced ? 320 : 0;
    if (mode === 'pan') {
      move({center}, duration);
    } else if (mode === 'follow') {
      // Follow fixes without changing framing. The recenter button also restores the target zoom.
      const recenter = framedKey.current !== key;
      move(recenter || framedZoom.current !== zoom ? {center, zoom} : {center}, recenter ? duration : 0);
    } else {
      move({ center, zoom, bearing: 0, pitch: 0 }, duration);
    }
    framedZoom.current = zoom;
    framedKey.current = key;
  }, [longitude, latitude, zoom, key, mode, animate, reduced, ready, move]);
}
