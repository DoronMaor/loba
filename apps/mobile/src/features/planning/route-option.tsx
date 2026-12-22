import { typeSize, typeWeight } from '@/theme/typography';
import { ServiceBadge } from '@/components/service-badge';
import { transportLabels } from '@/api/transport-mode';
import { I18nManager, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import type { PreviewRoute, RouteFare } from '@/api/planning';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';
import { colors, radii, spacing, typography } from '@/theme';

const shekels = new Intl.NumberFormat(undefined, {
  style: 'currency', currency: 'ILS', currencyDisplay: 'narrowSymbol',
  minimumFractionDigits: 0, maximumFractionDigits: 2,
});

function fareLabel(fare: RouteFare | null | undefined) {
  if (!fare || fare.currency !== 'ILS' || !Number.isSafeInteger(fare.amountMinor) || fare.amountMinor < 0) return 'Fare unavailable';
  const amount = shekels.format(fare.amountMinor / 100);
  switch (fare.basis) {
    case 'sample': return 'Sample fare ' + amount;
    case 'estimate': return 'Est. fare ' + amount;
    case 'quoted': return amount;
    default: return 'Fare unavailable';
  }
}

export function RouteOption({ route, baseline, arriveBy, selected, onSelect }: {
  route: PreviewRoute;
  baseline?: number;
  arriveBy?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const { departuresAt } = route;
  const overnight = new Date(route.departure).toDateString() !== new Date(route.arrival).toDateString();
  const recommended = route.recommended;
  const difference = baseline === undefined ? 0 : route.minutes - baseline;
  const comparison = difference ? `${Math.abs(difference)} min ${difference > 0 ? 'longer' : 'faster'}` : '';
  const access = route.pickupMinutes + route.walkMinutes;
  const first = route.legs.find((leg) => 'line' in leg);
  const tight = !!first && route.nextBusMinutes < access;
  const mode = first && transportLabels[first.kind];
  const boarding = first ? mode + ' at ' + first.boardAt : '';
  const price = fareLabel(route.fare);
  const transfers = route.transferLine ? '1 transfer' : 'No transfers';
  const steps = route.legs.filter((leg) => leg.kind !== 'transfer');
  const warning = tight
    ? `Needs ${access} min to reach the stop. Next ${mode?.toLowerCase()} adds ${route.missedBusDelayMinutes} min.`
    : !onSelect && first ? `Miss this ${mode?.toLowerCase()}? Arrive ${route.missedBusDelayMinutes} min later.` : '';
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
              <ServiceBadge decorative={!!onSelect} mode={leg.kind} line={leg.line} />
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
        <Text style={styles.note}>{transfers} · <Text style={styles.fare}>{price}</Text></Text>
      </View>
      {!!warning && <Text style={[styles.warning, tight && styles.caution]}>{warning}</Text>}
    </>
  );
  const style = [styles.card, recommended && styles.primary];
  const label = [
    route.name, route.minutes + ' minutes', 'Depart ' + departuresAt + (overnight && arriveBy ? ' previous day' : ''), 'Arrive ' + route.arrivalAt + (overnight && !arriveBy ? ' next day' : ''),
    ...steps.map((leg) => 'line' in leg ? transportLabels[leg.kind] + ' ' + leg.line : leg.label),
    transfers, price, boarding, comparison, warning,
  ].filter(Boolean).join('. ');
  return onSelect ? (
    <FeedbackPressable testID={'route-' + route.id} accessibilityRole="button"
      accessibilityLabel={label} accessibilityState={{selected}} accessibilityHint="Show the map and itinerary" style={style} onPress={onSelect}>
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
  separator: { color: colors.inkSubtle, fontSize: typeSize.lead, marginEnd: 3 },
  fare: { color: colors.ink, fontWeight: typeWeight.semibold, fontVariant: ['tabular-nums'] },
  note: { ...typography.description, fontSize: typeSize.label },
  warning: { ...typography.description, fontSize: typeSize.label, lineHeight: 18 },
  caution: { color: colors.warning, fontWeight: typeWeight.semibold },
});
