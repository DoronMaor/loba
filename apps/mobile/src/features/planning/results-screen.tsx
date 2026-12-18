import { playHaptic } from '@/components/selection-feedback';
import { RouteMapPreview } from './route-map-preview';
import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { colors, radii, typography } from '@/theme';
import { listPreviewRoutes } from '@/api/planning';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Screen } from '@/components/screen';
import { PlanningButton } from './planning-ui';
import { RouteItineraryCard, RouteLegsBar } from './route-details-screen';
import { useActiveJourney } from '@/features/journey/active-journey-context';

type Preview = Awaited<ReturnType<typeof listPreviewRoutes>>;

export function ResultsScreen() {
  const { destinationId, origin, pickup, dropoff } = useLocalSearchParams<{ destinationId: string; origin?: string; pickup?: string; dropoff?: string }>();
  const [preview, setPreview] = useState<Preview>();
  const [pending, setPending] = useState(true);
  const [selectedRouteId, setSelectedRouteId] = useState<string>();
  const morph = useMorph();
  const { startJourney } = useActiveJourney();

  useEffect(() => {
    if (!destinationId) { setPending(false); return; }
    let active = true;
    setPending(true);
    setSelectedRouteId(undefined);
    void listPreviewRoutes(destinationId, { origin, pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1' }).then(
      (value) => { if (active) { setPreview(value); setPending(false); } },
      () => { if (active) { setPreview(undefined); setPending(false); } },
    );
    return () => { active = false; };
  }, [destinationId, origin, pickup, dropoff]);

  useFocusEffect(useCallback(() => {
    if (!selectedRouteId) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedRouteId(undefined);
      return true;
    });
    return () => sub.remove();
  }, [selectedRouteId]));

  const trip = preview?.trip;
  const options = preview?.routes ?? [];
  const departure = trip?.origin ?? origin;
  const selectedRoute = selectedRouteId ? options.find((o) => o.id === selectedRouteId) : undefined;
  const visibleOptions = selectedRoute ? [selectedRoute] : options;

  return (
    <Screen
      variant="floating"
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
      {preview && (
        <View pointerEvents="none" style={[styles.map, selectedRoute && styles.mapExpanded]}>
          <RouteMapPreview geometry={selectedRoute?.geometry ?? preview.headlineGeometry} />
        </View>
      )}
      <Text accessibilityRole="header" style={styles.heading}>{trip?.destination.name ?? 'Route options'}</Text>
      <Text style={styles.muted}>
        {departure ? departure + ' · ' : ''}
        {selectedRoute ? `Arrive ${selectedRoute.arrivalAt}` : 'Leave now · Sample routes'}
      </Text>
      {pending && <ActivityIndicator color="#202020" />}
      {!pending && !trip && <Text style={styles.muted}>No preview routes are available. Choose another destination.</Text>}
      {visibleOptions.map((option) => {
        const isRecommended = option.id === 'recommended';
        const isSelected = selectedRoute?.id === option.id;
        return (
          <Animated.View
            key={option.id}
            layout={morph.layout}
            entering={morph.entering}
            exiting={morph.exiting}
            style={[styles.card, isRecommended && styles.recommendedCard]}
          >
            <FeedbackPressable
              testID={'route-' + option.id}
              accessibilityRole="button"
              onPress={() => {
                if (!trip || isSelected) return;
                setSelectedRouteId(option.id);
              }}
              style={styles.selectRoute}
            >
              <View style={styles.summary}>
                {isRecommended ? (
                  <Text style={styles.recommendedText}>●  {option.name}</Text>
                ) : (
                  <Text style={[styles.type, option.name === 'Fastest' && styles.fast]}>{option.name}</Text>
                )}
              </View>
              <View style={styles.summary}>
                <Text style={[styles.minutes, isRecommended && styles.whiteText]}>{option.minutes} min</Text>
                <Text style={[styles.arrival, isRecommended && styles.recommendedMuted]}>Arrive {option.arrivalAt}</Text>
              </View>
              <RouteLegsBar legs={option.legs} walkMinutes={option.walkMinutes} isRecommended={isRecommended} />
              <Text style={[styles.type, isRecommended && styles.recommendedText]}>Bus in {option.nextBusMinutes} min</Text>
            </FeedbackPressable>
            {!isSelected && (
              <View style={[styles.warningRow, isRecommended && styles.recommendedWarningRow]}>
                <Text accessible={false} style={[styles.infoIcon, isRecommended && styles.recommendedInfoIcon]}>i</Text>
                <Text style={[styles.warning, isRecommended && styles.recommendedMuted]}>Missed it? Arrive {option.missedBusDelayMinutes} min later</Text>
              </View>
            )}
          </Animated.View>
        );
      })}
      {selectedRoute && trip && (
        <Animated.View layout={morph.layout} entering={morph.entering}>
          <RouteItineraryCard
            origin={departure ?? trip.origin}
            departuresAt={selectedRoute.legs.find((l): l is Extract<typeof l, { boardAt: string }> => 'boardAt' in l)?.boardAt ?? '9:41'}
            destinationName={trip.destination.name}
            arrivalAt={selectedRoute.arrivalAt}
            legs={selectedRoute.legs}
          />
        </Animated.View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 11 },
  map: { height: 148, borderRadius: 18, overflow: 'hidden', backgroundColor: '#e3e8de' },
  mapExpanded: { height: 184 },
  arrival: { color: '#3f4b43', fontSize: 13, fontWeight: '600' },
  heading: typography.title,
  muted: { ...typography.hint, fontSize: 13 },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderColor: colors.border, borderWidth: 1, padding: 12, gap: 7 },
  recommendedCard: { backgroundColor: '#19241e', borderColor: '#35473e' },
  whiteText: { color: colors.white },
  recommendedMuted: { color: '#b9cbbd' },
  recommendedWalk: { backgroundColor: '#2a3b32', color: '#e5efe8' },
  recommendedWarningRow: { backgroundColor: '#223029' },
  recommendedInfoIcon: { borderColor: '#72df95', color: '#72df95' },
  selectRoute: { gap: 7 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  type: { color: '#176a41', fontSize: 12, fontWeight: '700' },
  recommendedText: { color: '#72df95', fontSize: 12, fontWeight: '700' },
  fast: { color: '#905610' },
  minutes: { fontSize: 25, fontWeight: '800', color: '#202020' },
  legs: { flexDirection: 'row', gap: 5 },
  leg: { overflow: 'hidden', minWidth: 26, paddingVertical: 5, paddingHorizontal: 4, borderRadius: 8, textAlign: 'center', color: '#fff', fontSize: 11, fontWeight: '700' },
  walk: { backgroundColor: '#ececec', color: '#363936' },
  bus: { backgroundColor: '#3566ae' },
  rail: { backgroundColor: '#ad2847' },
  warningRow: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#f0f2ef', borderRadius: 9, padding: 7 },
  warning: { flexShrink: 1, color: '#505a51', fontSize: 12 },
  infoIcon: { overflow: 'hidden', width: 17, height: 17, borderRadius: 9, borderWidth: 1, borderColor: '#657268', textAlign: 'center', lineHeight: 15, color: '#425447', fontSize: 11, fontWeight: '800' },
});
