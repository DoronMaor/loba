import { planningClient, type LineParams } from '../planning/planning';
import { transitReader, type Direction, type DirectionDetail } from './transit-reader';
import type { TransitDeparture } from './transit';
import { transportColors } from './transport-mode';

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
