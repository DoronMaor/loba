import { stationCatalog, transitApi } from '../../../services/transit/transit';
import type { TransportMode } from '../../../services/transit/transport-mode';

export type HomeStation = { id: string; name: string; coordinates: [number, number]; stationMode: TransportMode };
export type HomeSource = 'sample' | 'scheduled' | 'realtime';
type Nearby = { source: HomeSource; expiresAt: number; stations: HomeStation[] };
export type HomeStopPreview = {
  source: HomeSource; id: string; name: string; number: string; mode: TransportMode;
  servingLines?: {id:string; from:string; to:string}[];
  boardState?: 'loading'|'unavailable';
  departures: { id: string; line: string; destination: string; minutes: number; color: string }[];
};

// Both mobile renderers expose gestures, but not settled bounds to HomeScreen.
// Opt into the existing offline demo area, never send the device location.
// A production adapter needs viewport bounds and canonical stop/departure IDs.
export interface HomeTransitRepository {
  nearby(area: 'sample-area'): Promise<Nearby>;
  cachedPreview(stationId:string): HomeStopPreview | undefined;
  preview(stationId: string): Promise<HomeStopPreview | null>;
}

export const homeTransit: HomeTransitRepository = {
  async nearby(_area) {
    const catalog=await stationCatalog.load();
    return {source:'sample', expiresAt:catalog.expiresAt, stations:catalog.data.markers};
  },
  cachedPreview(stationId) {
    const snapshot=stationCatalog.peek();
    const s=snapshot?.byStop.get(stationId);
    if(!snapshot || !s)return;
    return {source:'sample',id:s.id,name:s.name,number:s.number,mode:s.mode,departures:[],
      servingLines:s.lineIds.flatMap(id=>{const line=snapshot.byLine.get(id);return line?[{id,from:line.from,to:line.to}]:[];})};
  },
  async preview(stationId) {
    const stop = transitApi.getStationPreview(stationId);
    if (!stop) return null;
    const occurrences = new Map<string, number>();
    const departures = stop.departures.map(departure => {
      // The demo timetable is static. Do not use a countdown or a list-wide index as identity.
      const key = JSON.stringify([stationId, departure.line, departure.destination]);
      const occurrence = occurrences.get(key) ?? 0;
      occurrences.set(key, occurrence + 1);
      return { ...departure, id: 'sample:' + key + ':' + occurrence };
    });
    return { ...stop, departures, source: 'sample' };
  },
};
