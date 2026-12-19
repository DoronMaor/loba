import { currentMinute, dayLabel, type TripTime } from '@/api/trip-time';
import { playHaptic } from '@/components/selection-feedback';
import { RouteMapPreview } from './route-map-preview';
import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, BackHandler, ScrollView, StatusBar, useWindowDimensions, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteHeader } from './route-header';
import { PlanningScreen } from './planning-screen';
import { RouteOption } from './route-option';
import { colors, radii, typography } from '@/theme';
import { listPreviewRoutes } from '@/api/planning';
import { Screen } from '@/components/screen';
import { PlanningButton } from './planning-ui';
import { RouteItineraryCard } from './route-details-screen';
import { useActiveJourney } from '@/features/journey/active-journey-context';

type Preview = Awaited<ReturnType<typeof listPreviewRoutes>>;

export function ResultsScreen() {
  const { destinationId, origin, originId, pickup, dropoff } = useLocalSearchParams<{ destinationId: string; originId?: string; origin?: string; pickup?: string; dropoff?: string }>();
  const { top, bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [editing, setEditing] = useState<'origin' | 'destination'>();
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
  const { startJourney } = useActiveJourney();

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
  const options = (preview?.routes ?? []).filter((route) =>
    schedule?.mode !== 'arrive' || route.departure >= now || route.id === selectedRouteId);
  const departure = trip?.origin ?? origin;
  const selectedRoute = selectedRouteId ? options.find((o) => o.id === selectedRouteId) : undefined;
  const first = options[0];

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
      <View style={[styles.viewport, { width: Math.min(width, 490), paddingTop: top }]}>
        <StatusBar barStyle="light-content" />
        <ScrollView contentContainerStyle={styles.scroll}>
          <RouteHeader origin={trip.origin} destination={trip.destination.name} schedule={schedule}
            changeTime={setSchedule} edit={setEditing}
            swap={() => router.setParams({
              originId: trip.destination.id, origin: trip.destination.name,
              destinationId: originId ?? 'current-location',
            })} />
          <View style={[styles.options, { paddingBottom: bottom + 24 }]}>
            {!first && <Text accessibilityRole="alert" style={styles.muted}>No routes can arrive by this time. Choose a later arrival.</Text>}
            {options.map((route) => (
              <RouteOption key={route.id} route={route} arriveBy={schedule?.mode === 'arrive'}
                onSelect={() => { if (!pending) setSelectedRouteId(route.id); }} />
            ))}
          </View>
        </ScrollView>
      </View>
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
        <PlanningButton
          label="Start ride"
          onPress={async () => {
            const started = await startJourney({
              destinationId: trip.destination.id,
              routeId: selectedRoute.id,
              origin: departure ?? trip.origin,
              schedule: schedule ?? { mode: 'depart', at: selectedRoute.departure },
              pickup,
              dropoff,
            });
            if (started) {
              playHaptic('success');
              router.replace('/journey');
            }
          }}
        />
      ) : undefined}
    >
      {selectedRoute && (
        <View pointerEvents="none" style={styles.map}>
          <RouteMapPreview geometry={selectedRoute.geometry} />
        </View>
      )}
      {pending && <ActivityIndicator accessibilityLabel="Finding routes" color={colors.ink} />}
      {!pending && (!trip || !first) && (
        <Text style={styles.muted}>No preview routes are available. Choose another destination.</Text>
      )}
      {selectedRoute && trip && preview && first && (
        <>
          <View style={styles.context}>
            <Text accessibilityRole="header" style={styles.destination}>{trip.destination.name}</Text>
            <Text style={styles.muted}>From {departure} · {dayLabel(selectedRoute.departure)} at {selectedRoute.departuresAt}</Text>
            <Text style={styles.meta}>
              {[
                'Sample routes',
                first.pickupMinutes ? `${first.pickupMinutes} min pickup` : null,
                `${first.walkMinutes} min walk to stop`,
                first.dropoffMinutes ? `${first.dropoffMinutes} min drop-off` : null,
              ].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <RouteOption route={selectedRoute} />
          <RouteItineraryCard
            origin={trip.origin}
            departuresAt={selectedRoute.departuresAt}
            destinationName={trip.destination.name}
            arrivalAt={selectedRoute.arrivalAt}
            legs={selectedRoute.legs}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1, alignSelf: 'center', backgroundColor: '#1e2125' },
  scroll: { flexGrow: 1 },
  options: { flexGrow: 1, paddingTop: 30, paddingHorizontal: 14, gap: 16, backgroundColor: '#fafafc' },
  content: { paddingHorizontal: 16, gap: 12 },
  context: { gap: 4, paddingHorizontal: 3, paddingBottom: 12 },
  destination: { ...typography.title, color: colors.inkStrong },
  muted: { fontSize: 15, lineHeight: 21, color: colors.ink },
  meta: { fontSize: 13, lineHeight: 19, color: colors.inkMuted },
  map: { height: 184, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.mapBg },
});
