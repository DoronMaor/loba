import { lineLabels } from './passenger-label';
import { planningClient, type LineParams } from '../planning/planning';
import { transitReader, type Direction, type DirectionDetail } from './transit-reader';
import type { TransitDeparture } from './transit';
import { mapBackendMode, transportColors } from './transport-mode';
import { validPoint } from '@/lib/geo/geo-point';
import type { BackendLine, backendClient } from '../api/backend-client';

export type LineService = {
  line: DirectionDetail;
  highlight?: { board: number; exit: number; boardAt: string; alightAt: string };
  passages?: Record<string, TransitDeparture[]>;
  missingContext?: boolean;
};

// Resolve the service before rendering any tab. Public line numbers can repeat.
export async function getLineService(params: LineParams, direction: Direction): Promise<LineService | null> {
  const ctx = params.routeId ? await planningClient.getLineContext(params) : undefined;
  if (!ctx) {
    const line = await transitReader.getLineDirection(params.id, direction);
    return line ? { line, missingContext: !!params.routeId } : null;
  }
  const forward = ctx.directionId === direction;
  const ordered = forward ? ctx.stops : [...ctx.stops].reverse();
  const mode = ctx.leg.kind;
  const stops = ordered.map(s => ({
    id: s.occurrenceId, name: s.name, coordinates: s.coordinates,
    stationId: s.catalogStationId ?? null, mode, lineIds: [ctx.lineId],
  }));
  const highlight = forward ? {board: ctx.board, exit: ctx.exit, boardAt: ctx.leg.boardAt, alightAt: ctx.leg.alightAt} : undefined;
  // The generated planner knows this boarding time; it has no live vehicle feed.
  const passages: Record<string, TransitDeparture[]> = {};
  if (highlight && stops[ctx.board]) passages[stops[ctx.board].id] = [{
    line: ctx.lineId, time: ctx.leg.boardAt, expected: ctx.leg.boardAt, status: 'Scheduled',
  }];
  const coords = stops.flatMap(s => s.coordinates ? [s.coordinates] : []);
  return { line: { kind: 'lines', id: ctx.lineId, mode, color: transportColors[mode],
    direction, patternId: ctx.patternId, from: stops[0]?.name ?? '', to: stops.at(-1)?.name ?? '',
    operator: '', rideShape: highlight && coords.length === stops.length ? coords.slice(ctx.board,ctx.exit + 1) : undefined, stops, vehicles: [], schedule: [], shape: coords.length >= 2 && coords.length === stops.length ? coords : null,
  }, passages, highlight };
}

type GtfsDirections = Awaited<ReturnType<typeof backendClient.fetchLineStops>>;

export type PlannedRide = {
  fromStopId: string; toStopId: string; boardAt: string; alightAt: string; stopCount?: number;
};

function findRide(directions: GtfsDirections, ride: PlannedRide) {
  const matches: { index: number; board: number; exit: number }[] = [];
  for (const [index, { stops }] of directions.entries()) {
    for (const [board, stop] of stops.entries()) {
      if (stop.id !== ride.fromStopId) continue;
      for (let exit = board + 1; exit < stops.length; exit++) {
        if (stops[exit].id === ride.toStopId) matches.push({ index, board, exit });
      }
    }
  }
  if (matches.length === 1) return matches[0];
  const exact = matches.filter(m => m.exit - m.board === ride.stopCount);
  return exact.length === 1 ? exact[0] : undefined;
}

type Point = [number, number];

// Project onto the published polyline, including stops between shape vertices.
function project(shape: Point[], [lon, lat]: Point) {
  const scale = Math.cos(lat * Math.PI / 180);
  let distance = Infinity;
  let position = 0;
  let point = shape[0];
  for (let i = 1; i < shape.length; i++) {
    const [x, y] = shape[i - 1];
    const dx = (shape[i][0] - x) * scale, dy = shape[i][1] - y;
    const px = (lon - x) * scale, py = lat - y;
    const fraction = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
    const error = (px - fraction * dx) ** 2 + (py - fraction * dy) ** 2;
    if (error < distance) {
      distance = error;
      position = i - 1 + fraction;
      point = [x + fraction * (shape[i][0] - x), y + fraction * dy];
    }
  }
  return { position, point };
}

function rideGeometry(shape: Point[], start: Point, end: Point) {
  const a = project(shape, start), b = project(shape, end);
  if (a.position >= b.position) return undefined;
  return [a.point, ...shape.slice(Math.floor(a.position) + 1, Math.ceil(b.position)), b.point];
}

export function gtfsLineService(metadata: BackendLine, directions: GtfsDirections, direction: Direction, ride?: PlannedRide): LineService {
  const mode = mapBackendMode(metadata.mode);
  const match = ride && findRide(directions, ride);
  const initial = match?.index ?? 0;
  const index = direction === 'reverse' && directions.length > 1 ? (initial === 0 ? 1 : 0) : initial;
  const selected = directions[index];
  const labels = lineLabels(metadata);
  const useLabels = selected?.id === metadata.directionId || (metadata.directionId == null && index === 0);
  const highlight = ride && match && index === match.index
    ? { board: match.board, exit: match.exit, boardAt: ride.boardAt, alightAt: ride.alightAt } : undefined;
  const stops = (selected?.stops ?? []).map((stop, index) => ({
    id: stop.id + ':' + index, stationId: stop.id, stopSequence: stop.stopSequence, name: stop.name, number: stop.code, city: stop.city?.trim(), restriction: stop.restriction,
    noPickup: stop.noPickup || stop.restriction === 'dropoff_only' || stop.restriction === 'no_service',
    coordinates: [stop.lon, stop.lat] as [number, number], mode, lineIds: [metadata.id],
  }));
  const shape = selected?.shape && selected.shape.length >= 2 && selected.shape.every(validPoint) ? selected.shape : null;
  const rideShape = shape && highlight
    ? rideGeometry(shape, stops[highlight.board].coordinates, stops[highlight.exit].coordinates) : undefined;
  return { highlight, missingContext: !!ride && !match, line: {
    kind: 'lines', id: metadata.id, mode, color: transportColors[mode], operator: '',
    direction: index === 0 ? 'forward' : 'reverse', from: (useLabels && labels.origin) || stops[0]?.name || metadata.shortName,
    to: (useLabels && labels.destination) || stops.at(-1)?.name || labels.title,
    stops, vehicles: [], schedule: [],
    shape, rideShape,
  }};
}
