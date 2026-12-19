import { currentMinute, type TripTime } from '@/api/trip-time';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, BackHandler, StatusBar, StyleSheet, Text, View } from 'react-native';
import { TripTimePicker } from './trip-time-picker';
import { RouteHeader } from './route-header';
import { PlanningScreen } from './planning-screen';
import { RouteOption } from './route-option';
import { colors, spacing, typography } from '@/theme';
import { listPreviewRoutes } from '@/api/planning';
import { Screen } from '@/components/screen';
import { StartRideButton } from './start-ride-button';
import { RouteItinerary } from './route-itinerary';

type Preview = Awaited<ReturnType<typeof listPreviewRoutes>>;

export function ResultsScreen() {
  const { destinationId, origin, originId, pickup, dropoff } = useLocalSearchParams<{ destinationId: string; originId?: string; origin?: string; pickup?: string; dropoff?: string }>();
  const [editing, setEditing] = useState<'origin' | 'destination'>();
  const [timeOpen, setTimeOpen] = useState(false);
  const closeTime = useCallback(() => setTimeOpen(false), []);
  const [schedule, setSchedule] = useState<TripTime>();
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

  useEffect(() => {
    if (!destinationId) { setPending(false); return; }
    let active = true;
    setPending(true);
    setSelectedRouteId(undefined);
    void listPreviewRoutes(destinationId, { origin, schedule: schedule ?? { mode: 'depart', at: now }, pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1' }).then(
      (value) => { if (active) { setPreview(value); setPending(false); } },
      () => { if (active) { setPreview(undefined); setPending(false); } },
    );
    return () => { active = false; };
  }, [destinationId, origin, pickup, dropoff, schedule, now]);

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
  const departure = trip?.origin ?? origin;
  const selectedRoute = selectedRouteId ? options.find((o) => o.id === selectedRouteId) : undefined;
  const first = options[0];
  const baseline = options.find((route) => route.id === 'recommended')?.minutes;

  const cards = useMemo(() => options.map(route => (
    <RouteOption key={route.id} route={route} baseline={baseline} arriveBy={schedule?.mode === 'arrive'}
      onSelect={() => { if (!pending) setSelectedRouteId(route.id); }} />
  )), [options, baseline, schedule, pending]);

  if (editing) {
    return <PlanningScreen picker={{
      field: editing,
      selectedId: editing === 'origin' ? originId : destinationId,
      onBack: () => setEditing(undefined),
      onChoose: (place) => {
        router.setParams(editing === 'origin' ? { originId: place.id, origin: place.name } : { destinationId: place.id });
        setEditing(undefined);
      },
    }} />;
  }

  if (!selectedRoute && trip && preview) {
    return (
      <>
        <View style={styles.results} pointerEvents={timeOpen ? 'none' : 'auto'}
          accessibilityElementsHidden={timeOpen} importantForAccessibility={timeOpen ? 'no-hide-descendants' : 'auto'}>
          <Screen showBack={false} contentStyle={styles.content}>
            <StatusBar barStyle="dark-content" />
            <RouteHeader origin={trip.origin} destination={trip.destination.name} schedule={schedule}
              expanded={timeOpen} openTime={() => setTimeOpen(true)} edit={setEditing}
              swap={() => router.setParams({
                originId: trip.destination.id, origin: trip.destination.name,
                destinationId: originId ?? 'current-location',
              })} />
            {!first && <Text accessibilityRole="alert" style={styles.muted}>No routes can arrive by this time. Choose a later arrival.</Text>}
            {cards}
          </Screen>
        </View>
        <TripTimePicker open={timeOpen} schedule={schedule} close={closeTime} onChange={setSchedule} />
      </>
    );
  }

  return (
    <Screen
      key={selectedRoute?.id ?? 'options'}
      variant={selectedRoute ? 'floating' : 'page'}
      title={selectedRoute ? undefined : 'Choose a route'}
      backFallback="/plan"
      onBackPress={selectedRoute ? () => setSelectedRouteId(undefined) : undefined}
      contentStyle={styles.content}
      footer={selectedRoute && trip ? (
        <StartRideButton params={{
          destinationId: trip.destination.id,
          routeId: selectedRoute.id,
          origin: departure ?? trip.origin,
          schedule: schedule ?? { mode: 'depart', at: selectedRoute.departure },
          pickup,
          dropoff,
        }} />
      ) : undefined}
    >
      {pending && <ActivityIndicator accessibilityLabel="Finding routes" color={colors.ink} />}
      {!pending && (!trip || !first) && (
        <Text style={styles.muted}>No preview routes are available. Choose another destination.</Text>
      )}
      {selectedRoute && trip && (
        <RouteItinerary origin={trip.origin} destination={trip.destination.name} route={selectedRoute} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  results: { flex: 1 },
  content: { paddingHorizontal: spacing.md, gap: spacing.sm },
  muted: typography.description,
});
