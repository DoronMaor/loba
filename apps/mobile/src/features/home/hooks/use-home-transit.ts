import { useScheduledDepartures } from '@/features/transit/hooks/use-scheduled-departures';
import { colors } from '@/theme/index';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { StopBounds } from '@/services/api/backend-client';
import { homeTransit, type HomeRailFilter, type HomeStopPreview } from '@/features/home/api/home-transit';
import { catalogTTL } from '@/services/transit/station-catalog-cache';
import { homeStationPrefetchZoom } from '../lib/home-map-tuning';

export function roundBounds(bounds: StopBounds | undefined): StopBounds | undefined {
  if (!bounds || bounds.length !== 4 || !bounds.every(Number.isFinite)) return;
  const [west, south, east, north] = bounds;
  if (west >= east || south >= north) return;
  // Reuse queries across small camera moves and send only rounded map bounds.
  const span = Math.max(east - west, north - south);
  const cellsPerDegree = 50 * 2 ** Math.max(0, Math.min(20, Math.ceil(Math.log2(0.08 / span))));
  return [
    Math.max(-180, Math.floor(west * cellsPerDegree) / cellsPerDegree),
    Math.max(-90, Math.floor(south * cellsPerDegree) / cellsPerDegree),
    Math.min(180, Math.ceil(east * cellsPerDegree) / cellsPerDegree),
    Math.min(90, Math.ceil(north * cellsPerDegree) / cellsPerDegree),
  ];
}

export function railFilterForZoom(zoom: number): HomeRailFilter | undefined {
  if (zoom >= homeStationPrefetchZoom.bus) return undefined;
  return zoom >= homeStationPrefetchZoom.lightRail ? 'rail' : 'train';
}

export function homeTransitQueryKey(bounds: StopBounds | undefined, scope?: string, railFilter?: HomeRailFilter) {
  return ['home-transit', 'nearby', bounds, scope, railFilter] as const;
}

function canKeepMarkers(previous: StopBounds, next: StopBounds) {
  const [west, south, east, north] = previous;
  return west < next[2] && east > next[0] && south < next[3] && north > next[1];
}

type Nearby = Awaited<ReturnType<typeof homeTransit.nearby>>;

export function useHomeTransit(
  viewport?: {bounds: StopBounds; zoom: number; scope?: string}, selectedId?: string, active = true, focused = true,
) {
  const zoom = viewport?.zoom;
  const scope = viewport?.scope;
  const detailed = zoom !== undefined && zoom >= homeStationPrefetchZoom.bus;
  const railFilter: HomeRailFilter | undefined = zoom !== undefined ? railFilterForZoom(zoom) : undefined;
  const rounded = zoom !== undefined && zoom >= homeStationPrefetchZoom.train ? roundBounds(viewport?.bounds) : undefined;
  const [west, south, east, north] = rounded ?? [];
  const [settled, setSettled] = useState<{bounds: StopBounds; scope?: string; railFilter?: HomeRailFilter}>();
  const [loaded, setLoaded] = useState<{stations: Nearby['stations']; scope?: string; detailBounds?: StopBounds}>({stations: []});
  useEffect(() => {
    if (west === undefined || south === undefined || east === undefined || north === undefined) {
      setSettled(undefined);
      return;
    }
    if (!active) return;

    // Coalesce viewport samples that arrive close together.
    const timer = setTimeout(() => setSettled({bounds: [west, south, east, north], scope, railFilter}), 150);
    return () => clearTimeout(timer);
  }, [west, south, east, north, active, scope, railFilter]);

  const bounds = rounded && settled?.scope === scope && settled?.railFilter === railFilter ? settled?.bounds : undefined;
  const queryKey = homeTransitQueryKey(bounds, scope, railFilter);
  const query = useQuery<Nearby | null, Error, Nearby | null, typeof queryKey>({
    queryKey,
    enabled: active && !!bounds,
    staleTime: catalogTTL,
    placeholderData: (previous, previousQuery) => {
      const previousBounds = previousQuery?.queryKey[2];
      return bounds && previousBounds && previousQuery.queryKey[3] === scope && previousQuery.queryKey[4] === railFilter
        && canKeepMarkers(previousBounds, bounds) ? previous : undefined;
    },
    queryFn: ({signal}) => bounds ? homeTransit.nearby(bounds, signal, railFilter) : Promise.resolve(null),
  });
  const requested = bounds && rounded && canKeepMarkers(bounds, rounded) ? query.data ?? undefined : undefined;
  const hasViewport = !!viewport;
  useEffect(() => {
    if (!hasViewport) return;
    const fetched = focused && !query.isPlaceholderData ? requested?.stations : undefined;
    setLoaded(previous => {
      if (!fetched) return previous.scope === scope ? previous : {scope, stations: []};
      const stations = new Map(previous.scope === scope ? previous.stations.map(stop => [stop.id, stop]) : []);
      for (const stop of fetched) stations.set(stop.id, stop);
      const detailBounds = detailed ? bounds : previous.scope === scope ? previous.detailBounds : undefined;
      return {scope, stations: Array.from(stations.values()), detailBounds};
    });
  }, [bounds, detailed, focused, hasViewport, query.isPlaceholderData, requested, scope]);

  const visibleBounds = viewport?.bounds;
  useEffect(() => {
    if (focused || !visibleBounds) return;
    setLoaded(previous => {
      if (previous.scope !== scope || !previous.stations.length) return previous;
      // At overview zoom, retain only the last detailed neighborhood still in view.
      const area = detailed ? visibleBounds : previous.detailBounds ?? visibleBounds;
      const west = Math.max(area[0], visibleBounds[0]);
      const south = Math.max(area[1], visibleBounds[1]);
      const east = Math.min(area[2], visibleBounds[2]);
      const north = Math.min(area[3], visibleBounds[3]);
      const stations = previous.stations.filter(({coordinates: [lon, lat]}) =>
        lon >= west && lon <= east && lat >= south && lat <= north,
      );
      return stations.length === previous.stations.length ? previous : {...previous, stations};
    });
  }, [detailed, focused, scope, visibleBounds]);
  const nearby = useMemo<Nearby | undefined>(() => {
    if (!hasViewport) return;
    if (loaded.scope === scope && loaded.stations.length) return {stations: loaded.stations};
    return focused ? requested : undefined;
  }, [focused, hasViewport, loaded, requested, scope]);
  const station = useMemo(() => nearby?.stations.find(stop => stop.id === selectedId), [nearby, selectedId]);
  const board = useScheduledDepartures(station?.id, undefined, active);
  const available = board.data?.status === 'available' && !board.isError;
  const preview = useMemo<HomeStopPreview | undefined>(() => {
    if (!station) return undefined;
    const departures = available ? (board.data?.departures ?? []).slice(0, 3).map(departure => ({
      id: JSON.stringify([departure.tripId, departure.stopId, departure.stopSequence, departure.departureAt]),
      line: departure.line,
      destination: departure.destination,
      minutes: Math.max(0, Math.ceil((Date.parse(departure.departureAt) - board.dataUpdatedAt) / 60_000)),
      color: colors.bus,
    })) : [];
    const mode = board.data?.departures[0]?.mode;
    return {
      source: available ? 'scheduled' : 'static',
      id: station.id,
      name: station.name,
      number: station.number,
      mode: mode === 'rail' ? 'train' : mode === 'light_rail' ? 'lightRail' : station.mode,
      boardState: available ? undefined : board.isPending ? 'loading' : 'unavailable',
      departures,
    };
  }, [available, board.data, board.dataUpdatedAt, board.isPending, station]);
  return { nearby, station, preview, failed: !!bounds && query.isError, retry: query.refetch };
}
