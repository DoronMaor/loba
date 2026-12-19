import { clock, currentMinute, minute, type TripTime } from './trip-time';
import { mockApi } from './index';

export type RouteLeg =
  | { kind: 'walk' | 'transfer' | 'private'; label: string; duration: number }
  | { kind: 'bus' | 'rail'; line: string; from: string; to: string; boardAt: string; alightAt: string; minutes: number; stops: number };

export interface PreviewRoute {
  id: 'recommended' | 'fastest' | 'direct';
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
  geometry: { path: string; kind: 'bus' | 'rail' | 'walk' }[];
}

export interface RouteRequest {
  schedule?: TripTime;
  origin?: string;
  pickupMinutes: number;
  dropoff: boolean;
}

const candidates = [
  { id: 'recommended', name: 'Recommended', duration: 34, line: '51', departure: 6, missed: 8, rail: 'R1', busMinutes: 11, railMinutes: 8 },
  { id: 'fastest', name: 'Fastest', duration: 29, line: '66', departure: 3, missed: 11, rail: 'R1', busMinutes: 9, railMinutes: 8 },
  { id: 'direct', name: 'Direct', duration: 42, line: '51', departure: 9, missed: 8, rail: undefined, busMinutes: 30, railMinutes: 0 },
] as const;

export async function listPreviewRoutes(destinationId: string, request: RouteRequest) {
  const trip = await mockApi.planTrip(destinationId);
  const target = request.schedule?.at ?? currentMinute();
  const pickupMinutes = Math.max(0, request.pickupMinutes);
  const dropoffMinutes = request.dropoff ? 10 : 0;
  const origin = request.origin?.trim() || trip.origin;
  const routes: PreviewRoute[] = candidates.map((candidate) => {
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
      boardAt: time(board), alightAt: time(alight),
    });
    if (candidate.rail) {
      legs.push({ kind: 'transfer', duration: transfer, label: `${transfer} min transfer · Walk to platform` }, {
        kind: 'rail', line: candidate.rail, minutes: candidate.railMinutes, stops: 3,
        from: 'Rehovot Train Station', to: 'Science Park',
        boardAt: time(alight + transfer), alightAt: time(alight + transfer + candidate.railMinutes),
      });
    }
    if (request.dropoff) legs.push({ kind: 'private', duration: dropoffMinutes, label: `Private ride from transit · ${dropoffMinutes} min` });
    legs.push({ kind: 'walk', duration: 3, label: 'Walk · 3 min · 210 m' });
    return {
      departure, arrival: departure + minutes * minute, departuresAt: time(0),
      id: candidate.id, name: candidate.name, minutes, line: candidate.line,
      nextBusMinutes: board, missedBusDelayMinutes: candidate.missed,
      transferLine: candidate.rail, walkMinutes: 4, pickupMinutes, dropoffMinutes, arrivalAt: time(minutes), legs,
      geometry: candidate.rail
        ? [{ kind: 'bus', path: 'M292 69 251 110 197 111 165 150' }, { kind: 'walk', path: 'M165 150 143 172' }, { kind: 'rail', path: 'M143 172 88 173 53 216' }]
        : [{ kind: 'bus', path: 'M292 69 251 110 197 111 143 172 53 216' }],
    };
  });

  return {
    trip: { ...trip, origin },
    headlineGeometry: [{ kind: 'bus' as const, path: 'M37 207 113 148 227 190 306 82' }],
    routes,
  };
}

export async function getPreviewRoute(destinationId: string, routeId: string, request: RouteRequest) {
  const preview = await listPreviewRoutes(destinationId, request);
  const route = preview.routes.find((candidate) => candidate.id === routeId);
  return route && { trip: preview.trip, route, departuresAt: route.departuresAt };
}
