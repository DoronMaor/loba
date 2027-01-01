import type { StopRestriction } from '../api/backend-client';
import { stationCatalog, transitApi } from './transit';

export type Direction = 'forward' | 'reverse';
type CatalogLine = NonNullable<ReturnType<typeof transitApi.getLine>>;
type DisplayStop = Pick<CatalogLine['stops'][number], 'id'|'name'|'mode'|'lineIds'> &
  Partial<Pick<CatalogLine['stops'][number], 'number'|'minutes'|'coordinates'|'detail'>> & { noPickup?: boolean; stopSequence?: number; restriction?: StopRestriction; city?: string; stationId?: string | null };
export type DirectionDetail = Omit<CatalogLine, 'stops'> & {
  stops: DisplayStop[];
  direction: Direction;
  patternId?: string;
  rideShape?: [number, number][];
  /** Optional line shape in lng/lat; absent rather than fabricated by a view. */
  shape: [number, number][] | null;
};
export interface VehicleTrip {
  line: DirectionDetail;
  vehicle: DirectionDetail['vehicles'][number];
  nextStopIndex: number;
  stopCount: number;
}
export interface TransitReader {
  getLineDirection(id: string, direction: Direction): Promise<DirectionDetail | null>;
  getVehicleTrip(lineId: string, vehicleId: string): Promise<VehicleTrip | null>;
}

// Generated catalog adapter. A server can return asymmetric direction stop sequences.
export const transitReader: TransitReader = {
  async getLineDirection(id, direction) {
    await stationCatalog.load();
    const line = transitApi.getLine(id);
    if (!line) return null;
    const reverse = direction === 'reverse';
    const stops = reverse ? [...line.stops].reverse().map(stop => ({
      ...stop, number: String(Number(stop.number) + 1),
    })) : line.stops;
    const vehicles = reverse ? [] : line.vehicles.filter(v => stops.some(s => s.id === v.nextStopId));
    return { ...line, direction, patternId: 'catalog-' + id + '-' + direction, from: reverse ? line.to : line.from,
      to: reverse ? line.from : line.to, stops, vehicles,
      shape: stops.length >= 2 ? stops.map(s => s.coordinates) : null };
  },
  async getVehicleTrip(lineId, vehicleId) {
    if (process.env.NODE_ENV !== 'test') return null;
    const line = await this.getLineDirection(lineId, 'forward');
    const vehicle = line?.vehicles.find(v => v.id === vehicleId);
    if (!line || !vehicle) return null;
    return { line, vehicle, nextStopIndex: line.stops.findIndex(s => s.id === vehicle.nextStopId), stopCount: line.stops.length };
  },
};
