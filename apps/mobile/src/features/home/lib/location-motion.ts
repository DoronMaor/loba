export type MapPoint = [number, number];

const deltaLng = (a: number, b: number) => ((b - a + 540) % 360) - 180;
export function distanceMeters(a: MapPoint, b: MapPoint) {
  const x = deltaLng(a[0], b[0]) * Math.cos((a[1] + b[1]) * Math.PI / 360);
  return Math.hypot(x, b[1] - a[1]) * 111320;
}

export type FollowMode = 'follow' | 'explore';
