import { CloseButton } from '@/components/ui/close-button';
import { stationOccurrence, stopIndexById } from '../lib/stop-index';
import { AtlasAction, atlasCopy as t } from '@/components/ui/fold-atlas';
import { GhostMapDetail } from '@/components/ui/ghost-loader';
import { playHaptic } from '@/components/ui/selection-feedback';
import { useFavorite } from '@/features/profile/hooks/use-rider-profile';
import { typeSize } from '@/theme/typography';
import { ServiceBadge } from '@/components/transit/service-badge';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, router } from 'expo-router';
import { AppState, BackHandler, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { getForegroundPermissionsAsync, getLastKnownPositionAsync } from 'expo-location';
import { AppText as Text } from '@/components/ui/app-text';
import { useTransitSheet } from '../hooks/use-transit-sheet';
import { TransitMapScreen } from './transit-map-screen';
import { distanceMeters } from '@/features/home/lib/location-motion';
import { useTransitDetail, type LineDetailParams } from '../hooks/transit-detail-context';
import { Screen } from '@/components/ui/screen';
import { Icon } from '@/components/icons/icon';
import { radii, spacing, themedStyles } from '@/theme/index';
import { useMapOrientation } from '@/features/home/components/map-orientation-button';
import { LineMap, type LineMapCamera } from '../components/line-map';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { stopTimeline, type TimelineItem } from '../lib/stop-timeline';
import { StopSection, LineStopRow } from '../components/line-stops';
import { useMorph } from '@/animations/use-morph';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { getLineService, gtfsLineService } from '@/services/transit/line-service';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { backendClient, getBackendApiBaseUrl, type BackendLine } from '@/services/api/backend-client';
import { mapBackendStop } from '@/services/transit/transit';
import { validPoint } from '@/lib/geo/geo-point';
import type { MapStop } from '@/features/home/lib/open-free-map-config';
import type { Line } from '../lib/line-model';

const locationMaxAge = 30_000;
const vehicleMarkerPrefix = 'vehicle:';

function simulatedVehicleMarkers(line?: Line): MapStop[] {
  if (!line) return [];
  return line.vehicles.flatMap(vehicle => {
    const nextIndex = stopIndexById(line.stops, vehicle.nextStopId);
    const next = line.stops[nextIndex]?.coordinates;
    if (!validPoint(next)) return [];
    const previous = line.stops[nextIndex - 1]?.coordinates;
    const coordinates: [number, number] = validPoint(previous)
      ? [(previous[0] + next[0]) / 2, (previous[1] + next[1]) / 2]
      : next;
    return [{
      id: vehicleMarkerPrefix + vehicle.id,
      name: t(`Simulated vehicle ${vehicle.id} toward ${line.to}`, `רכב ${vehicle.id} בהדמיה לכיוון ${line.to}`),
      coordinates,
      busLine: line.id,
      selectable: true,
    }];
  });
}

function useLineMapLocation(active: boolean) {
  const [point, setPoint] = useState<[number, number]>();
  useFocusEffect(useCallback(() => {
    if (!active) return;
    let generation = 0;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    function clear() {
      generation += 1;
      clearTimeout(expiry);
      setPoint(undefined);
    }
    async function refresh() {
      const request = ++generation;
      try {
        const permission = await getForegroundPermissionsAsync();
        if (request !== generation || !permission.granted ||
          permission.android?.accuracy === 'coarse' || permission.ios?.accuracy === 'reduced') return;
        const fix = await getLastKnownPositionAsync({ maxAge: locationMaxAge, requiredAccuracy: 75 });
        if (request !== generation || !fix) return;
        const coordinates = [fix.coords.longitude, fix.coords.latitude];
        const remaining = locationMaxAge - (Date.now() - fix.timestamp);
        if (!validPoint(coordinates) || remaining <= 0 || remaining > locationMaxAge) return;
        setPoint(coordinates);
        expiry = setTimeout(() => setPoint(undefined), remaining);
      } catch {
        // Location is optional on line details.
      }
    }
    const listener = AppState.addEventListener('change', state => {
      clear();
      if (state === 'active') void refresh();
    });
    if (AppState.currentState == null || AppState.currentState === 'active') void refresh();
    return () => { listener.remove(); clear(); };
  }, [active]));
  return point;
}

export function LineScreen({detailParams}: {detailParams?: LineDetailParams} = {}) {
  const styles = useStyles();
  const routeParams = useLocalSearchParams<LineDetailParams>();
  const { id, routeId, legId, pickup, departure, direction: initialDirection, stationId, stationSequence, vehicle, source, fromStopId, toStopId, boardAt, alightAt, stopCount } = detailParams ?? routeParams;
  const detail = useTransitDetail();
  const active = detail?.active ?? true;
  const isGtfs = source === 'gtfs' || process.env.NODE_ENV !== 'test';
  const client = useQueryClient();
  const ownSheet = useTransitSheet();
  const sheet = detail?.sheet ?? ownSheet;
  const { setFocus, target, bottom } = sheet;
  const [reverse, setReverse] = useState(initialDirection === 'reverse');
  const [saved, toggleFavorite] = useFavorite('line', id);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicle);
  const [closing, setClosing] = useState(false);
  const goBack = useCallback(() => {
    if (detail) {
      detail.back();
      return;
    }
    if (Platform.OS !== 'android') {
      if (router.canGoBack()) router.back();
      else router.replace('/search');
      return;
    }
    if (closing) return;
    setClosing(true);
    requestAnimationFrame(() => {
      if (router.canGoBack()) router.back();
      else router.replace('/search');
    });
  }, [closing, detail]);
  useFocusEffect(useCallback(() => {
    if (detail || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => sub.remove();
  }, [detail, goBack]));
  const stopScroll = useRef<FlashListRef<TimelineItem>>(null);
  const [camera, setCamera] = useState<LineMapCamera>({target: 'route', key: 0});

  const userLocation = useLineMapLocation(active);
  const orientation = useMapOrientation();
  const morph = useMorph();
  function moveCamera(target: 'route' | 'location') {
    setCamera(previous => ({ target, key: previous.key + 1 }));
  }
  const direction = reverse ? 'reverse' : 'forward';
  const plannedQuery = useQuery({ queryKey: ['transit','line-service',id,routeId,legId,pickup,departure,direction],
    enabled: !isGtfs, queryFn: () => getLineService({id, routeId, legId, pickup, departure}, direction) });
  const gtfsQuery = useQuery({
    queryKey: ['transit', 'gtfs-line-detail', getBackendApiBaseUrl(), id],
    enabled: isGtfs && !!id,
    queryFn: async ({signal}) => {
      const cached = client.getQueryData<BackendLine>(['transit', 'gtfs-line', getBackendApiBaseUrl(), id]);
      const [metadata, directions] = await Promise.all([
        cached ?? backendClient.fetchLine(id, signal),
        backendClient.fetchLineStops(id, signal),
      ]);
      return metadata ? {metadata, directions} : null;
    },
    staleTime: 5 * 60_000,
    gcTime: 20 * 60_000,
  });
  const query = isGtfs ? gtfsQuery : plannedQuery;
  const gtfs = gtfsQuery.data;
  const service = useMemo(() => isGtfs
    ? gtfs && gtfsLineService(gtfs.metadata, gtfs.directions, direction,
        fromStopId && toStopId ? { fromStopId, toStopId, boardAt: boardAt ?? '', alightAt: alightAt ?? '',
          stopCount: stopCount ? Number(stopCount) : undefined } : undefined)
    : plannedQuery.data, [direction, gtfs, isGtfs, plannedQuery.data, fromStopId, toStopId, boardAt, alightAt, stopCount]);
  const line = service?.line;
  const { fontScale } = useWindowDimensions();
  const sectionHeight = Math.ceil(16 + 20 * Math.max(1, fontScale));
  const timeline = useMemo(() => stopTimeline(line?.stops ?? [], sectionHeight), [line, sectionHeight]);
  const fromStation = !!stationId && reverse === (initialDirection === 'reverse') && !fromStopId && !toStopId;
  const stationIndex = useMemo(() => fromStation && line
    ? stationOccurrence(line.stops, stationId, stationSequence) : -1,
    [fromStation, line, stationId, stationSequence]);
  const nearest = useMemo(() => {
    if (!userLocation || !line || fromStation || fromStopId || toStopId) return;
    let best = Infinity;
    let index: number | undefined;
    line.stops.forEach((stop, i) => {
      if (!validPoint(stop.coordinates)) return;
      const distance = distanceMeters(userLocation, stop.coordinates);
      if (distance < best) { best = distance; index = i; }
    });
    return index;
  }, [line, userLocation, fromStation, fromStopId, toStopId]);
  // A precise fix may arrive after the list mounts. Never reclaim the scroll
  // position after a manual interaction or move a planned boarding anchor.
  const focusedDirection = useRef<string | undefined>(undefined);
  const focusKey = id + ':' + direction;
  useEffect(() => {
    if (!line || focusedDirection.current === focusKey) return;
    if (selectedStopId || service?.highlight) {
      focusedDirection.current = focusKey;
    } else if (nearest !== undefined && stopScroll.current) {
      focusedDirection.current = focusKey;
      void stopScroll.current.scrollToIndex({...timeline.positions[nearest], animated: false});
    }
  }, [line, focusKey, nearest, selectedStopId, service?.highlight, timeline]);
  const vehicleMarkers = useMemo(() => simulatedVehicleMarkers(line), [line]);
  const closeVehicle = useCallback(() => setSelectedVehicleId(undefined), []);
  const selectMapMarker = useCallback((stopId: string) => {
    if (stopId.startsWith(vehicleMarkerPrefix)) {
      setSelectedVehicleId(stopId.slice(vehicleMarkerPrefix.length));
      return;
    }
    setSelectedVehicleId(undefined);
    setSelectedStopId(stopId);
    setFocus('balanced');
    const index = line?.stops.findIndex(stop => stop.id === stopId) ?? -1;
    if (index >= 0) void stopScroll.current?.scrollToIndex({...timeline.positions[index], animated: !!morph.layout});
  }, [line, morph.layout, setFocus, timeline]);
  const selectRow = useCallback((stopId?: string) => {
    setSelectedStopId(stopId);
    const center = line?.stops.find(stop => stop.id === stopId)?.coordinates;
    if (validPoint(center)) {
      closeVehicle();
      setCamera(previous => ({target: 'stop', center, key: previous.key + 1}));
    }
  }, [line, closeVehicle]);
  const openedStation = useRef(false);
  useEffect(() => {
    if (!line || stationIndex < 0 || openedStation.current) return;
    openedStation.current = true;
    selectRow(line.stops[stationIndex].id);
  }, [line, stationIndex, selectRow]);
  const openStation = useCallback((stationId: string) => {
    const stop = gtfs?.directions.flatMap(item => item.stops).find(item => item.id === stationId);
    if (stop && gtfs) client.setQueryData(['transit', 'gtfs-stop', stop.id], mapBackendStop({...stop, mode: gtfs.metadata.mode}));
  }, [client, gtfs]);
  if (query.isPending) {
    return (
      <Screen backFallback="/search" onBackPress={goBack} showBack>
        <GhostMapDetail accessibilityLabel={t('Loading line…','הקו בטעינה…')} />
      </Screen>
    );
  }
  if (query.isError) return (
    <Screen backFallback="/search" onBackPress={goBack} title={t('Could not load line','טעינת הקו נכשלה')}>
      <AtlasAction secondary label={t('Retry loading line','טעינה מחדש של הקו')} onPress={() => { void query.refetch(); }} />
    </Screen>
  );

  if (!line) return (
    <Screen backFallback="/search" onBackPress={goBack} title={t('Line not found','הקו לא נמצא')}>
      <Text style={styles.muted}>{t('Return to search to choose another line.','אפשר לחזור לחיפוש ולבחור קו אחר.')}</Text>
    </Screen>
  );

  const stops = line.stops;
  const highlight = service?.highlight;
  const initialPosition = timeline.positions[highlight?.board ?? stationIndex];
  const vehicles = line.vehicles;
  const selectedVehicle = vehicles.find(item => item.id === selectedVehicleId);
  const destination = line.to;

  return (
    <TransitMapScreen kind="line" sheet={sheet} orientation={orientation} favorite={saved}
      onFavorite={toggleFavorite} onBack={goBack}
      onFit={line.shape?.length || stops.some(stop => stop.coordinates) ? () => moveCamera('route') : undefined}
      onLocation={userLocation ? () => moveCamera('location') : undefined}
      map={
        active && !closing && <LineMap visibleHeight={target} line={line} highlight={highlight} selectedId={selectedStopId} onSelectStop={selectMapMarker}
          vehicles={vehicleMarkers} selectedVehicleId={selectedVehicle && vehicleMarkerPrefix + selectedVehicle.id}
          onMapPress={selectedVehicle ? closeVehicle : undefined} userLocation={userLocation} camera={camera}
          onMapRotated={orientation.onMapRotated} northResetKey={orientation.northResetKey}
          vehicleCallout={selectedVehicle && (
            <View style={styles.vehiclePopup}>
              <View style={styles.popupHeading}>
                <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.label, styles.popupTitle]}>
                  {t('Vehicle ', 'רכב ')}{selectedVehicle.id}
                </Text>
                <CloseButton accessibilityLabel={t('Close vehicle details','סגירת פרטי רכב')}
                  onPress={closeVehicle} />
              </View>
              <Text style={styles.muted}>{t('Simulation', 'הדמיה')} · {t('Toward ', 'לכיוון ')}{destination}</Text>
              <Text style={styles.label}>{t('Next stop: ', 'התחנה הבאה: ')}{selectedVehicle.next}</Text>
              <Text style={styles.muted}>{selectedVehicle.status} · {selectedVehicle.speed} {t('km/h','קמ״ש')}</Text>
            </View>
          )} />
      }
      heading={<>
        <ServiceBadge mode={line.mode} line={gtfs?.metadata.shortName || line.id} variant="heading" />
        <View style={styles.stopName}>
          <Text variant="atlasKicker">{t('Toward','לכיוון')}</Text>
          <Text accessibilityRole="header" variant="atlasSubhead" numberOfLines={2}>{destination}</Text>
        </View>
        {(!isGtfs || (gtfs?.directions.length ?? 0) > 1) && <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Reverse direction','החלפת כיוון')} accessibilityHint={t('Show the line toward ','הצגת הקו לכיוון ') + line.from} style={styles.direction}
          onPress={() => {
            playHaptic('selection');
            setReverse(!reverse);
            setSelectedStopId(undefined);
            closeVehicle();
            moveCamera('route');
          }}>
          <Icon name="swap" size={20} />
        </FeedbackPressable>}
      </>}>
      <FlashList key={direction} ref={stopScroll} testID="line-stop-scroll"
        data={timeline.items} keyExtractor={item => item.id} extraData={selectedStopId}
        stickyHeaderIndices={timeline.headers} getItemType={item => item.kind}
        initialScrollIndex={initialPosition?.index}
        initialScrollIndexParams={initialPosition && {viewOffset: initialPosition.viewOffset}}
        onScrollBeginDrag={() => { focusedDirection.current = focusKey; }}
        style={styles.stopScroll} contentContainerStyle={{...styles.stopContent, paddingBottom: target + bottom + spacing.md}}
        renderItem={({item}) => item.kind === 'section' ? (
          <StopSection restriction={stops[item.stopIndex].restriction} height={sectionHeight} />
        ) : (
          <LineStopRow line={line} index={item.stopIndex} nearest={item.stopIndex === nearest} expanded={selectedStopId === item.id}
            gtfs={isGtfs} highlight={highlight} passages={service?.passages}
            onSelect={selectRow} onOpenStation={isGtfs ? openStation : undefined} reverse={reverse} />
        )}
        ListHeaderComponent={(
          <View>
            {!isGtfs && <Text style={styles.muted}>{service?.passages ? t('Scheduled times','זמנים לפי לוח הזמנים') : t('Simulated times','הזמנים בהדמיה')}</Text>}
            {fromStation && stationIndex < 0 && <Text style={styles.muted}>{t('Could not match this station to a single stop on the displayed trip.','לא ניתן לזהות תחנה יחידה במסלול המוצג.')}</Text>}
            {service?.missingContext && <Text style={styles.muted}>{t('Your planned ride is unavailable. Showing the line.','הנסיעה שתוכננה אינה זמינה. הקו המלא מוצג.')}</Text>}
            {isGtfs && !stops.length && <Text style={styles.muted}>{t('No stop sequence in the feed.','לא נמצא רצף תחנות בנתונים.')}</Text>}
          </View>
        )}
      />
    </TransitMapScreen>
  );
}

const useStyles = themedStyles(({ atlas, buttons, typography }) => StyleSheet.create({
  stopScroll: { flex: 1, marginHorizontal: atlas.gutter },
  stopContent: { paddingTop: atlas.rowGap, paddingBottom: spacing.md },
  vehiclePopup: { paddingHorizontal: spacing.sm, paddingBottom: spacing.sm, gap: 3 },
  popupTitle: { flexShrink: 1 },
  popupHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  muted: { ...typography.description, fontSize: typeSize.label, flexShrink: 1 },
  direction: { ...buttons.iconCircle, width: 44, height: 44, borderRadius: radii.pill },
  stopName: { flex: 1, gap: 3 },
  label: typography.body,
}));
