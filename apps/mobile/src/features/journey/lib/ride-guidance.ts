import { isRail, transportColors, transportLabels, type TransportMode } from '@/services/transit/transport-mode';
import { coordsFor, type JourneyFeedStatus, type JourneyStep } from '@/services/journey/journey';
import { createRouteMapStyle } from '@/services/transit/route-map';
import type { MapStop } from '@/features/home/lib/open-free-map-config';
import { colors } from '@/theme/index';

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

function marker(id: string, coordinates: Point, label: string, name: string, color: string, vehicleIcon?: TransportMode): MapStop {
  const icon = id === 'start' ? 'walk' : label === 'Transfer' ? 'dot' : label === 'Pickup' ? 'car'
    : label === 'Destination' ? 'check' : vehicleIcon ?? 'pin';
  return { id, name, coordinates, guidance: { label, color, icon } };
}

// Preview coordinates belong to the simulated trip, never to the device's GPS trace.
function guidanceParts(steps: JourneyStep[], index: number, origin: string, reroute: string | undefined,
  feed: JourneyFeedStatus, width: number, height: number) {
  const step = steps[index];
  const previous = steps[index - 1];
  const next = steps[index + 1];
  const line = step.kind === 'bus' ? reroute ?? step.line : step.line;
  const transit = step.kind === 'bus' || isRail(step.kind) ? step.kind : undefined;
  const walking = step.kind === 'walk' || step.kind === 'transfer';
  const color = transit ? transportColors[transit] : colors.accent;
  const service = transit ? transportLabels[transit] + ' ' + line : '';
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
    if (step.kind !== 'transfer' && (previous?.kind === 'private' || (start[0] === end[0] && start[1] === end[1]))) {
      start = [end[0] - 0.001, end[1] - 0.0014];
    }
    if (start[0] !== end[0] || start[1] !== end[1]) {
      markers.push(marker('start', start, 'Start', 'Walk start', colors.ink));
    }
  } else if (step.kind === 'private') {
    target = 'Pickup';
    title = 'Meet your private ride';
    end = index === 0 ? coordsFor(origin) : start;
    start = end;
  } else if (transit) {
    if (step.action === 'Wait here') {
      title = 'Wait for ' + service + (step.headsign && line === step.line ? ' toward ' + step.headsign : '');
      detail = step.stopName + ' · ' + step.detail;
      target = 'Board here';
      // Show the approach side of the boarding stop, not vehicles further down the line.
      const onward = next?.coordinates ?? end;
      const dx = onward[0] - end[0], dy = onward[1] - end[1];
      const length = Math.hypot(dx, dy) || 1;
      start = [end[0] - dx * 0.002 / length, end[1] - dy * 0.002 / length];
      vehicle = start;
      if (feed !== 'simulated') start = end;
    } else {
      const alight = step.action === 'Get off next';
      start = previous?.coordinates ?? end;
      title = alight ? 'Check the stop sign' : 'Ride ' + service;
      detail = alight ? step.stopName + ' · ' + step.detail : 'Get off at ' + step.stopName + ' · ' + step.minutes + ' min';
      target = 'Get off here';
      vehicle = between(start, end, alight ? 0.9 : 0.35);
    }
    // The API supplies no measured vehicle location. Only the explicitly simulated
    // feed may show this illustrative position; live status alone is not a fix.
    if (feed === 'simulated' && vehicle) markers.push(marker('vehicle', vehicle, service, 'Simulated ' + service, color, transit));
  }
  markers.push(marker('target', end, target, target + ' · ' + (step.kind === 'private' ? title : step.stopName), color));

  const dx = Math.abs(start[0] - end[0]);
  const dy = Math.abs(start[1] - end[1]);
  const center = between(start, end, 0.5);
  const zoom = fittedZoom(dx, dy, center[1], width, height, 17.5);
  const coordinates = walking ? [start, [start[0], end[1]] as Point, end] : [start, end];
  const kind = transit ?? 'footpath';
  const segment = dx + dy > 0 ? { kind, coordinates } as const : undefined;
  return { markers, segment, center, zoom, title, detail, line };
}

export function rideGuidance(...args: Parameters<typeof guidanceParts>) {
  const {segment, ...focus} = guidanceParts(...args);
  return {...focus, route: segment ? createRouteMapStyle([segment]) : undefined};
}

// The step array is immutable. Keep just the last geometry per journey, without
// retaining a journey after navigation. Camera size and vehicle data are not keys.
type Segment = ReturnType<typeof guidanceParts>['segment'];
const previousRoutes = new WeakMap<JourneyStep[], {
  origin: string; index: number; segment?: Segment; route: ReturnType<typeof createRouteMapStyle>;
}>();
function journeyRoute(steps: JourneyStep[], points: Point[], origin: string, index: number, segment: Segment) {
  const cached = previousRoutes.get(steps);
  if (cached && cached.origin === origin && cached.index === index && cached.segment?.kind === segment?.kind
    && cached.segment?.coordinates.length === segment?.coordinates.length
    && (!segment || segment.coordinates.every(([x,y], i) =>
      cached.segment?.coordinates[i][0] === x && cached.segment.coordinates[i][1] === y))) return cached.route;
  const legs = steps.flatMap((step, i) => {
    const start = points[i], end = points[i + 1];
    if (i === index && segment && step.action !== 'Wait here') return [];
    if (start[0] === end[0] && start[1] === end[1]) return [];
    const kind = step.kind === 'bus' || isRail(step.kind) || step.kind === 'private' ? step.kind : 'footpath' as const;
    const coordinates = kind === 'footpath' ? [start, [start[0], end[1]] as Point, end] : [start, end];
    return [{ kind, coordinates, muted: true }];
  });
  const route = createRouteMapStyle(segment ? [...legs, segment] : legs);
  previousRoutes.set(steps, {origin, index, segment, route});
  return route;
}

// Keep the overview and the highlighted segment in the same sample coordinate system.
export function journeyMap(steps: JourneyStep[], current: number, origin: string, reroute: string | undefined,
  feed: JourneyFeedStatus, width: number, height: number, preview?: number) {
  const index = preview !== undefined && steps[preview] ? preview : current;
  const {segment, ...focus} = guidanceParts(steps, index, origin, reroute, index === current ? feed : 'scheduled', width, height);
  const points = [coordsFor(origin), ...steps.map((step) => step.coordinates)];
  const route = journeyRoute(steps, points, origin, index, segment);
  const destination = steps[steps.length - 1];
  const icon = destination.stopName === 'Home' ? 'home' : destination.stopName === 'Work' ? 'work' : 'flag';
  const finish: MapStop = {
    id: 'destination', coordinates: destination.coordinates, name: 'Destination · ' + destination.stopName,
    guidance: { label: 'Destination', icon, color: colors.dark },
  };
  // Replace a coincident arrival pin instead of stacking two markers.
  const markers = focus.markers.filter(({ coordinates }) =>
    coordinates[0] !== finish.coordinates[0] || coordinates[1] !== finish.coordinates[1]);
  if (index !== steps.length - 1) {
    for (const [stepIndex, transfer] of steps.entries()) {
      if (transfer.kind !== 'transfer' || [finish, ...markers].some(({ coordinates }) =>
        coordinates[0] === transfer.coordinates[0] && coordinates[1] === transfer.coordinates[1])) continue;
      markers.push(marker(`transfer-${stepIndex}`, transfer.coordinates, 'Transfer', `Transfer · ${transfer.stopName}`, colors.inkSubtle));
    }
  }
  markers.push(finish);
  if (preview !== undefined) return { ...focus, markers, route };

  points.push(...focus.markers.map((marker) => marker.coordinates));
  return { ...focus, markers, route, ...fitRoute(points, width, height) };
}

export function fitRoute(points: Point[], width: number, height: number) {
  // Scan once without spreading an unbounded route shape into function arguments.
  const min: Point = [Infinity, Infinity];
  const max: Point = [-Infinity, -Infinity];
  for (const [lng, lat] of points) {
    min[0] = Math.min(min[0], lng);
    min[1] = Math.min(min[1], lat);
    max[0] = Math.max(max[0], lng);
    max[1] = Math.max(max[1], lat);
  }
  const center = between(min, max, 0.5);
  return { center, zoom: fittedZoom(max[0] - min[0], max[1] - min[1], center[1], width, height, 16) };
}

function fittedZoom(dx: number, dy: number, latitude: number, width: number, height: number, maxZoom: number) {
  const scale = Math.min(Math.max(80, width - 148) / Math.max(dx, 0.00001),
    Math.max(90, height - 90) * Math.cos(latitude * Math.PI / 180) / Math.max(dy, 0.00001));
  return Math.min(maxZoom, Math.log2(scale * 360 / 512));
}
