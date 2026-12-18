import { playHaptic } from '@/components/selection-feedback';
import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '@/animations/motion-preferences';
import { colors, radii, spacing, typography } from '@/theme';
import { getPreviewRoute, type RouteLeg } from '@/api/planning';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { PlanningButton } from './planning-ui';
import { RouteMapPreview } from './route-map-preview';
import { useActiveJourney } from '@/features/journey/active-journey-context';

type Preview = Awaited<ReturnType<typeof getPreviewRoute>>;
type Transit = Extract<RouteLeg, { line: string }>;

function TimelineStop({ label, time, instruction, kind }: {
  label: string;
  time: string;
  instruction?: string;
  kind?: 'bus' | 'rail';
}) {
  return (
    <View style={styles.stopRow}>
      <View
        style={[
          styles.marker,
          instruction && styles.transitMarker,
          kind === 'rail' && { borderColor: colors.rail },
        ]}
      />
      <View style={styles.stopName}>
        {instruction && (
          <Text style={[styles.instruction, kind === 'rail' && { color: colors.rail }]}>
            {instruction}
          </Text>
        )}
        <Text style={styles.stop}>{label}</Text>
      </View>
      <Text style={styles.time}>{time}</Text>
    </View>
  );
}

function TransitLeg({ leg }: { leg: Transit }) {
  const isRail = leg.kind === 'rail';
  return (
    <View style={styles.leg}>
      <TimelineStop label={leg.from} time={leg.boardAt} instruction="BOARD" kind={leg.kind} />
      <FeedbackPressable
        accessibilityRole="button"
        accessibilityLabel={`View line ${leg.line} details`}
        onPress={() => router.push({ pathname: '/lines/[id]', params: { id: leg.line } })}
        style={[styles.transitPill, { backgroundColor: isRail ? colors.rail : colors.blue }]}
      >
        <Icon name="bus" color={colors.white} size={18} />
        <Text style={styles.line}>{leg.line}</Text>
        <Text style={styles.legTime}>{leg.minutes} min · {leg.stops} stops</Text>
        <Text style={styles.chevron}>›</Text>
      </FeedbackPressable>
      <TimelineStop label={leg.to} time={leg.alightAt} instruction="GET OFF" kind={leg.kind} />
    </View>
  );
}

export function RouteLegsBar({ legs, walkMinutes, isRecommended }: {
  legs: RouteLeg[];
  walkMinutes: number;
  isRecommended?: boolean;
}) {
  return (
    <View style={styles.legsBar}>
      {legs
        .filter((leg) => leg.kind !== 'transfer')
        .map((leg, index) => {
          const minutes = 'minutes' in leg
            ? leg.minutes
            : Number(leg.label.match(/(\d+)\s*min/)?.[1] ?? walkMinutes);
          const label = 'line' in leg
            ? leg.line
            : leg.kind === 'private'
              ? (leg.label.includes('to transit') ? 'Pickup' : 'Drop-off')
              : `${minutes}m`;
          const tone = leg.kind === 'bus'
            ? styles.busBar
            : leg.kind === 'rail'
              ? styles.railBar
              : isRecommended
                ? styles.recommendedWalkBar
                : styles.walkBar;
          return (
            <Text
              key={`${leg.kind}-${index}`}
              numberOfLines={1}
              style={[styles.legChip, tone, { flex: Math.max(minutes, 3) }]}
            >
              {label}
            </Text>
          );
        })}
    </View>
  );
}

export function RouteItineraryCard({ origin, departuresAt, destinationName, arrivalAt, legs }: {
  origin: string;
  departuresAt: string;
  destinationName: string;
  arrivalAt: string;
  legs: RouteLeg[];
}) {
  return (
    <View style={styles.timelineCard}>
      <Text style={styles.sectionEyebrow}>ITINERARY</Text>
      <View style={styles.timeline}>
        <TimelineStop label={origin} time={departuresAt} />
        {legs.map((leg, index) => 'line' in leg ? (
          <TransitLeg key={index} leg={leg} />
        ) : (
          <Text key={index} style={[styles.note, leg.kind === 'transfer' && styles.transfer]}>{leg.label}</Text>
        ))}
        <TimelineStop label={destinationName} time={arrivalAt} />
      </View>
    </View>
  );
}

export function RouteDetailsScreen() {
  const { destinationId, routeId, origin, pickup, dropoff } = useLocalSearchParams<{ destinationId?: string; routeId?: string; origin?: string; pickup?: string; dropoff?: string }>();
  const [preview, setPreview] = useState<Preview>();
  const [loading, setLoading] = useState(Boolean(destinationId && routeId));
  const { startJourney } = useActiveJourney();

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

  const isRecommended = preview?.route.id === 'recommended';
  const reducedMotion = useReducedMotion();
  const mapReveal = useSharedValue(0);
  const summaryReveal = useSharedValue(0);
  const itineraryReveal = useSharedValue(0);

  useEffect(() => {
    if (!preview || reducedMotion === null) return;
    if (reducedMotion) {
      mapReveal.value = 1;
      summaryReveal.value = 1;
      itineraryReveal.value = 1;
      return;
    }
    const config = { duration: 240, easing: Easing.out(Easing.cubic) };
    mapReveal.value = withTiming(1, config);
    summaryReveal.value = withDelay(55, withTiming(1, config));
    itineraryReveal.value = withDelay(110, withTiming(1, config));
  }, [preview, reducedMotion, mapReveal, summaryReveal, itineraryReveal]);

  const mapAnimatedStyle = useAnimatedStyle(() => ({
    opacity: mapReveal.value,
    transform: [{ scale: interpolate(mapReveal.value, [0, 1], [0.96, 1]) }],
  }));
  const summaryAnimatedStyle = useAnimatedStyle(() => ({
    opacity: summaryReveal.value,
    transform: [{ translateY: interpolate(summaryReveal.value, [0, 1], [16, 0]) }],
  }));
  const itineraryAnimatedStyle = useAnimatedStyle(() => ({
    opacity: itineraryReveal.value,
    transform: [{ translateY: interpolate(itineraryReveal.value, [0, 1], [22, 0]) }],
  }));

  return (
    <Screen
      variant="floating"
      backFallback="/plan"
      contentStyle={styles.content}
      footer={preview ? (
        <PlanningButton
          label="Start ride"
          onPress={async () => {
            const started = await startJourney({
              destinationId: preview.trip.destination.id,
              routeId: preview.route.id,
              origin: preview.trip.origin,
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
      {loading && <ActivityIndicator color={colors.ink} />}
      {!loading && !preview && <Text style={styles.muted}>This route is unavailable. Return to route options to choose another.</Text>}
      {preview && <>
        <Animated.View pointerEvents="none" style={[styles.map, mapAnimatedStyle]}><RouteMapPreview geometry={preview.route.geometry} /></Animated.View>

        <Animated.View style={[styles.summaryCard, isRecommended && styles.recommendedCard, summaryAnimatedStyle]}>
          <View style={styles.summaryTop}>
            <Text style={[styles.badge, isRecommended && styles.recommendedBadge]}>
              {isRecommended ? `●  ${preview.route.name}` : preview.route.name}
            </Text>
            <Text style={[styles.arrive, isRecommended && styles.recommendedMuted]}>
              {preview.departuresAt} → {preview.route.arrivalAt}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text accessibilityRole="header" style={[styles.heading, isRecommended && styles.whiteText]}>
              {preview.trip.destination.name}
            </Text>
            <Text style={[styles.duration, isRecommended && styles.whiteText]}>{preview.route.minutes} min</Text>
          </View>
          <Text style={[styles.originLine, isRecommended && styles.recommendedMuted]}>
            From {preview.trip.origin} · Bus in {preview.route.nextBusMinutes} min
          </Text>
          <RouteLegsBar legs={preview.route.legs} walkMinutes={preview.route.walkMinutes} isRecommended={isRecommended} />
        </Animated.View>

        <Animated.View style={itineraryAnimatedStyle}>
          <RouteItineraryCard
            origin={preview.trip.origin}
            departuresAt={preview.departuresAt}
            destinationName={preview.trip.destination.name}
            arrivalAt={preview.route.arrivalAt}
            legs={preview.route.legs}
          />
        </Animated.View>
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 12 },
  map: { height: 184, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.mapBg },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 6,
  },
  recommendedCard: { backgroundColor: '#19241e', borderColor: '#35473e' },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { color: colors.green, fontSize: 12, fontWeight: '700' },
  recommendedBadge: { color: '#72df95' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  heading: { ...typography.title, fontSize: 22, flexShrink: 1 },
  duration: { ...typography.title, fontSize: 24 },
  whiteText: { color: colors.white },
  arrive: { ...typography.hint, fontWeight: '600', color: colors.inkMuted },
  recommendedMuted: { color: '#b9cbbd' },
  originLine: { ...typography.hint, fontSize: 13, color: colors.inkMuted },
  legsBar: { flexDirection: 'row', gap: 5, marginTop: 4 },
  legChip: { overflow: 'hidden', minWidth: 26, paddingVertical: 5, paddingHorizontal: 4, borderRadius: 8, textAlign: 'center', color: colors.white, fontSize: 11, fontWeight: '700' },
  walkBar: { backgroundColor: colors.surfaceSoft, color: colors.ink },
  recommendedWalkBar: { backgroundColor: '#2a3b32', color: '#e5efe8' },
  busBar: { backgroundColor: colors.blue },
  railBar: { backgroundColor: colors.rail },
  timelineCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 10,
  },
  sectionEyebrow: typography.eyebrow,
  timeline: { gap: 10 },
  leg: { gap: 8 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  marker: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink, marginHorizontal: 2 },
  transitMarker: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.blue },
  stopName: { flex: 1 },
  instruction: { color: colors.blue, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  stop: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  time: { ...typography.hint, fontWeight: '600', fontVariant: ['tabular-nums'] },
  muted: typography.hint,
  note: { marginLeft: 22, color: colors.inkMuted, fontSize: 13 },
  transfer: { color: colors.green, backgroundColor: colors.greenSoft, borderRadius: radii.sm, padding: 9, fontWeight: '700', overflow: 'hidden' },
  transitPill: {
    marginLeft: 22,
    height: 44,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  line: { color: colors.white, fontWeight: '800', fontSize: 16, flex: 1 },
  legTime: { color: colors.white, fontWeight: '700', fontSize: 12, opacity: 0.92 },
  chevron: { color: colors.white, fontSize: 18, fontWeight: '700', opacity: 0.8 },
});
