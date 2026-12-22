import { isRail, type TransportMode } from '@/api/transport-mode';
import { clock, currentMinute, minute, type TripTime } from './trip-time';
import { mockApi } from './index';

export type RouteLeg =
  | { kind: 'walk' | 'transfer' | 'private'; label: string; duration: number }
  | { kind: TransportMode; line: string; from: string; to: string; boardTime: number; boardAt: string; alightAt: string; minutes: number; stops: number };

// Whole transit itinerary; minor units are agorot. Null/omitted is not a free trip.
export interface RouteFare {
  currency: 'ILS';
  amountMinor: number;
  basis: 'sample' | 'estimate' | 'quoted';
}

export interface PreviewRoute {
  fare?: RouteFare | null;
  id: string;
  recommended: boolean;
  name: string;
  minutes: number;
  line: string;
  nextBusMinutes: number;
  missedBusDelayMinutes: number;
  transferLine?: string;
  walkMinutes: number;
  pickupMinutes: number;
  dropoffMinutes: number;
  departure: number;
  arrival: number;
  departuresAt: string;
  arrivalAt: string;
  legs: RouteLeg[];
  geometry: { path: string; kind: TransportMode | 'walk' }[];
}

export interface RouteRequest {
  schedule?: TripTime;
  origin?: string;
  originId?: string;
  originCoordinates?: [number, number];
  destinationCoordinates?: [number, number];
  pickupMinutes: number;
  dropoff: boolean;
}

const candidates = [
  { id: 'recommended', name: 'Recommended', fareAgorot: 850, duration: 34, line: '51', departure: 6, missed: 8, rail: { kind: 'lightRail', line: 'R1' }, busMinutes: 11, railMinutes: 8 },
  { id: 'fastest', name: 'Fastest', fareAgorot: 1350, duration: 29, line: '66', departure: 3, missed: 11, rail: { kind: 'train', line: 'RE1' }, busMinutes: 9, railMinutes: 8 },
  { id: 'direct', name: 'Direct', fareAgorot: 600, duration: 42, line: '51', departure: 9, missed: 8, rail: undefined, busMinutes: 30, railMinutes: 0 },
] as const;

function buildRoutes(request: RouteRequest): PreviewRoute[] {
  const target = request.schedule?.at ?? currentMinute();
  const pickupMinutes = Math.max(0, request.pickupMinutes);
  const dropoffMinutes = request.dropoff ? 10 : 0;
  return candidates.map((candidate) => {
    const minutes = candidate.duration + pickupMinutes + dropoffMinutes;
    const departure = request.schedule?.mode === 'arrive' ? target - minutes * minute : target;
    const time = (offset: number) => clock(departure + offset * minute);
    const board = candidate.departure + pickupMinutes;
    const alight = board + candidate.busMinutes;
    const transfer = candidate.rail ? candidate.duration - candidate.departure - candidate.busMinutes - candidate.railMinutes - 3 : 0;
    const legs: RouteLeg[] = [];
    if (pickupMinutes) legs.push({ kind: 'private', duration: pickupMinutes, label: `Private ride to transit · ${pickupMinutes} min` });
    legs.push({ kind: 'walk', duration: 4, label: 'Walk · 4 min · 280 m' }, {
      kind: 'bus', line: candidate.line, minutes: candidate.busMinutes, stops: candidate.rail ? 6 : 12,
      from: 'Herzl / Menucha VeNachala', to: candidate.rail ? 'Weizmann Institute' : 'Rehovot Mall',
      boardTime: departure + board * minute, boardAt: time(board), alightAt: time(alight),
    });
    if (candidate.rail) {
      legs.push({ kind: 'transfer', duration: transfer, label: `${transfer} min transfer · Walk to platform` }, {
        kind: candidate.rail.kind, line: candidate.rail.line, minutes: candidate.railMinutes, stops: 3,
        from: 'Rehovot Train Station', to: 'Science Park',
        boardTime: departure + (alight + transfer) * minute, boardAt: time(alight + transfer), alightAt: time(alight + transfer + candidate.railMinutes),
      });
    }
    if (request.dropoff) legs.push({ kind: 'private', duration: dropoffMinutes, label: `Private ride from transit · ${dropoffMinutes} min` });
    legs.push({ kind: 'walk', duration: 3, label: 'Walk · 3 min · 210 m' });
    return {
      departure, arrival: departure + minutes * minute, departuresAt: time(0),
      fare: { currency: 'ILS', amountMinor: candidate.fareAgorot, basis: 'sample' },
      id: candidate.id, recommended: candidate.id === 'recommended', name: candidate.name, minutes, line: candidate.line,
      nextBusMinutes: board, missedBusDelayMinutes: candidate.missed,
      transferLine: candidate.rail?.line, walkMinutes: 4, pickupMinutes, dropoffMinutes, arrivalAt: time(minutes), legs,
      geometry: candidate.rail
        ? [{ kind: 'bus', path: 'M292 69 251 110 197 111 165 150' }, { kind: 'walk', path: 'M165 150 143 172' }, { kind: candidate.rail.kind, path: 'M143 172 88 173 53 216' }]
        : [{ kind: 'bus', path: 'M292 69 251 110 197 111 143 172 53 216' }],
    };
  });
}

// Ordered sample patterns for the planner. The search fixtures cover a different service area.
const busStops = [
  'Kiryat Moshe', 'Central Market', 'Herzl / Menucha VeNachala',
  'Herzl / Binyamin', 'Municipal Library', 'City Hall', 'Herzl / Weizmann', 'Faculty of Agriculture',
  'Weizmann Institute', 'Rehovot Train Station', 'Science Park', 'Mada Street', 'Industrial Park',
  'Bilu Street', 'Rehovot Mall', 'South Terminal',
];
const plannedStops: Record<string, string[]> = {
  '51': busStops,
  '66': [...busStops.slice(0, 9), 'North Gate', 'Science Park'],
  RE1: ['South Terminal', 'Rehovot Train Station', 'North Gate', 'Mada Street', 'Science Park', 'East Terminal'],
  R1: ['Rehovot Center', 'Rehovot Train Station', 'North Campus', 'Mada Street', 'Science Park', 'East Terminal'],
};

export type LineParams = { id: string; routeId?: string; departure?: string; pickup?: string };

export function getLineRide({ id, routeId, departure, pickup }: LineParams) {
  if (!routeId || !departure) return;
  const at = Number(departure);
  const pickupMinutes = Number(pickup ?? 0);
  if (!Number.isSafeInteger(at) || at <= 0 || at > 8e15 || !Number.isInteger(pickupMinutes) || pickupMinutes < 0 || pickupMinutes > 35) return;
  const route = snapshots.get(routeId)?.route ?? buildRoutes({ schedule: { mode: 'depart', at }, pickupMinutes, dropoff: false })
    .find((candidate) => candidate.id === routeId);
  if (!route) return;
  const leg = route.legs.find((item) => 'line' in item && item.line === id);
  if (!leg || !('line' in leg)) return;
  const rail = route.legs.find((item) => isRail(item.kind));
  const transfer = route.legs.find((item) => item.kind === 'transfer');
  const connection = leg.kind === 'bus' && rail && 'line' in rail && transfer && 'duration' in transfer
    ? { line: rail.line, from: rail.from, minutes: transfer.duration, at: rail.boardAt } : undefined;
  const stops = plannedStops[leg.line];
  const board = stops?.indexOf(leg.from) ?? -1;
  const exit = stops?.indexOf(leg.to) ?? -1;
  if (board < 0 || exit - board !== leg.stops) return;
  return { leg, stops, board, exit, connection };
}

type Trip = Awaited<ReturnType<typeof mockApi.planTrip>>;
type SelectedRoute = { trip: Trip; route: PreviewRoute; departuresAt: string };
const snapshots = new Map<string, SelectedRoute>();
let serial = 0;
const session = Date.now().toString(36);

export interface PlanningClient {
  listPreviewRoutes(destinationId: string, request: RouteRequest): Promise<{
    trip: Trip; headlineGeometry: {kind: 'bus'; path: string}[]; routes: PreviewRoute[];
  }>;
  getPreviewRoute(destinationId: string, routeId: string, request: RouteRequest): Promise<SelectedRoute | undefined>;
}

export const planningClient: PlanningClient = {
  async listPreviewRoutes(destinationId, request) {
    const trip = await mockApi.planTrip(destinationId, request);
    if (!request.originId && request.origin?.trim()) trip.origin = request.origin.trim();
    const routes = buildRoutes(request).map(route => {
      route.id = 'it-' + session + '-' + (++serial).toString(36);
      snapshots.set(route.id, { trip, route, departuresAt: route.departuresAt });
      if (snapshots.size > 300) snapshots.delete(snapshots.keys().next().value!);
      return route;
    });
    return { trip, headlineGeometry: [{ kind: 'bus', path: 'M37 207 113 148 227 190 306 82' }], routes };
  },
  async getPreviewRoute(destinationId, routeId, request) {
    const hit = snapshots.get(routeId);
    if (hit) return hit.trip.destination.id === destinationId ? hit : undefined;
    // Compatibility for old preview links only. Expired opaque IDs never silently replan.
    if (!candidates.some(candidate => candidate.id === routeId)) return undefined;
    const preview = await planningClient.listPreviewRoutes(destinationId, request);
    const route = preview.routes[candidates.findIndex(candidate => candidate.id === routeId)];
    return { trip: preview.trip, route, departuresAt: route.departuresAt };
  },
};
export const listPreviewRoutes = planningClient.listPreviewRoutes;
export const getPreviewRoute = planningClient.getPreviewRoute;
