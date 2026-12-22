import { transitApi } from './transit';
import type { TransportMode } from './transport-mode';

export type HomeStation = { id: string; name: string; coordinates: [number, number]; stationMode: TransportMode };
export type HomeSource = 'sample' | 'scheduled' | 'realtime';
type Nearby = { source: HomeSource; stations: HomeStation[] };
export type HomeStopPreview = {
  source: HomeSource; id: string; name: string; number: string; mode: TransportMode;
  departures: { id: string; line: string; destination: string; minutes: number; color: string }[];
};

// Both mobile renderers expose gestures, but not settled bounds to HomeScreen.
// Opt into the existing offline demo area, never send the device location.
// A production adapter needs viewport bounds and canonical stop/departure IDs.
export interface HomeTransitRepository {
  nearby(area: 'sample-area'): Promise<Nearby>;
  preview(stationId: string): Promise<HomeStopPreview | null>;
}

export const homeTransit: HomeTransitRepository = {
  async nearby(_area) {
    return { source: 'sample', stations: transitApi.getHomeStations().map(({id, name, coordinates, stationMode}) => ({id, name, coordinates, stationMode})) };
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
