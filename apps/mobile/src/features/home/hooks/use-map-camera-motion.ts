import { useEffect, useRef } from 'react';
import { type FollowMode, type MapPoint } from '../lib/location-motion';

export type CameraMove = { center: MapPoint; zoom?: number; bearing?: number; pitch?: number };

export function useMapCameraMotion(center: MapPoint, zoom: number, key: number | undefined,
  mode: FollowMode | undefined, animate: boolean | undefined, reduced: boolean, ready: boolean,
  move: (target: CameraMove, duration: number) => void) {
  const [longitude, latitude] = center;
  const framedZoom = useRef(zoom);
  useEffect(() => {
    if (!ready || mode === 'explore') return;
    const center: MapPoint = [longitude, latitude];
    if (mode === 'follow') {
      // Keep the rider's zoom, bearing and pitch when following a new fix.
      move(framedZoom.current !== zoom ? {center, zoom} : {center}, 0);
    } else {
      move({ center, zoom, bearing: 0, pitch: 0 }, animate && !reduced ? 320 : 0);
    }
    framedZoom.current = zoom;
  }, [longitude, latitude, zoom, key, mode, animate, reduced, ready, move]);
}
