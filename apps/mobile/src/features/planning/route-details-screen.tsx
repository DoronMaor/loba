import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { getPreviewRoute, type RouteLeg } from '@/api/planning';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';
import { PlanningButton, PlanningTop, PlanningViewport } from './planning-ui';
import { RouteMapPreview } from './route-map-preview';

type Preview = Awaited<ReturnType<typeof getPreviewRoute>>;
type Transit = Extract<RouteLeg, { line: string }>;

function TimelineStop({ label, time, instruction }: { label: string; time: string; instruction?: string }) {
  return (
    <View style={styles.stopRow}>
      <View style={[styles.marker, instruction && styles.transitMarker]} />
      <View style={styles.stopName}>
        {instruction && <Text style={styles.instruction}>{instruction}</Text>}
        <Text style={styles.stop}>{label}</Text>
      </View>
      <Text style={styles.muted}>{time}</Text>
    </View>
  );
}

function TransitLeg({ leg }: { leg: Transit }) {
  return (
    <View style={styles.leg}>
      <TimelineStop label={leg.from} time={leg.boardAt} instruction="BOARD" />
      <View style={styles.ribbon}>
        <Svg width="100%" height="100%" viewBox="0 0 400 40" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
          <Path d="M0 0h370l30 20-30 20H0Z" fill={leg.kind === 'rail' ? '#ad2847' : '#3566ae'} />
        </Svg>
        <Icon name="bus" color="#fff" size={20} />
        <Text style={styles.line}>{leg.line}</Text>
        <Text style={styles.legTime}>{leg.minutes} min · {leg.stops} stops</Text>
      </View>
      <TimelineStop label={leg.to} time={leg.alightAt} instruction="GET OFF" />
    </View>
  );
}

export function RouteDetailsScreen() {
  const { destinationId, routeId, origin, pickup, dropoff } = useLocalSearchParams<{ destinationId?: string; routeId?: string; origin?: string; pickup?: string; dropoff?: string }>();
  const { bottom } = useSafeAreaInsets();
  const [preview, setPreview] = useState<Preview>();
  const [loading, setLoading] = useState(Boolean(destinationId && routeId));

  useEffect(() => {
    if (!destinationId || !routeId) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    void getPreviewRoute(destinationId, routeId, { origin, pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1' }).then(
      (result) => { if (active) { setPreview(result); setLoading(false); } },
      () => { if (active) { setPreview(undefined); setLoading(false); } },
    );
    return () => { active = false; };
  }, [destinationId, routeId, origin, pickup, dropoff]);

  return (
    <PlanningViewport neutral>
      <PlanningTop inline>
        <FeedbackPressable accessibilityRole="button" style={styles.back} onPress={() => router.canGoBack() ? router.back() : router.replace('/plan')}>
          <Text style={styles.stop}>‹  Route options</Text>
        </FeedbackPressable>
      </PlanningTop>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {loading && <ActivityIndicator color="#202020" />}
        {!loading && !preview && <Text style={styles.muted}>This route is unavailable. Return to route options to choose another.</Text>}
        {preview && <>
          <View pointerEvents="none" style={styles.map}><RouteMapPreview geometry={preview.route.geometry} /></View>
          <Text accessibilityRole="header" style={styles.heading}>{preview.trip.destination.name}</Text>
          <View style={styles.summary}><Text style={styles.duration}>{preview.route.minutes} min</Text><Text style={styles.arrive}>Arrive {preview.route.arrivalAt}</Text></View>
          <View style={styles.timeline}>
            <TimelineStop label={preview.trip.origin} time={preview.departuresAt} />
            {preview.route.legs.map((leg, index) => 'line' in leg ? (
              <TransitLeg key={index} leg={leg} />
            ) : (
              <Text key={index} style={[styles.note, leg.kind === 'transfer' && styles.transfer]}>{leg.label}</Text>
            ))}
            <TimelineStop label={preview.trip.destination.name} time={preview.route.arrivalAt} />
          </View>
        </>}
      </ScrollView>
      {preview && <View style={[styles.footer, { paddingBottom: Math.max(bottom, 12) }]}>
        <PlanningButton label="Start ride" onPress={() => router.push({ pathname: '/journey', params: { destinationId: preview.trip.destination.id, routeId: preview.route.id, origin: preview.trip.origin, pickup, dropoff } })} />
      </View>}
    </PlanningViewport>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'center', minHeight: 44 },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 11 },
  map: { height: 182, borderRadius: 17, overflow: 'hidden', backgroundColor: '#e3e8de' },
  heading: { fontSize: 25, fontWeight: '800', color: '#202020' },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: -9 },
  duration: { color: '#202020', fontSize: 28, fontWeight: '800' },
  arrive: { color: '#202020', fontSize: 14 },
  muted: { color: '#626662', fontSize: 12 },
  timeline: { gap: 9, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#d7ded7', paddingTop: 10 },
  leg: { gap: 6 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  marker: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#202020', marginHorizontal: 2 },
  transitMarker: { backgroundColor: '#f9f9f9', borderWidth: 1.5, borderColor: '#3566ae' },
  stopName: { flex: 1 },
  instruction: { color: '#3566ae', fontSize: 10, fontWeight: '800' },
  stop: { color: '#202020', fontSize: 14, fontWeight: '700' },
  note: { marginLeft: 20, color: '#59655c', fontSize: 12 },
  transfer: { color: '#176a41', backgroundColor: '#e0eee3', borderRadius: 8, padding: 8, fontWeight: '700' },
  ribbon: { marginLeft: 20, height: 40, flexDirection: 'row', alignItems: 'center', paddingLeft: 10, paddingRight: 27, gap: 8 },
  line: { color: 'white', fontWeight: '800', fontSize: 17, flex: 1 },
  legTime: { color: 'white', fontWeight: '700', fontSize: 12 },
  footer: { paddingHorizontal: 14, paddingTop: 9, backgroundColor: '#f9f9f9' },
});
