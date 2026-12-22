import { currentMinute, minute, type TripTime } from '@/api/trip-time';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, BackHandler, Platform, StatusBar, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { TripTimePicker } from './trip-time-picker';
import { RouteHeader } from './route-header';
import { PlanningScreen } from './planning-screen';
import { placesClient } from '@/api/places-client';
import { retainPin } from '@/api/map-pins';
import { readFix } from './planning-location-handoff';
import { RouteOption } from './route-option';
import { colors, spacing, typography } from '@/theme';
import { runWhileForeground } from '@/api/foreground-work';
import { listPreviewRoutes } from '@/api/planning';
import { Screen } from '@/components/screen';
import { StartRideButton } from './start-ride-button';
import { RouteItinerary } from './route-itinerary';

type Preview = Awaited<ReturnType<typeof listPreviewRoutes>>;
export function ResultsScreen() {
  const { destinationId, origin, originId, fixKey, pickup, dropoff } = useLocalSearchParams<{ destinationId: string; originId?: string; fixKey?: string; origin?: string; pickup?: string; dropoff?: string }>();
  const locationInputs = useMemo(() => ({
    originCoordinates: originId === 'current-location' ? readFix(fixKey) : placesClient.getMapPlace(originId)?.coordinates,
    destinationCoordinates: destinationId === 'current-location' ? readFix(fixKey) : placesClient.getMapPlace(destinationId)?.coordinates,
  }), [originId, destinationId, fixKey]);
  useEffect(() => {
    const a = retainPin(originId), b = retainPin(destinationId);
    return () => { a(); b(); };
  }, [originId, destinationId]);
  const [completedSearch, setCompletedSearch] = useState<string>();
  const [editing, setEditing] = useState<'origin' | 'destination'>();
  const [timeOpen, setTimeOpen] = useState(false);
  const closeTime = useCallback(() => setTimeOpen(false), []);
  const [schedule, setSchedule] = useState<TripTime>();
  const searchKey = JSON.stringify([destinationId, originId, origin, pickup, dropoff, schedule?.mode, schedule?.at]);
  const [selectedRouteId, setSelectedRouteId] = useState<string>();
  const [now, setNow] = useState(currentMinute);
  const compare = !selectedRouteId && !editing && !timeOpen;
  const [preview, setPreview] = useState<Preview>();
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const retryAt = useRef<{ search: string; at: number } | undefined>(undefined);
  const [pending, setPending] = useState(true);
  const searching = pending || completedSearch !== searchKey;
  const mode = schedule?.mode ?? 'depart';
  const fixedAt = schedule?.at;
  const lastQuote = useRef<{ key: string; promise: Promise<Preview> } | undefined>(undefined);
  // Start on first focus, without a visibility-state render/effect round trip.
  useFocusEffect(useCallback(() => {
    if (!compare || !destinationId) return;
    return runWhileForeground(() => {
      let active = true;
      let timer: ReturnType<typeof setTimeout>;
      let observed: Promise<Preview> | undefined;
      function update() {
        const time = currentMinute();
        setNow(time);
        const at = retryAt.current?.search === searchKey ? retryAt.current.at : fixedAt ?? time;
        retryAt.current = undefined;
        const key = JSON.stringify([searchKey, locationInputs, mode, at]);
        if (lastQuote.current?.key !== key) {
          setPending(true); setFailed(false);
          lastQuote.current = { key, promise: listPreviewRoutes(destinationId, {
            originId, origin, ...locationInputs, schedule: { mode, at },
            pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1',
          }) };
        }
        const quote = lastQuote.current.promise;
        if (quote !== observed) {
          observed = quote;
          void quote.then(
            value => { if (active && observed === quote) { setPreview(value); setCompletedSearch(searchKey); setPending(false); } },
            () => { if (active && observed === quote) { lastQuote.current = undefined; retryAt.current = { search: searchKey, at }; setFailed(true); setPreview(undefined); setCompletedSearch(searchKey); setPending(false); } },
          );
        }
        if (fixedAt === undefined || mode === 'arrive') timer = setTimeout(update, minute - Date.now() % minute);
      }
      update();
      return () => { active = false; clearTimeout(timer); };
    });
  }, [compare, destinationId, originId, origin, locationInputs, pickup, dropoff, mode, fixedAt, searchKey, retryAttempt]));

  useFocusEffect(useCallback(() => {
    if (!selectedRouteId) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedRouteId(undefined);
      return true;
    });
    return () => sub.remove();
  }, [selectedRouteId]));

  const trip = destinationId ? preview?.trip : undefined;
  const options = useMemo(() => (preview?.routes ?? []).filter((route) =>
    schedule?.mode !== 'arrive' || route.departure >= now || route.id === selectedRouteId), [preview, schedule, now, selectedRouteId]);
  const selectedRoute = selectedRouteId ? options.find((o) => o.id === selectedRouteId) : undefined;
  const first = options[0];
  const baseline = options.find((route) => route.recommended)?.minutes;

  const cards = useMemo(() => options.map(route => (
    <RouteOption key={route.id} route={route} baseline={baseline} arriveBy={schedule?.mode === 'arrive'}
      onSelect={() => { if (!searching) setSelectedRouteId(route.id); }} />
  )), [options, baseline, schedule, searching]);

  if (editing) {
    return <PlanningScreen picker={{
      field: editing,
      selectedId: editing === 'origin' ? originId : destinationId,
      onBack: () => setEditing(undefined),
      onChoose: (place) => {
        router.setParams(editing === 'origin' ? { originId: place.id, origin: place.id.startsWith('pin-') ? '' : place.name } : { destinationId: place.id });
        setEditing(undefined);
      },
    }} />;
  }

  const covered = timeOpen || Boolean(selectedRoute);
  return (
    <View style={styles.results}>
      <View style={[styles.results, selectedRoute && styles.covered]} pointerEvents={covered ? 'none' : 'auto'}
        {...(Platform.OS === 'web' && covered ? { inert: true } : undefined)}
        accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
        <Screen showBack={!trip} title={trip ? undefined : "Choose a route"} backFallback="/plan" contentStyle={styles.content}>
          <StatusBar barStyle="dark-content" />
          {!trip ? (pending
            ? <ActivityIndicator accessibilityLabel="Finding routes" color={colors.ink} />
            : failed ? <View><Text accessibilityRole="alert" style={styles.muted}>Couldn’t load routes.</Text>
              <Text accessibilityRole="button" onPress={() => setRetryAttempt(n => n + 1)}>Retry</Text></View>
            : <Text style={styles.muted}>No preview routes are available. Choose another destination.</Text>
          ) : <>
            <RouteHeader origin={trip.origin} destination={trip.destination.name} schedule={schedule}
              expanded={timeOpen} openTime={() => setTimeOpen(true)} edit={setEditing}
              swap={() => router.setParams({
                originId: trip.destination.id, origin: trip.destination.id.startsWith('pin-') ? '' : trip.destination.name,
                destinationId: originId ?? 'current-location',
              })} />
            <Text style={styles.muted}>Sample routes · Simulated times</Text>
            {completedSearch !== searchKey && <ActivityIndicator accessibilityLabel="Finding routes" color={colors.ink} />}
            {completedSearch === searchKey && !first && (
              <Text accessibilityRole="alert" style={styles.muted}>{[trip.destination.id, trip.originPlace?.id].some(id => id?.startsWith('pin-')) ? 'No sample routes cover this address. Try another address or stop.' : 'No routes can arrive by this time. Choose a later arrival.'}</Text>
            )}
            {completedSearch === searchKey && (
              <View key={completedSearch} style={styles.cards}>
                {cards}
              </View>
            )}
          </>}
        </Screen>
      </View>
      {trip && selectedRoute && (
        <View style={StyleSheet.absoluteFill}>
          <Screen variant="floating" backFallback="/plan" onBackPress={() => setSelectedRouteId(undefined)}
            contentStyle={styles.content} footer={
              <StartRideButton params={{
                destinationId: trip.destination.id,
                routeId: selectedRoute.id,
                origin: trip.origin,
                schedule: schedule ?? { mode: 'depart', at: selectedRoute.departure },
                pickup,
                dropoff,
              }} />
            }>
            <View style={styles.cards}>
              <Text style={styles.muted}>Sample itinerary · Simulated times</Text>
              <RouteItinerary origin={trip.origin} destination={trip.destination.name} route={selectedRoute} />
            </View>
          </Screen>
        </View>
      )}
      {timeOpen && <TripTimePicker schedule={schedule} close={closeTime} onChange={setSchedule} />}
    </View>
  );
}

const styles = StyleSheet.create({
  results: { flex: 1 },
  covered: { opacity: 0 },
  cards: { gap: spacing.sm },
  content: { paddingHorizontal: spacing.md, gap: spacing.sm },
  muted: typography.description,
});
