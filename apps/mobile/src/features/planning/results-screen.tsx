import { currentMinute, type TripTime } from '@/api/trip-time';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, BackHandler, Platform, StatusBar, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated, { Easing, FadeInUp } from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { TripTimePicker } from './trip-time-picker';
import { RouteHeader } from './route-header';
import { PlanningScreen } from './planning-screen';
import { placesClient } from '@/api/places-client';
import { readFix } from './planning-location-handoff';
import { RouteOption } from './route-option';
import { colors, spacing, typography } from '@/theme';
import { listPreviewRoutes } from '@/api/planning';
import { Screen } from '@/components/screen';
import { StartRideButton } from './start-ride-button';
import { RouteItinerary } from './route-itinerary';

type Preview = Awaited<ReturnType<typeof listPreviewRoutes>>;
const itineraryEnter = FadeInUp.duration(190).easing(Easing.out(Easing.cubic))
  .withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] });

export function ResultsScreen() {
  const { destinationId, origin, originId, fixKey, pickup, dropoff } = useLocalSearchParams<{ destinationId: string; originId?: string; fixKey?: string; origin?: string; pickup?: string; dropoff?: string }>();
  const locationInputs = useMemo(() => ({
    originCoordinates: originId === 'current-location' ? readFix(fixKey) : placesClient.getMapPlace(originId)?.coordinates,
    destinationCoordinates: destinationId === 'current-location' ? readFix(fixKey) : placesClient.getMapPlace(destinationId)?.coordinates,
  }), [originId, destinationId, fixKey]);
  const morph = useMorph();
  const [completedSearch, setCompletedSearch] = useState<string>();
  const [editing, setEditing] = useState<'origin' | 'destination'>();
  const [timeOpen, setTimeOpen] = useState(false);
  const closeTime = useCallback(() => setTimeOpen(false), []);
  const [schedule, setSchedule] = useState<TripTime>();
  const searchKey = JSON.stringify([destinationId, originId, origin, pickup, dropoff, schedule?.mode, schedule?.at]);
  const [selectedRouteId, setSelectedRouteId] = useState<string>();
  const [now, setNow] = useState(currentMinute);
  useFocusEffect(useCallback(() => {
    if (selectedRouteId) return;
    const update = () => setNow(currentMinute());
    update();
    const timer = setInterval(update, 15000);
    return () => clearInterval(timer);
  }, [selectedRouteId]));
  const [preview, setPreview] = useState<Preview>();
  const [pending, setPending] = useState(true);

  const searching = pending || completedSearch !== searchKey;

  useEffect(() => {
    if (!destinationId) { setPending(false); return; }
    let active = true;
    setPending(true);
    setSelectedRouteId(undefined);
    void listPreviewRoutes(destinationId, { originId, origin, ...locationInputs, schedule: schedule ?? { mode: 'depart', at: now }, pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1' }).then(
      (value) => { if (active) { setPreview(value); setCompletedSearch(searchKey); setPending(false); } },
      () => { if (active) { setPreview(undefined); setCompletedSearch(searchKey); setPending(false); } },
    );
    return () => { active = false; };
  }, [destinationId, originId, origin, locationInputs, pickup, dropoff, schedule, now, searchKey]);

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

  if (trip && preview) {
    const covered = timeOpen || Boolean(selectedRoute);
    return (
      <View style={styles.results}>
        <View style={[styles.results, selectedRoute && styles.covered]} pointerEvents={covered ? 'none' : 'auto'}
          {...(Platform.OS === 'web' && covered ? { inert: true } : undefined)}
          accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
          <Screen showBack={false} contentStyle={styles.content}>
            <StatusBar barStyle="dark-content" />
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
              <Animated.View key={completedSearch} entering={morph.entering} style={styles.cards}>
                {cards}
              </Animated.View>
            )}
          </Screen>
        </View>
        {selectedRoute && (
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
              <Animated.View entering={morph.entering ? itineraryEnter : undefined} style={styles.cards}>
                <Text style={styles.muted}>Sample itinerary · Simulated times</Text>
                <RouteItinerary origin={trip.origin} destination={trip.destination.name} route={selectedRoute} />
              </Animated.View>
            </Screen>
          </View>
        )}
        <TripTimePicker open={timeOpen} schedule={schedule} close={closeTime} onChange={setSchedule} />
      </View>
    );
  }

  return (
    <Screen title="Choose a route" backFallback="/plan" contentStyle={styles.content}>
      {pending ? <ActivityIndicator accessibilityLabel="Finding routes" color={colors.ink} /> : (
        <Text style={styles.muted}>No preview routes are available. Choose another destination.</Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  results: { flex: 1 },
  covered: { opacity: 0 },
  cards: { gap: spacing.sm },
  content: { paddingHorizontal: spacing.md, gap: spacing.sm },
  muted: typography.description,
});
