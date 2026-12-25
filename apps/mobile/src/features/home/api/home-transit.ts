import { backendClient, type StopBounds } from '@/services/api/backend-client';
import { mapBackendStop } from '@/services/transit/transit';
import type { TransportMode } from '@/services/transit/transport-mode';

export type HomeSource = 'static' | 'sample' | 'scheduled' | 'realtime';
export type HomeRailFilter = 'train' | 'rail';
export type HomeStopPreview = {
  source: HomeSource; id: string; name: string; number: string; mode: TransportMode;
  servingLines?: {id:string; from:string; to:string}[];
  boardState?: 'loading'|'unavailable';
  departures: { id: string; line: string; destination: string; minutes: number; color: string }[];
};

export const homeTransit = {
  async nearby(bounds: StopBounds, signal: AbortSignal, railFilter?: HomeRailFilter) {
    const limit = railFilter ? 96 : 48;
    const stops = await backendClient.fetchStops(bounds, limit, true, signal, {includeMode: true, railFilter});
    return {
      stations: stops.map(stop => {
        const station = mapBackendStop(stop);
        return { ...station, stationMode: station.mode };
      }),
    };
  },
};
