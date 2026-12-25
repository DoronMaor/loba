import { useQuery } from '@tanstack/react-query';
import { backendClient } from '@/services/api/backend-client';

export function useScheduledDepartures(stopId?: string, date?: string, active = true) {
  return useQuery({
    queryKey: ['transit', 'scheduled-departures', stopId, date],
    enabled: active && !!stopId,
    staleTime: date ? 5 * 60_000 : 30_000,
    refetchInterval: active && stopId && !date ? 30_000 : false,
    queryFn: ({signal}) => stopId ? backendClient.fetchDepartures(stopId, date, signal) : Promise.resolve(null),
  });
}
