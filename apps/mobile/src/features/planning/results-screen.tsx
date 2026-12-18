import { RouteMapPreview } from './route-map-preview';
import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii, typography } from '@/theme';
import { listPreviewRoutes } from '@/api/planning';
import { BackButton } from '@/components/back-button';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { PlanningViewport } from './planning-ui';

type Preview = Awaited<ReturnType<typeof listPreviewRoutes>>;

export function ResultsScreen() {
  const { top } = useSafeAreaInsets();
  const { destinationId, origin, pickup, dropoff } = useLocalSearchParams<{ destinationId: string; origin?: string; pickup?: string; dropoff?: string }>();
  const [preview, setPreview] = useState<Preview>();
  const [pending, setPending] = useState(true);

  useEffect(() => {
    if (!destinationId) { setPending(false); return; }
    let active = true;
    setPending(true);
    void listPreviewRoutes(destinationId, { origin, pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1' }).then(
      (value) => { if (active) { setPreview(value); setPending(false); } },
      () => { if (active) { setPreview(undefined); setPending(false); } },
    );
    return () => { active = false; };
  }, [destinationId, origin, pickup, dropoff]);

  const trip = preview?.trip;
  const options = preview?.routes ?? [];
  const departure = trip?.origin ?? origin;

  return (
    <PlanningViewport neutral>
      <ScrollView style={styles.list} contentContainerStyle={[styles.content, { paddingTop: top + 12 }]}>
        {preview && <View pointerEvents="none" style={styles.map}><RouteMapPreview geometry={preview.headlineGeometry} /></View>}
        <Text accessibilityRole="header" style={styles.heading}>{trip?.destination.name ?? 'Route options'}</Text>
        <Text style={styles.muted}>{departure ? departure + ' · ' : ''}Leave now · Sample routes</Text>
        {pending && <ActivityIndicator color="#202020" />}
        {!pending && !trip && <Text style={styles.muted}>No preview routes are available. Choose another destination.</Text>}
        {options.map((option) => {
          return (
            <View key={option.id} style={styles.card}>
              <FeedbackPressable testID={'route-' + option.id} accessibilityRole="button" onPress={() => {
                if (!trip) return;

                router.push({ pathname: '/plan/details', params: { destinationId: trip.destination.id, routeId: option.id, origin: departure ?? trip.origin, pickup, dropoff } });
              }} style={styles.selectRoute}>
                <View style={styles.summary}>
                  <Text style={[styles.type, option.name === 'Fastest' && styles.fast]}>{option.name}</Text>
                </View>
                <View style={styles.summary}><Text style={styles.minutes}>{option.minutes} min</Text><Text style={styles.arrival}>Arrive {option.arrivalAt}</Text></View>
                <View style={styles.legs}>
                  <Text style={[styles.leg, styles.walk]}>{option.walkMinutes}m</Text>
                  {option.pickupMinutes > 0 && <Text style={[styles.leg, styles.walk]}>Pickup</Text>}
                  <Text style={[styles.leg, styles.bus]}>{option.line}</Text>
                  {option.transferLine && <Text style={[styles.leg, styles.rail]}>{option.transferLine}</Text>}
                  {option.dropoffMinutes > 0 && <Text style={[styles.leg, styles.walk]}>Drop-off</Text>}
                </View>
                <Text style={styles.type}>Bus in {option.nextBusMinutes} min</Text>
              </FeedbackPressable>
              <View style={styles.warningRow}>
                <Text accessible={false} style={styles.infoIcon}>i</Text>
                <Text style={styles.warning}>Missed it? Arrive {option.missedBusDelayMinutes} min later</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <BackButton fallbackHref="/plan" />
    </PlanningViewport>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, minHeight: 0 },
  content: { padding: 16, gap: 11 },
  map: { height: 148, borderRadius: 18, overflow: 'hidden', backgroundColor: '#e3e8de' },
  arrival: { color: '#3f4b43', fontSize: 13, fontWeight: '600' },
  heading: typography.title,
  muted: { ...typography.hint, fontSize: 13 },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderColor: colors.border, borderWidth: 1, padding: 12, gap: 7 },
  selectRoute: { gap: 7 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  type: { color: '#176a41', fontSize: 12, fontWeight: '700' },
  fast: { color: '#905610' },
  minutes: { fontSize: 25, fontWeight: '800', color: '#202020' },
  legs: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  leg: { overflow: 'hidden', flexGrow: 1, padding: 4, borderRadius: 8, textAlign: 'center', color: '#fff', fontSize: 11, fontWeight: '700' },
  walk: { backgroundColor: '#ececec', color: '#363936' },
  bus: { backgroundColor: '#3566ae' },
  rail: { backgroundColor: '#ad2847' },
  warningRow: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#f0f2ef', borderRadius: 9, padding: 7 },
  warning: { flexShrink: 1, color: '#505a51', fontSize: 12 },
  infoIcon: { overflow: 'hidden', width: 17, height: 17, borderRadius: 9, borderWidth: 1, borderColor: '#657268', textAlign: 'center', lineHeight: 15, color: '#425447', fontSize: 11, fontWeight: '800' },
});
