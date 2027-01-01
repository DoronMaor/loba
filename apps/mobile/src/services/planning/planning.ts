import { rehovotStopCoords } from '../demo/mock-stop-coordinates';
import { mapBackendMode, type TransportMode } from '@/services/transit/transport-mode';
import { clock, currentMinute, minute, type TripTime } from '../../lib/time/trip-time';
import { backendClient, type BackendItinerary } from '../api/backend-client';
import { mockApi } from '../demo/mock-api';
import { placesClient } from '../places/places-client';
import { validPoint } from '@/lib/geo/geo-point';
import type { Trip } from '@/entities/trip';

export type RouteLeg =
  | { kind: 'walk' | 'transfer' | 'private'; label: string; duration: number }
  | { kind: TransportMode; legId: string; headsign?: string; gtfsRouteId?: string; fromStopId?: string; toStopId?: string; patternId?: string; directionId?: string; boardSequence?: number; exitSequence?: number; line: string; from: string; to: string; boardTime: number; boardAt: string; alightAt: string; minutes: number; stops?: number };

// Whole transit itinerary; minor units are agorot. Null/omitted is not a free trip.
export interface RouteFare {
  currency: 'ILS';
  amountMinor: number;
  basis: 'sample' | 'estimate' | 'quoted';
}

export interface PreviewRoute {
  fare?: RouteFare | null;
  source?: string;
  id: string;
  recommended: boolean;
  name: string;
  minutes: number;
  line: string;
  nextBusMinutes: number;
  missedBusDelayMinutes?: number;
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
      kind: 'bus', legId: 'transit-1', patternId: patternKey(candidate.line), directionId: 'forward', boardSequence: 2, exitSequence: candidate.rail ? 8 : 14, line: candidate.line, minutes: candidate.busMinutes, stops: candidate.rail ? 6 : 12,
      from: 'Herzl / Menucha VeNachala', to: candidate.rail ? 'Weizmann Institute' : 'Rehovot Mall',
      boardTime: departure + board * minute, boardAt: time(board), alightAt: time(alight),
    });
    if (candidate.rail) {
      legs.push({ kind: 'transfer', duration: transfer, label: `${transfer} min transfer · Walk to platform` }, {
        kind: candidate.rail.kind, legId: 'transit-2', patternId: patternKey(candidate.rail.line), directionId: 'forward', boardSequence: 1, exitSequence: 4, line: candidate.rail.line, minutes: candidate.railMinutes, stops: 3,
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

function patternKey(line: string) { return 'preview-' + line + '-outbound'; }

export interface PlannedStopOccurrence {
  occurrenceId: string; stopId: string; sequence: number; name: string;
  catalogStationId?: string; coordinates?: [number, number];
}
export interface PlannedLineContext {
  lineId: string; patternId: string; directionId: string;
  leg: Extract<RouteLeg, { line: string }>;
  stops: PlannedStopOccurrence[]; board: number; exit: number;
  connection?: { line: string; from: string; minutes: number; at: string };
  geometry?: [number, number][];
}
export type LineParams = { id: string; routeId?: string; legId?: string; departure?: string; pickup?: string };

function resolveLineContext({ id, routeId, legId, departure, pickup }: LineParams): PlannedLineContext | undefined {
  if (!routeId) return;
  let route = snapshots.get(routeId)?.route;
  // Old demo links only. Never rebuild an expired or unknown quote.
  if (route?.source) return;
  if (!route) {
    if (process.env.NODE_ENV !== 'test' || legId || !departure || !candidates.some(candidate => candidate.id === routeId)) return;
    const at = Number(departure), pickupMinutes = Number(pickup ?? 0);
    if (!Number.isSafeInteger(at) || at <= 0 || at > 8e15 || !Number.isInteger(pickupMinutes) || pickupMinutes < 0 || pickupMinutes > 35) return;
    route = buildRoutes({ schedule: { mode: 'depart', at }, pickupMinutes, dropoff: false }).find(candidate => candidate.id === routeId);
  }
  if (!route) return;
  const matches = route.legs.filter((l): l is PlannedLineContext['leg'] => 'line' in l && l.line === id && (legId === undefined || l.legId === legId));
  if (matches.length !== 1) return;
  const leg = matches[0], names = plannedStops[id];
  if (!names || !leg.patternId || leg.patternId !== patternKey(id) || leg.directionId !== 'forward') return;
  // These are provider-local identities, not catalog station IDs. Never mix stop
  // lists or geometry with the similarly numbered line in another service area.
  const stops = names.map((name, sequence) => ({
    occurrenceId: leg.patternId + ':' + sequence, stopId: 'demo-stop-' + id + '-' + sequence,
    sequence, name, coordinates: rehovotStopCoords[name],
  }));
  const board = leg.boardSequence, exit = leg.exitSequence;
  if (board === undefined || exit === undefined || !stops[board] || !stops[exit] || exit <= board) return;
  const index = route.legs.indexOf(leg), transfer = route.legs[index + 1], onward = route.legs[index + 2];
  const connection = transfer?.kind === 'transfer' && onward && 'line' in onward
    ? { line: onward.line, from: onward.from, minutes: transfer.duration, at: onward.boardAt } : undefined;
  return { lineId: id, patternId: leg.patternId, directionId: leg.directionId, stops, leg, board, exit, connection };
}

// Compatibility adapter for consumers of the old string-only stop list.
export function getLineRide(params: LineParams) {
  const context = resolveLineContext(params);
  return context && { ...context, stops: context.stops.map(stop => stop.name) };
}

type SelectedRoute = { trip: Trip; route: PreviewRoute; departuresAt: string };
const snapshots = new Map<string, SelectedRoute>();
let serial = 0;
const session = Date.now().toString(36);

// Fast path for a quote the comparison just fetched. Never synthesize an
// itinerary from the label, and never return another destination's quote.
export function readCachedPreviewRoute(destinationId: string, routeId: string): SelectedRoute | undefined {
  const cached = snapshots.get(routeId);
  return cached?.trip.destination.id === destinationId ? cached : undefined;
}

export interface PlanningClient {
  getLineContext(params: LineParams): Promise<PlannedLineContext | undefined>;
  listPreviewRoutes(destinationId: string, request: RouteRequest): Promise<{
    trip: Trip; headlineGeometry: {kind: 'bus'; path: string}[]; routes: PreviewRoute[];
  }>;
  getPreviewRoute(destinationId: string, routeId: string, request: RouteRequest): Promise<SelectedRoute | undefined>;
}

function mapBackendItinerary(it: BackendItinerary, index: number, source: string): PreviewRoute {
  const legs: RouteLeg[] = [];
  let walkMinutes = 0;
  let nextBusMinutes = 0;
  let primaryLine = '';
  let transferLine: string | undefined;
  const departure = Date.parse(it.legs[0]?.estimatedStart ?? '');
  const arrival = Date.parse(it.legs.at(-1)?.estimatedEnd ?? '');
  if (!Number.isFinite(departure) || !Number.isFinite(arrival)) throw new Error('Itinerary times are unavailable');

  for (const [index, leg] of it.legs.entries()) {
    const start = Date.parse(leg.estimatedStart);
    const end = Date.parse(leg.estimatedEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error('Itinerary leg times are unavailable');
    const duration = Math.round(Math.max(0, end - start) / minute);
    if (leg.mode === 'walk' || leg.mode === 'transfer' || leg.mode === 'private') {
      if (leg.mode === 'walk') walkMinutes += duration;
      const meters = Math.round(leg.walkDistanceMeters ?? 0);
      const distance = meters > 0 && Number.isFinite(meters) ? ` · ${meters} m` : '';
      const action = leg.mode === 'walk' ? 'Walk' : leg.mode === 'transfer' ? 'Transfer' : 'Private ride';
      legs.push({kind: leg.mode, duration, label: `${action} · ${duration} min${distance}`});
      continue;
    }
    const line = leg.routeShortName?.trim() || leg.routeId;
    if (!['bus', 'rail', 'light_rail'].includes(leg.mode) || !line) {
      throw new Error('Itinerary service is unavailable');
    }
    if (!primaryLine) {
      primaryLine = line;
      nextBusMinutes = Math.round(Math.max(0, start - departure) / minute);
    } else if (!transferLine) transferLine = line;
    legs.push({
      kind: mapBackendMode(leg.mode), line, legId: String(index), gtfsRouteId: leg.routeId, headsign: leg.headsign,
      fromStopId: leg.fromStopId, toStopId: leg.toStopId,
      from: leg.fromStopName ?? '', to: leg.toStopName ?? '',
      ...(leg.stopCount != null && { stops: leg.stopCount }),
      boardTime: start, boardAt: clock(start), alightAt: clock(end), minutes: duration,
    });
  }

  const transitLegs = legs.filter((leg): leg is Extract<RouteLeg, { line: string }> => 'line' in leg);
  const geometry: PreviewRoute['geometry'] = source !== 'simulated' ? [] :
    transitLegs.length >= 2
      ? [{ kind: transitLegs[0].kind, path: 'M292 69 251 110 197 111 165 150' }, { kind: 'walk', path: 'M165 150 143 172' }, { kind: transitLegs[1].kind, path: 'M143 172 88 173 53 216' }]
      : transitLegs.length === 1
        ? [{ kind: transitLegs[0].kind, path: 'M292 69 251 110 197 111 143 172 53 216' }]
        : [{ kind: 'walk', path: 'M292 69 220 120 143 172 53 216' }];

  return {
    id: it.id, source, recommended: index === 0,
    name: it.tradeoffLabel === 'fastest' ? 'Fastest' : it.tradeoffLabel === 'fewer_transfers' ? 'Direct' : 'Recommended',
    minutes: Math.round(it.totalSeconds / 60), line: primaryLine, nextBusMinutes,
    transferLine, walkMinutes, pickupMinutes: 0, dropoffMinutes: 0,
    departure, arrival, departuresAt: clock(departure), arrivalAt: clock(arrival),
    fare: it.fare?.currency === 'ILS' ? {currency: 'ILS', amountMinor: it.fare.amountMinor, basis: it.fare.basis} : undefined,
    legs, geometry,
  };
}

async function routeEndpoints(destinationId: string, request: RouteRequest) {
  let destination = placesClient.getMapPlace(destinationId);
  if (!destination && destinationId.startsWith('gtfs-stop:')) {
    const stop = await backendClient.fetchStop(destinationId.slice('gtfs-stop:'.length));
    if (stop) destination = {id: destinationId, name: stop.name, detail: stop.code ?? '', coordinates: [stop.lon, stop.lat]};
  }
  if (!destination) throw new Error('Destination is unavailable');
  const originPlace = request.originId && request.originId !== 'current-location'
    ? placesClient.getMapPlace(request.originId) : placesClient.getCurrentLocation();
  return {destination, originPlace, origin: originPlace?.name ?? request.origin ?? ''};
}

function storeQuote(trip: Trip, route: PreviewRoute) {
  const quote = {trip, route, departuresAt: route.departuresAt};
  snapshots.set(route.id, quote);
  if (snapshots.size > 300) snapshots.delete(snapshots.keys().next().value!);
  return quote;
}

const testFixtures = () => process.env.NODE_ENV === 'test' && !process.env.EXPO_PUBLIC_LOBA_API_URL;
export const planningClient: PlanningClient = {
  async getLineContext(params) { return resolveLineContext(params); },
  async listPreviewRoutes(destinationId, request) {
    if (testFixtures()) {
      const trip = await mockApi.planTrip(destinationId, request);
      if ([trip.destination.id, trip.originPlace?.id].some(id => id?.startsWith('pin-'))) return {trip, headlineGeometry: [], routes: []};
      if (!request.originId && request.origin?.trim()) trip.origin = request.origin.trim();
      const routes = buildRoutes(request).map(route => {
        route.id = 'it-' + session + '-' + (++serial).toString(36);
        return storeQuote(trip, route).route;
      });
      return {trip, headlineGeometry: [], routes};
    }
    const endpoints = await routeEndpoints(destinationId, request);
    const origin = request.originCoordinates ?? endpoints.originPlace?.coordinates;
    const destination = request.destinationCoordinates ?? endpoints.destination.coordinates;
    if (!validPoint(origin) || !validPoint(destination)) throw new Error('Route endpoints are unavailable');
    const planned = await backendClient.planRoutes({
      originLat: origin[1], originLon: origin[0], destinationLat: destination[1], destinationLon: destination[0],
      departAt: request.schedule?.mode === 'depart' ? new Date(request.schedule.at).toISOString() : undefined,
      arriveBy: request.schedule?.mode === 'arrive' ? new Date(request.schedule.at).toISOString() : undefined,
      buildingExitSeconds: request.pickupMinutes * 60, destinationAccessSeconds: request.dropoff ? 600 : 0,
    });
    if (!planned) throw new Error('Route planning unavailable');
    const routes = planned.itineraries.map((it, index) => mapBackendItinerary(it, index, it.source ?? planned.source));
    const trip: Trip = {...endpoints, id: routes[0]?.id ?? destinationId, minutes: routes[0]?.minutes ?? 0, line: routes[0]?.line ?? '', stops: []};
    for (const route of routes) storeQuote(trip, route);
    return {trip, headlineGeometry: [], routes};
  },
  async getPreviewRoute(destinationId, routeId, request) {
    const hit = snapshots.get(routeId);
    if (hit) return readCachedPreviewRoute(destinationId, routeId);
    if (testFixtures() && candidates.some(candidate => candidate.id === routeId)) {
      const preview = await planningClient.listPreviewRoutes(destinationId, request);
      const route = preview.routes[candidates.findIndex(candidate => candidate.id === routeId)];
      return {trip: preview.trip, route, departuresAt: route.departuresAt};
    }
    if (!routeId.startsWith('it-')) return;
    const remote = await backendClient.getItinerary(routeId);
    if (!remote) return;
    const endpoints = await routeEndpoints(destinationId, request);
    const route = mapBackendItinerary(remote, 0, remote.source ?? 'unavailable');
    return storeQuote({...endpoints, id: route.id, minutes: route.minutes, line: route.line, stops: []}, route);
  },
};
export const listPreviewRoutes = planningClient.listPreviewRoutes;
export const getPreviewRoute = planningClient.getPreviewRoute;
