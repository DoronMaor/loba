// Idle is opt-in: an accurate, stationary fix, then two minutes without movement.
// Accumulate displacement from an anchor, not the previous fix (slow walks count).
import { distanceMeters, type MapPoint } from './location-motion';
export const idleDwell = 120_000;
export type GpsTier = 'precise' | 'idle';
export function createMotionPolicy() {
  let anchor: MapPoint | undefined;
  let stillSince: number | undefined;
  let lastIntent = -Infinity;
  return {
    intent(now:number) { lastIntent = now; },
    observe(p:MapPoint, speed:number|null, accuracy:number|null, now:number) {
      if (accuracy == null || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 35 ||
          (speed != null && speed >= 0.45) || (anchor && distanceMeters(anchor,p) >= 7)) {
        stillSince = undefined;
        anchor = p;
        lastIntent = now;
      } else {
        anchor ??= p;
        stillSince ??= now;
      }
    },
    idleAt():number { return stillSince === undefined ? Infinity : Math.max(lastIntent,stillSince) + idleDwell; },
  };
}
