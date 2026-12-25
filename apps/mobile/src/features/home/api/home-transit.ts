import { backendClient, type StopBounds } from '@/services/api/backend-client';
import { mapBackendStop } from '@/services/transit/transit';
import type { TransportMode } from '@/services/transit/transport-mode';

export type HomeSource = 'static' | 'sample' | 'scheduled' | 'realtime';
export type HomeStopPreview = {
  source: HomeSource; id: string; name: string; number: string; mode: TransportMode;
  servingLines?: {id:string; from:string; to:string}[];
  boardState?: 'loading'|'unavailable';
  departures: { id: string; line: string; destination: string; minutes: number; color: string }[];
};

export const homeTransit = {
  async nearby(bounds: StopBounds, signal: AbortSignal) {
    const {stops, clusters} = await backendClient.fetchStopMap(bounds, signal);
    return {
      stations: stops.map(stop => {
        const station = mapBackendStop(stop);
        return { ...station, stationMode: station.mode };
      }),
      clusters: clusters.map(cluster => ({
        id: 'stop-cluster:' + cluster.id,
        name: String(cluster.count),
        coordinates: [cluster.lon, cluster.lat] as [number, number],
        clusterCount: cluster.count,
      })),
    };
  },
};
