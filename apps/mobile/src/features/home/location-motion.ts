export type MapPoint = [number, number];

const deltaLng = (a: number, b: number) => ((b - a + 540) % 360) - 180;
export function distanceMeters(a: MapPoint, b: MapPoint) {
  const x = deltaLng(a[0], b[0]) * Math.cos((a[1] + b[1]) * Math.PI / 360);
  return Math.hypot(x, b[1] - a[1]) * 111320;
}

export function fixDuration(meters: number, elapsed: number, reduced: boolean) {
  if (reduced || elapsed <= 0 || elapsed > 6000 || meters > Math.max(65, elapsed * 0.07)) return 0;
  return Math.min(1200, Math.max(700, elapsed * 0.55));
}

// A renderer owns one track. Raw fixes, not synthetic frames, drive the rest of Home.
export class LocationTrack {
  private start: MapPoint;
  private end: MapPoint;
  private at: number;
  private duration = 0;
  constructor(point: MapPoint, now: number) { this.start = this.end = point; this.at = now; }

  sample(now: number): MapPoint {
    const t = this.duration ? Math.max(0, Math.min(1, (now - this.at) / this.duration)) : 1;
    if (t === 0) return this.start;
    if (t === 1) return this.end;
    return [((this.start[0] + deltaLng(this.start[0], this.end[0]) * t + 540) % 360) - 180,
      this.start[1] + (this.end[1] - this.start[1]) * t];
  }

  retarget(point: MapPoint, now: number, reduced: boolean) {
    const meters = distanceMeters(this.end, point);
    // Compare against the accepted endpoint, so slow movement accumulates instead of disappearing.
    if (!reduced && meters < 1) return;
    const elapsed = now - this.at;
    this.start = this.sample(now);
    this.end = point;
    this.at = now;
    this.duration = fixDuration(meters, elapsed, reduced);
  }
  moving(now: number) { return now < this.at + this.duration; }
}

export type FollowMode = 'follow' | 'explore';
export function followThreshold(latitude: number, zoom: number) {
  return Math.min(80, Math.max(6, 16 * 78271.5 * Math.cos(latitude * Math.PI / 180) / 2 ** zoom));
}
