import { useScheduledDepartures } from '@/features/transit/hooks/use-scheduled-departures';
import { colors } from '@/theme/index';
import { useDeferredValue, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { StopBounds } from '@/services/api/backend-client';
import { homeTransit, type HomeStopPreview } from '@/features/home/api/home-transit';
import { catalogTTL } from '@/services/transit/station-catalog-cache';

function roundBounds(bounds: StopBounds | undefined): StopBounds | undefined {
  if (!bounds || bounds.length !== 4 || !bounds.every(Number.isFinite)) return;
  const [west, south, east, north] = bounds;
  if (west >= east || south >= north) return;
  // Reuse queries across small camera moves and send only rounded map bounds.
  const cellsPerDegree = 50;
  return [
    Math.max(-180, Math.floor(west * cellsPerDegree) / cellsPerDegree),
    Math.max(-90, Math.floor(south * cellsPerDegree) / cellsPerDegree),
    Math.min(180, Math.ceil(east * cellsPerDegree) / cellsPerDegree),
    Math.min(90, Math.ceil(north * cellsPerDegree) / cellsPerDegree),
  ];
}

export function useHomeTransit(viewport?: StopBounds, selectedId?: string, active = true) {
  const rounded = roundBounds(viewport);
  const [west, south, east, north] = rounded ?? [];
  const [settled, setSettled] = useState<StopBounds>();
  useEffect(() => {
    if (west === undefined || south === undefined || east === undefined || north === undefined) {
      setSettled(undefined);
      return;
    }
    if (!active) return;

    // Coalesce rapid camera settles before replacing the native source.
    const timer = setTimeout(() => setSettled([west, south, east, north]), 150);
    return () => clearTimeout(timer);
  }, [west, south, east, north, active]);

  const bounds = rounded && settled;
  const query = useQuery({
    queryKey: ['home-transit', 'nearby', bounds],
    enabled: active && !!bounds,
    staleTime: catalogTTL,
    queryFn: ({signal}) => bounds ? homeTransit.nearby(bounds, signal) : Promise.resolve(null),
  });
  const deferred = useDeferredValue(query.data);
  const nearby = bounds ? deferred ?? undefined : undefined;
  const station = nearby?.stations.find(stop => stop.id === selectedId);
  const board = useScheduledDepartures(station?.id, undefined, active);
  const available = board.data?.status === 'available' && !board.isError;
  const departures = available ? (board.data?.departures ?? []).slice(0, 3).map(departure => ({
    id: JSON.stringify([departure.tripId, departure.stopId, departure.stopSequence, departure.departureAt]),
    line: departure.line,
    destination: departure.destination,
    minutes: Math.max(0, Math.ceil((Date.parse(departure.departureAt) - board.dataUpdatedAt) / 60_000)),
    color: colors.bus,
  })) : [];
  const mode = board.data?.departures[0]?.mode;
  const preview: HomeStopPreview | undefined = station && {
    source: available ? 'scheduled' : 'static',
    id: station.id,
    name: station.name,
    number: station.number,
    mode: mode === 'rail' ? 'train' : mode === 'light_rail' ? 'lightRail' : station.mode,
    boardState: available ? undefined : board.isPending ? 'loading' : 'unavailable',
    departures,
  };
  return { nearby, station, preview, failed: !!bounds && query.isError, retry: query.refetch };
}
