import { isRail, transportLabels } from '@/api/transport-mode';
import { I18nManager, StyleSheet, Text, View } from 'react-native';
import type { PreviewRoute } from '@/api/planning';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';
import { colors, radii, spacing, typography } from '@/theme';

export function RouteOption({ route, baseline, arriveBy, onSelect }: {
  route: PreviewRoute;
  baseline?: number;
  arriveBy?: boolean;
  onSelect?: () => void;
}) {
  const { departuresAt } = route;
  const overnight = new Date(route.departure).toDateString() !== new Date(route.arrival).toDateString();
  const recommended = route.id === 'recommended';
  const difference = baseline === undefined ? 0 : route.minutes - baseline;
  const comparison = difference ? `${Math.abs(difference)} min ${difference > 0 ? 'longer' : 'faster'}` : '';
  const access = route.pickupMinutes + route.walkMinutes;
  const tight = route.nextBusMinutes < access;
  const bus = route.legs.find((leg) => leg.kind === 'bus');
  const boarding = bus && 'boardAt' in bus ? 'Bus at ' + bus.boardAt : 'Bus in ' + route.nextBusMinutes + ' min';
  const connection = route.legs.find(leg => isRail(leg.kind))?.kind;
  const transfers = route.transferLine ? '1 transfer' : 'No transfers';
  const steps = route.legs.filter((leg) => leg.kind !== 'transfer');
  const warning = tight
    ? `Needs ${access} min to reach the stop. Next bus adds ${route.missedBusDelayMinutes} min.`
    : !onSelect ? `Miss this bus? Arrive ${route.missedBusDelayMinutes} min later.` : '';
  const summary = (
    <>
      <View style={styles.row}>
        <View style={styles.name}>
          {recommended && <Icon name="check" size={17} color={colors.accent} />}
          <Text style={[styles.title, recommended && styles.recommended]}>{route.name}</Text>
        </View>
        {!!comparison && <Text style={styles.secondary}>{comparison}</Text>}
      </View>
      <View style={styles.row}>
        <Text style={styles.duration}>{route.minutes} min</Text>
        <View style={styles.times}>
          <Text style={styles.secondary}>{overnight && arriveBy ? 'Previous day ' : ''}{departuresAt}</Text>
          <Text style={styles.secondary}>{I18nManager.isRTL ? '←' : '→'}</Text>
          <Text style={styles.arrival}>{route.arrivalAt}{overnight && !arriveBy ? ' +1' : ''}</Text>
        </View>
      </View>
      <View style={styles.steps}>
        {steps.map((leg, index) => (
          <View key={index} style={styles.step}>
            {index > 0 && <Text style={styles.separator}>{I18nManager.isRTL ? '‹' : '›'}</Text>}
            {'line' in leg ? (
              <View style={[styles.badge, isRail(leg.kind) && styles.rail]}>
                <Icon name={leg.kind} size={17} color={colors.white} />
                <Text style={styles.line}>{leg.line}</Text>
              </View>
            ) : leg.kind === 'private' ? (
              <Text style={styles.note}>{index === 0 ? 'Pickup' : 'Drop-off'} {leg.duration} min</Text>
            ) : (
              <>
                <Icon name="walk" size={18} color={colors.inkMuted} />
                <Text style={styles.note}>{leg.duration} min</Text>
              </>
            )}
          </View>
        ))}
      </View>
      <View style={styles.row}>
        <Text style={[styles.note, tight && styles.caution]}>{boarding}</Text>
        <Text style={styles.note}>{transfers}{connection && isRail(connection) ? ' · ' + transportLabels[connection] : ''}</Text>
      </View>
      {!!warning && <Text style={[styles.warning, tight && styles.caution]}>{warning}</Text>}
    </>
  );
  const style = [styles.card, recommended && styles.primary];
  const label = [
    route.name, route.minutes + ' minutes', 'Depart ' + departuresAt + (overnight && arriveBy ? ' previous day' : ''), 'Arrive ' + route.arrivalAt + (overnight && !arriveBy ? ' next day' : ''),
    ...steps.map((leg) => 'line' in leg ? transportLabels[leg.kind] + ' ' + leg.line : leg.label),
    transfers, boarding, comparison, warning,
  ].filter(Boolean).join('. ');
  return onSelect ? (
    <FeedbackPressable testID={'route-' + route.id} accessibilityRole="button"
      accessibilityLabel={label} accessibilityHint="Show the map and itinerary" style={style} onPress={onSelect}>
      {summary}
    </FeedbackPressable>
  ) : <View style={style}>{summary}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderColor: colors.border, borderWidth: 1, padding: spacing.md, gap: spacing.xs },
  primary: { borderColor: colors.borderSoft },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
  name: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  title: typography.body,
  recommended: { color: colors.accent },
  duration: { ...typography.title, fontVariant: ['tabular-nums'] },
  times: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
  secondary: { ...typography.description, fontVariant: ['tabular-nums'] },
  arrival: { ...typography.cardTitle, fontVariant: ['tabular-nums'] },
  steps: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, paddingVertical: 2 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  separator: { color: colors.inkSubtle, fontSize: 18, marginEnd: 3 },
  badge: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bus, borderRadius: radii.sm, paddingHorizontal: 8, paddingVertical: 4, gap: 4 },
  rail: { backgroundColor: colors.rail },
  line: { ...typography.body, color: colors.white, fontWeight: '700', writingDirection: 'ltr' },
  note: { ...typography.description, fontSize: 13 },
  warning: { ...typography.description, fontSize: 13, lineHeight: 18 },
  caution: { color: colors.warning, fontWeight: '600' },
});
