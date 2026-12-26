import { useQuery } from '@tanstack/react-query';
import { backendClient } from '@/services/api/backend-client';

export function useScheduledDepartures(
  stopId?: string,
  date?: string,
  active = true,
  routeId?: string,
  directionId?: 0 | 1,
) {
  return useQuery({
    queryKey: ['transit', 'scheduled-departures', stopId, date, routeId, directionId],
    enabled: active && !!stopId,
    staleTime: date ? 5 * 60_000 : 30_000,
    refetchInterval: active && stopId && !date ? 30_000 : false,
    queryFn: ({signal}) => {
      if (!stopId) return Promise.resolve(null);
      return routeId === undefined && directionId === undefined
        ? backendClient.fetchDepartures(stopId, date, signal)
        : backendClient.fetchDepartures(stopId, date, signal, {routeId, directionId});
    },
  });
}
