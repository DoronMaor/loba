import { coordsFor, type JourneyFeedStatus, type JourneyStep } from '@/api/journey';
import { createRouteMapStyle } from '@/api/route-map';
import type { MapStop } from '@/features/home/open-free-map-config';
import { colors } from '@/theme';

type Point = [number, number];

export function rideIcon(step: JourneyStep) {
  switch (step.kind) {
    case 'transfer':
    case 'walk': return 'walk';
    case 'private': return 'car';
    case 'arrived': return 'check';
    default: return step.kind;
  }
}

function between(a: Point, b: Point, fraction: number): Point {
  return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction];
}

function marker(id: string, coordinates: Point, label: string, name: string, color: string): MapStop {
  const icon = id === 'start' ? 'walk' : label === 'Transfer' ? 'swap' : label === 'Pickup' ? 'car'
    : label === 'Destination' ? 'check' : id === 'vehicle' ? (label.startsWith('Rail') ? 'rail' : 'bus') : 'pin';
  return { id, name, coordinates, guidance: { label, color, icon } };
}

// Preview coordinates belong to the simulated trip, never to the device's GPS trace.
export function rideGuidance(steps: JourneyStep[], index: number, origin: string, reroute: string | undefined,
  feed: JourneyFeedStatus, width: number, height: number) {
  const step = steps[index];
  const previous = steps[index - 1];
  const next = steps[index + 1];
  const line = step.kind === 'bus' ? reroute ?? step.line : step.line;
  const transit = step.kind === 'bus' || step.kind === 'rail';
  const walking = step.kind === 'walk' || step.kind === 'transfer';
  const color = step.kind === 'rail' ? colors.rail : transit ? colors.blue : colors.green;
  const service = (step.kind === 'rail' ? 'Rail ' : 'Bus ') + line;
  const markers: MapStop[] = [];
  let start = previous?.coordinates ?? coordsFor(origin);
  let end = step.coordinates;
  let title = step.title;
  let detail = step.detail;
  let target = 'Destination';
  let vehicle: Point | undefined;

  if (walking) {
    target = step.kind === 'transfer' ? 'Transfer' : next?.line ? 'Board here' : 'Destination';
    title = 'Walk to ' + step.stopName;
    detail = step.kind === 'transfer' ? `${step.minutes} min transfer to ${next?.line ?? 'the platform'}` : step.detail;
    if (previous?.kind === 'private' || (start[0] === end[0] && start[1] === end[1])) {
      start = [end[0] - 0.001, end[1] - 0.0014];
    }
    markers.push(marker('start', start, 'Start', 'Sample walk start', colors.ink));
  } else if (step.kind === 'private') {
    target = 'Pickup';
    title = 'Meet your private ride';
    end = index === 0 ? coordsFor(origin) : start;
    start = end;
  } else if (transit) {
    if (step.action === 'Wait here') {
      title = 'Wait for ' + service;
      detail = step.stopName + ' · ' + step.detail;
      target = 'Board here';
      // Show the approach side of the boarding stop, not vehicles further down the line.
      const onward = next?.coordinates ?? end;
      const dx = onward[0] - end[0], dy = onward[1] - end[1];
      const length = Math.hypot(dx, dy) || 1;
      start = [end[0] - dx * 0.002 / length, end[1] - dy * 0.002 / length];
      vehicle = start;
      if (feed !== 'live') start = end;
    } else {
      const alight = step.action === 'Get off next';
      const board = alight ? steps[index - 2] : previous;
      start = board?.coordinates ?? end;
      title = alight ? 'Get off next' : 'Ride ' + service;
      detail = alight ? step.stopName + ' · ' + step.detail : 'Get off at ' + step.stopName + ' · ' + step.minutes + ' min';
      target = 'Get off here';
      if (alight) start = between(start, end, 0.75);
      vehicle = between(start, end, alight ? 0.08 : 0.35);
    }
    if (feed === 'live' && vehicle) markers.push(marker('vehicle', vehicle, service, 'Sample ' + service, color));
  }
  markers.push(marker('target', end, target, target + ' · ' + (step.kind === 'private' ? title : step.stopName), color));

  const dx = Math.abs(start[0] - end[0]);
  const dy = Math.abs(start[1] - end[1]);
  const center = between(start, end, 0.5);
  const scale = Math.min(Math.max(80, width - 148) / Math.max(dx, 0.00001),
    Math.max(90, height - 90) * Math.cos(center[1] * Math.PI / 180) / Math.max(dy, 0.00001));
  const zoom = Math.min(17.5, Math.log2(scale * 360 / 512));
  const coordinates = walking ? [start, [start[0], end[1]] as Point, end] : [start, end];
  const kind = step.kind === 'rail' ? 'rail' : step.kind === 'bus' ? 'bus' : 'footpath';
  const route = dx + dy > 0 ? createRouteMapStyle([{ kind, coordinates }]) : undefined;
  return { markers, route, center, zoom, title, detail, line };
}

// Keep the overview and the highlighted segment in the same sample coordinate system.
export function journeyMap(steps: JourneyStep[], current: number, origin: string, reroute: string | undefined,
  feed: JourneyFeedStatus, width: number, height: number, preview?: number) {
  const index = preview !== undefined && steps[preview] ? preview : current;
  const focus = rideGuidance(steps, index, origin, reroute, index === current ? feed : 'scheduled', width, height);
  const points = [coordsFor(origin), ...steps.map((step) => step.coordinates)];
  const legs = steps.flatMap((step, i) => {
    const start = points[i], end = points[i + 1];
    if (start[0] === end[0] && start[1] === end[1]) return [];
    const kind = step.kind === 'bus' || step.kind === 'rail' || step.kind === 'private' ? step.kind : 'footpath' as const;
    const coordinates = kind === 'footpath' ? [start, [start[0], end[1]] as Point, end] : [start, end];
    return [{ kind, coordinates, muted: true }];
  });
  const destination = steps[steps.length - 1];
  const icon = destination.stopName === 'Home' ? 'home' : destination.stopName === 'Work' ? 'work' : 'flag';
  const finish: MapStop = {
    id: 'destination', coordinates: destination.coordinates, name: 'Destination · ' + destination.stopName,
    guidance: { label: 'Destination', icon, color: colors.dark },
  };
  // Replace a coincident arrival pin instead of stacking two markers.
  const markers = focus.markers.filter(({ coordinates }) =>
    coordinates[0] !== finish.coordinates[0] || coordinates[1] !== finish.coordinates[1]);
  markers.push(finish);
  const selected = focus.route?.sources.itinerary.data.features[0];
  const route = createRouteMapStyle(selected ? [...legs, {
    kind: selected.properties.kind, coordinates: selected.geometry.coordinates,
  }] : legs);
  if (preview !== undefined) return { ...focus, markers, route };

  points.push(...focus.markers.map((marker) => marker.coordinates));
  return { ...focus, markers, route, ...fitRoute(points, width, height) };
}

export function fitRoute(points: Point[], width: number, height: number) {
  const x = points.map(([lng]) => lng);
  const y = points.map(([, lat]) => lat);
  const min: Point = [Math.min(...x), Math.min(...y)];
  const max: Point = [Math.max(...x), Math.max(...y)];
  const center = between(min, max, 0.5);
  const scale = Math.min(Math.max(80, width - 148) / Math.max(0.00001, max[0] - min[0]),
    Math.max(90, height - 90) * Math.cos(center[1] * Math.PI / 180) / Math.max(0.00001, max[1] - min[1]));
  return { center, zoom: Math.min(16, Math.log2(scale * 360 / 512)) };
}
