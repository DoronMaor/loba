import { useEffect, useRef } from 'react';
import { distanceMeters, fixDuration, followThreshold, type FollowMode, type MapPoint } from './location-motion';

export type CameraMove = { center: MapPoint; zoom?: number; bearing?: number; pitch?: number };

export function useMapCameraMotion(center: MapPoint, zoom: number, key: number | undefined,
  mode: FollowMode | undefined, animate: boolean | undefined, reduced: boolean, ready: boolean,
  move: (target: CameraMove, duration: number) => void) {
  const anchor = useRef<{ center: MapPoint; key?: number; mode?: FollowMode }>(undefined);
  const framedZoom = useRef(zoom);
  const lastFixAt = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!ready) { anchor.current = undefined; return; }
    if (mode === 'explore') { anchor.current = undefined; return; }
    const now = Date.now(), previous = anchor.current;
    if (mode === 'follow') {
      const elapsed = now - (lastFixAt.current ?? now);
      lastFixAt.current = now;
      const distance = previous ? distanceMeters(previous.center, center) : 0;
      if (previous?.mode === mode && previous.key === key && distance < followThreshold(center[1], zoom)) return;
      // Move only the center. Keep the rider's chosen zoom, bearing and pitch.
      move(framedZoom.current !== zoom ? {center, zoom} : {center}, !previous || previous.mode !== mode ? 0 : fixDuration(distance, elapsed, reduced));
    } else {
      move({ center, zoom, bearing: 0, pitch: 0 }, animate && !reduced ? 320 : 0);
    }
    framedZoom.current = zoom;
    anchor.current = { center, mode, key };
  }, [center, zoom, key, mode, animate, reduced, ready, move]);
}
