import type { MapStop } from './open-free-map-config';

function priority(stop: MapStop) {
  if (stop.guidance?.icon === 'dot') return 0;
  if (stop.id === 'target' || stop.guidance?.icon === 'pin') return 4;
  if (stop.id === 'destination') return 3;
  return stop.id === 'start' ? 1 : 2;
}

function distance(a: MapStop, b: MapStop, zoom: number) {
  const [x, y] = a.coordinates;
  const [lng, lat] = b.coordinates;
  return Math.hypot(x - lng, (y - lat) / Math.cos((lat + y) * Math.PI / 360)) * 512 * 2 ** zoom / 360;
}

export function layoutMarkers(stops: readonly MapStop[] = [], zoom: number) {
  const minDiameter = 30;
  const size = Math.max(minDiameter, Math.min(36, Math.round(34 + zoom - 13)));
  // Only the few expanded guidance badges can change each other's footprint.
  // Hundreds of line dots and ordinary station signs never enter this scan.
  const badges = stops.filter(s => s.guidance && s.guidance.icon !== 'dot');
  // Keep every marker on its coordinates. Overlap affects paint order only.
  return stops.map(stop => {
    if (!stop.guidance) return { stop, diameter: 28, iconSize: 0, line: '' };
    if (stop.guidance.icon === 'dot') return { stop, diameter: 9, iconSize: 0, line: '' };

    let room = Infinity;
    for (const other of badges) {
      if (other !== stop) {
        room = Math.min(room, distance(stop, other, zoom));
      }
    }
    const diameter = Math.min(size, Math.max(minDiameter, Math.floor(room * 0.7)));
    const line = stop.id === 'vehicle' && zoom >= 15 && room >= 88
      ? stop.guidance.label.split(' ').at(-1) ?? '' : '';
    return { stop, diameter, iconSize: Math.round(diameter * 0.65), line };
  }).sort((a, b) => priority(a.stop) - priority(b.stop));
}
