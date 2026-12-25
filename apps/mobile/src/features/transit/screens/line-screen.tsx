import { stopIndexById } from '../lib/stop-index';
import { AtlasAction, AtlasHeading, AtlasNote, AtlasRule, atlasCopy as t } from '@/components/ui/fold-atlas';
import { BackButton } from '@/components/ui/back-button';
import { GhostMapDetail } from '@/components/ui/ghost-loader';
import { playHaptic } from '@/components/ui/selection-feedback';
import { useFavorite } from '@/features/profile/hooks/use-rider-profile';
import { typeSize } from '@/theme/typography';
import { ServiceBadge } from '@/components/transit/service-badge';
import { FavoriteMapButton } from '../components/map-actions';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { AppState, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { getForegroundPermissionsAsync, getLastKnownPositionAsync } from 'expo-location';
import { AppText as Text } from '@/components/ui/app-text';
import Animated from 'react-native-reanimated';
import { type LineParams } from '@/services/planning/planning';
import { Screen } from '@/components/ui/screen';
import { Icon } from '@/components/icons/icon';
import { atlas, colors, radii, spacing, typography, buttons } from '@/theme/index';
import { MapOrientationButton, useMapOrientation } from '@/features/home/components/map-orientation-button';
import { LineMap, type LineMapCamera } from '../components/line-map';
import { LineStops } from '../components/line-stops';
import { useMorph } from '@/animations/use-morph';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { getLineService, gtfsLineService } from '@/services/transit/line-service';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { backendClient, getBackendApiBaseUrl, type BackendLine } from '@/services/api/backend-client';
import { mapBackendStop } from '@/services/transit/transit';
import { modeName } from '@/i18n/transport-copy';
import { validPoint } from '@/lib/geo/geo-point';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

function useLineMapLocation() {
  const [point, setPoint] = useState<[number, number]>();
  useFocusEffect(useCallback(() => {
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
  }, []));
  return point;
}

export function LineScreen() {
  const { id, routeId, legId, pickup, departure, direction: initialDirection, vehicle, source } = useLocalSearchParams<LineParams & { direction?: string; vehicle?: string; source?: string }>();
  const isGtfs = source === 'gtfs';
  const client = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [reverse, setReverse] = useState(initialDirection === 'reverse');
  const [saved, toggleFavorite] = useFavorite('line', id);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicle);
  const stopScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const rowOffsets = useRef(new Map<string, number>());
  const listOffset = useRef(0);
  const pendingStopScroll = useRef<string | undefined>(undefined);
  const [camera, setCamera] = useState<LineMapCamera>({target: 'route', key: 0});
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const userLocation = useLineMapLocation();
  const orientation = useMapOrientation();
  const morph = useMorph();
  const selectMapMarker = useCallback((stopId: string) => {
    if (stopId.startsWith(vehicleMarkerPrefix)) {
      setSelectedVehicleId(stopId.slice(vehicleMarkerPrefix.length));
      return;
    }
    setSelectedVehicleId(undefined);
    setSelectedStopId(stopId);
    setExpanded(false);
    pendingStopScroll.current = stopId;
    const offset = rowOffsets.current.get(stopId);
    if (offset !== undefined) stopScroll.current?.scrollTo({ y: listOffset.current + offset, animated: !!morph.layout });
  }, [morph.layout]);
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
        cached ?? backendClient.fetchLines(id, 1, signal).then(lines => lines.find(line => line.id === id)),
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
    ? gtfs && gtfsLineService(gtfs.metadata, gtfs.directions, direction)
    : plannedQuery.data, [direction, gtfs, isGtfs, plannedQuery.data]);
  const line = service?.line;
  const vehicleMarkers = useMemo(() => simulatedVehicleMarkers(line), [line]);
  const closeVehicle = useCallback(() => setSelectedVehicleId(undefined), []);
  if (query.isPending) {
    return (
      <Screen backFallback="/search" showBack>
        <GhostMapDetail accessibilityLabel={t('Loading line…','הקו בטעינה…')} />
      </Screen>
    );
  }
  if (query.isError && !service) return (
    <Screen backFallback="/search" title={t('Could not load line','טעינת הקו נכשלה')}>
      <AtlasAction secondary label={t('Retry loading line','טעינה מחדש של הקו')} onPress={() => { void query.refetch(); }} />
    </Screen>
  );

  if (!line) return (
    <Screen backFallback="/search" title={t('Line not found','הקו לא נמצא')}>
      <Text style={styles.muted}>{t('Return to search to choose another line.','אפשר לחזור לחיפוש ולבחור קו אחר.')}</Text>
    </Screen>
  );

  const stops = line.stops;
  const highlight = service?.highlight;
  const vehicles = line.vehicles;
  const selectedVehicle = vehicles.find(item => item.id === selectedVehicleId);
  const destination = line.to;

  return (
    <Screen variant="floating" scroll={false} showBack={false} backFallback="/search" contentStyle={styles.content}>
      <Animated.View layout={morph.layout} style={[styles.map, { height: top + Math.min(
        Math.max(96, height - top - bottom - 110),
        expanded ? Math.round(height * 0.8) : Math.min(410, Math.max(240, Math.round(height * 0.49))),
      ) }]}>
        <LineMap line={line} highlight={highlight} selectedId={selectedStopId} onSelectStop={selectMapMarker}
          vehicles={vehicleMarkers} selectedVehicleId={selectedVehicle && vehicleMarkerPrefix + selectedVehicle.id}
          onMapPress={selectedVehicle ? closeVehicle : undefined} userLocation={userLocation} camera={camera}
          onMapRotated={orientation.onMapRotated} northResetKey={orientation.northResetKey}
          vehicleCallout={selectedVehicle && (
            <View style={styles.vehiclePopup}>
              <View style={styles.popupHeading}>
                <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.label}>
                  {t('Vehicle ', 'רכב ')}{selectedVehicle.id}
                </Text>
                <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Close vehicle details','סגירת פרטי רכב')}
                  onPress={closeVehicle} style={styles.popupClose}><Icon name="close" size={18} color={colors.ink} /></FeedbackPressable>
              </View>
              <Text style={styles.muted}>{t('Simulation', 'הדמיה')} · {t('Toward ', 'לכיוון ')}{destination}</Text>
              <Text style={styles.label}>{t('Next stop: ', 'התחנה הבאה: ')}{selectedVehicle.next}</Text>
              <Text style={styles.muted}>{selectedVehicle.status} · {selectedVehicle.speed} {t('km/h','קמ״ש')}</Text>
            </View>
          )} />
        <View pointerEvents="box-none" style={[styles.toolbar, { top: top + spacing.xs }]}>
          <BackButton floating={false} fallbackHref="/search" style={styles.mapButton} />
          {!isGtfs && <FavoriteMapButton kind="line" favorite={saved} onPress={toggleFavorite} />}
        </View>
        <View pointerEvents="box-none" style={[styles.compassOverlay, {top: top + spacing.xs + (isGtfs ? 0 : 56)}]}>
          <MapOrientationButton rotated={orientation.rotated} pointNorth={orientation.pointNorth} />
        </View>
        {!!(line.shape?.length || stops.some(stop => stop.coordinates)) && (
          <View pointerEvents="box-none" style={styles.mapActions}>
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={expanded ? t('Collapse map','הקטנת המפה') : t('Expand map','הגדלת המפה')}
              accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)} style={styles.mapButton}>
              <Icon name={expanded ? 'chevronDown' : 'expand'} size={20} color={colors.ink} />
            </FeedbackPressable>
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Fit route','הצגת המסלול המלא')}
              onPress={() => moveCamera('route')} style={styles.mapButton}>
              <Icon name="fit" size={20} color={colors.ink} />
            </FeedbackPressable>
            <MapOrientationButton rotated={false} pointNorth={orientation.pointNorth}
              onRecenter={userLocation ? () => moveCamera('location') : undefined} label={t('My location','המיקום שלי')} />
          </View>
        )}
      </Animated.View>
      <ScrollView ref={stopScroll} testID="line-stop-scroll" style={styles.stopScroll} contentContainerStyle={styles.stopContent}
        onScrollBeginDrag={() => { pendingStopScroll.current = undefined; }}>
        <View style={styles.lineHeader}>
          <View style={styles.headingRow}>
            <ServiceBadge mode={line.mode} line={gtfs?.metadata.shortName || line.id} variant="heading" />
            <View style={styles.stopName}>
              <AtlasHeading compact eyebrow={t('Toward','לכיוון')} title={destination} />
              <Text style={styles.muted}>{`${t('From','מ־')} ${line.from} · ${line.operator || modeName(line.mode)}`}</Text>
            </View>
            {(!isGtfs || (gtfs?.directions.length ?? 0) > 1) && <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Reverse direction','החלפת כיוון')} accessibilityHint={t('Show the line toward ','הצגת הקו לכיוון ') + line.from} style={styles.direction}
              onPress={() => {
                playHaptic('selection');
                setReverse(!reverse);
                setSelectedStopId(undefined);
                pendingStopScroll.current = undefined;
                rowOffsets.current.clear();
                stopScroll.current?.scrollTo({ y: 0, animated: false });
                closeVehicle();
                moveCamera('route');
              }}>
              <Icon name="swap" size={20} />
            </FeedbackPressable>}
          </View>
          <AtlasNote>{isGtfs ? t('Published stop sequence','רצף תחנות לפי נתוני השירות') : service?.passages ? t('Scheduled times','זמנים לפי לוח הזמנים') : t('Simulated times','הזמנים בהדמיה')}</AtlasNote>
        </View>
        {service?.missingContext && <Text style={styles.muted}>{t('Your planned ride is unavailable. Showing the line.','הנסיעה שתוכננה אינה זמינה. הקו המלא מוצג.')}</Text>}
        <AtlasRule />
        {isGtfs && !stops.length && <Text style={styles.muted}>{t('No stop sequence in the feed.','לא נמצא רצף תחנות בנתונים.')}</Text>}
        <LineStops gtfs={isGtfs} onOpenStation={isGtfs && gtfs ? stationId => {
          const stop = gtfs.directions.flatMap(item => item.stops).find(item => item.id === stationId);
          if (stop) client.setQueryData(['transit', 'gtfs-stop', stop.id], mapBackendStop({...stop, mode: gtfs.metadata.mode}));
        } : undefined} line={line} stops={stops} highlight={highlight} passages={service?.passages} selectedId={selectedStopId}
          onSelect={stopId => {
            pendingStopScroll.current = undefined;
            setSelectedStopId(stopId);
            const center = stops.find(stop => stop.id === stopId)?.coordinates;
            if (validPoint(center)) {
              closeVehicle();
              setCamera(previous => ({target: 'stop', center, key: previous.key + 1}));
            }
          }} reverse={reverse}
          onLayout={event => { listOffset.current = event.nativeEvent.layout.y; }}
          onStopLayout={(stopId, y) => {
            rowOffsets.current.set(stopId, y);
            if (pendingStopScroll.current === stopId) {
              pendingStopScroll.current = undefined;
              stopScroll.current?.scrollTo({ y: listOffset.current + y, animated: !!morph.layout });
            }
          }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 0, paddingTop: 0, backgroundColor: atlas.paper, gap: 0 },
  stopScroll: { flex: 1 },
  stopContent: { paddingHorizontal: atlas.gutter, paddingTop: atlas.rowGap, paddingBottom: spacing.md, gap: atlas.rowGap },
  lineHeader: { gap: spacing.xs },
  toolbar: { position: 'absolute', start: spacing.md, end: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  map: { overflow: 'hidden', backgroundColor: colors.mapBg },
  mapActions: { position: 'absolute', end: spacing.md, bottom: spacing.lg, gap: spacing.xs },
  compassOverlay: {position: 'absolute', end: spacing.md},
  vehiclePopup: { paddingHorizontal: spacing.sm, paddingBottom: spacing.sm, gap: 3 },
  popupHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  popupClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  mapButton: { ...buttons.iconCircle, width: 48, height: 48, borderRadius: radii.pill, backgroundColor: colors.glassSurface, borderWidth: 1, borderColor: colors.glassBorder, paddingEnd: 0, boxShadow: `0px 4px 12px ${colors.shadowLight}` },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  muted: { ...typography.description, fontSize: typeSize.label, flexShrink: 1 },
  direction: { ...buttons.iconCircle, width: 44, height: 44, borderRadius: radii.pill },
  stopName: { flex: 1, gap: 3 },
  label: typography.body,
});
