import { typeWeight } from '@/theme/typography';
import { transportColors, transportLabels } from '@/api/transport-mode';
import { router } from 'expo-router';
import { I18nManager, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import type { PreviewRoute, RouteLeg } from '@/api/planning';
import { dayLabel } from '@/api/trip-time';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';
import { colors, radii, spacing, typography } from '@/theme';
import { JourneyMapPreview } from './route-map-preview';

type Transit = Extract<RouteLeg, { line: string }>;

function Stop({ action, name, time, color = colors.ink, endpoint }: {
  action: string;
  name: string;
  time: string;
  color?: string;
  endpoint: 'start' | 'board' | 'exit' | 'end';
}) {
  return (
    <View accessible accessibilityLabel={`${action} ${name}, ${time}`} style={styles.row}>
      <View style={styles.track}>
        {endpoint !== 'start' && <View style={[styles.before, endpoint === 'exit' && { backgroundColor: color }]} />}
        {endpoint !== 'end' && <View style={[styles.after, endpoint === 'board' && { backgroundColor: color }]} />}
        <View style={[styles.dot, { borderColor: color }, (endpoint === 'start' || endpoint === 'end') && styles.endpoint]} />
      </View>
      <View style={styles.stop}>
        <Text style={[styles.action, { color }]}>{action}</Text>
        <Text style={styles.place}>{name}</Text>
      </View>
      <Text style={styles.time}>{time}</Text>
    </View>
  );
}

function TransitStep({ leg, route }: { leg: Transit; route: PreviewRoute }) {
  const color = transportColors[leg.kind];
  const service = transportLabels[leg.kind];
  return (
    <>
      <Stop endpoint="board" action="Board at" name={leg.from} time={leg.boardAt} color={color} />
      <View style={styles.row}>
        <View style={styles.track}><View style={[styles.line, { backgroundColor: color }]} /></View>
        <FeedbackPressable
          accessibilityRole="button"
          accessibilityLabel={`${service} ${leg.line}, ${leg.minutes} minutes, ${leg.stops} stops. View line details`}
          onPress={() => router.push({ pathname: '/lines/[id]', params: {
            id: leg.line, routeId: route.id, legId: leg.legId,
          } })}
          style={styles.service}
        >
          <View style={[styles.badge, { backgroundColor: color }]}>
            <Icon name={leg.kind} size={17} color={colors.white} />
            <Text style={styles.lineName}>{leg.line}</Text>
          </View>
          <Text style={styles.rideTime}>{service} · {leg.minutes} min · {leg.stops} stops</Text>
          <Text style={styles.chevron}>{I18nManager.isRTL ? '‹' : '›'}</Text>
        </FeedbackPressable>
      </View>
      <Stop endpoint="exit" action="Get off at" name={leg.to} time={leg.alightAt} color={color} />
    </>
  );
}

function Connection({ leg }: { leg: Exclude<RouteLeg, Transit> }) {
  const transfer = leg.kind === 'transfer';
  return (
    <View accessible accessibilityLabel={leg.label} style={styles.row}>
      <View style={styles.track}><View style={styles.line} /></View>
      <View style={[styles.connection, transfer && styles.transfer]}>
        {leg.kind !== 'private' && <Icon name="walk" size={18} color={transfer ? colors.accent : colors.inkMuted} />}
        <Text style={[styles.note, transfer && styles.transferText]}>{leg.label}</Text>
      </View>
    </View>
  );
}

export function RouteItinerary({ origin, destination, route }: {
  origin: string;
  destination: string;
  route: PreviewRoute;
}) {
  const overnight = new Date(route.departure).toDateString() !== new Date(route.arrival).toDateString();
  const access = route.pickupMinutes + route.walkMinutes;
  const first = route.legs.find(leg => 'line' in leg);
  const mode = first && transportLabels[first.kind].toLowerCase();
  const tight = !!first && access > route.nextBusMinutes;
  return (
    <>
      <View style={styles.map}>
        <JourneyMapPreview route={route} origin={origin} destination={destination} />
      </View>
      <View style={styles.card}>
        <Text style={styles.meta}>{dayLabel(route.departure)}</Text>
        <Text accessibilityRole="header" style={styles.destination}>{destination}</Text>
        <View style={styles.summary}>
          <Text style={styles.duration}>{route.minutes} min</Text>
          <Text style={styles.arrival}>Arrive {overnight ? dayLabel(route.arrival) + ' at ' : ''}{route.arrivalAt}</Text>
        </View>
        {tight && <Text style={styles.warning}>Allow {access} min to reach the stop. The {mode} leaves {route.nextBusMinutes} min after you start.</Text>}
        <View style={styles.timeline}>
          <Stop endpoint="start" action="Leave" name={origin} time={route.departuresAt} />
          {route.legs.map((leg, index) => 'line' in leg
            ? <TransitStep key={index} leg={leg} route={route} />
            : <Connection key={index} leg={leg} />)}
          <Stop endpoint="end" action={overnight ? 'Arrive · ' + dayLabel(route.arrival) : 'Arrive'} name={destination} time={route.arrivalAt} />
        </View>
        {first && <Text style={styles.delay}>Miss the first {mode}? Arrive {route.missedBusDelayMinutes} min later.</Text>}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  map: { height: 210, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.mapBg },
  card: { padding: spacing.md, backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border },
  meta: typography.hint,
  destination: { ...typography.sectionTitle, marginTop: 4 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.xs, marginTop: 4 },
  duration: { ...typography.title, fontVariant: ['tabular-nums'] },
  arrival: { ...typography.body, fontVariant: ['tabular-nums'] },
  warning: { ...typography.description, color: colors.warning, marginTop: spacing.sm },
  timeline: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.sm, paddingTop: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { width: 14, alignSelf: 'stretch', alignItems: 'center' },
  before: { position: 'absolute', top: 0, height: 20, width: 2, backgroundColor: colors.borderSoft },
  after: { position: 'absolute', top: 20, bottom: 0, width: 2, backgroundColor: colors.borderSoft },
  dot: { marginTop: 15, width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: colors.white },
  endpoint: { backgroundColor: colors.ink },
  line: { flex: 1, width: 2, backgroundColor: colors.borderSoft },
  stop: { flex: 1, gap: 2, paddingVertical: spacing.xs },
  action: { ...typography.hint, fontWeight: typeWeight.semibold },
  place: typography.body,
  time: { ...typography.body, fontVariant: ['tabular-nums'], writingDirection: 'ltr' },
  service: { flex: 1, flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  badge: { flexDirection: 'row', alignItems: 'center', borderRadius: radii.sm, paddingHorizontal: 8, paddingVertical: 5, gap: 4 },
  lineName: { ...typography.body, color: colors.white, writingDirection: 'ltr' },
  rideTime: { ...typography.description, flex: 1 },
  chevron: { ...typography.sectionTitle, color: colors.inkMuted },
  connection: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  transfer: { backgroundColor: colors.accentSoft, paddingHorizontal: spacing.sm, borderRadius: radii.sm, marginVertical: 4 },
  note: { ...typography.description, flex: 1 },
  transferText: { color: colors.accent, fontWeight: typeWeight.semibold },
  delay: { ...typography.hint, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
});
