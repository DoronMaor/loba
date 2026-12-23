import type { MapStop } from './open-free-map-config';

function priority(stop: MapStop) {
  if (stop.guidance?.icon === 'dot') return 0;
  if (stop.id === 'target' || stop.guidance?.icon === 'pin') return 4;
  if (stop.id === 'destination') return 3;
  return stop.id === 'start' ? 1 : 2;
}

// Draw priority is independent of zoom. MapLibre places the labels.
export function markerStyles(stops: readonly MapStop[] = []) {
  return [...stops].sort((a, b) => priority(a) - priority(b)).map(stop => ({
    stop,
    diameter: stop.guidance?.icon === 'dot' ? 9 : 34,
    iconSize: 22,
    line: stop.id === 'vehicle' ? stop.guidance?.label.split(' ').at(-1) ?? '' : '',
  }));
}
