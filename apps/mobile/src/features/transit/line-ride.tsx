
import { I18nManager, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import type { PlannedLineContext } from '@/api/planning';
import { dayLabel, minute } from '@/api/trip-time';
import { colors, radii, spacing, typography } from '@/theme';

type Ride = PlannedLineContext;
type Props = { ride: Ride; color: string };

export function LineRide({ ride, color }: Props) {
  const { leg, connection } = ride;
  const end = leg.boardTime + leg.minutes * minute;
  const overnight = new Date(end).toDateString() !== new Date(leg.boardTime).toDateString();
  return (
    <View style={[styles.card, {borderStartWidth: 3, borderStartColor: color}]}>
      <View style={styles.summary}>
        <Text accessibilityRole="header" style={styles.title}>Your ride</Text>
        <Text style={styles.label}>{leg.stops} stops · {leg.minutes} min</Text>
      </View>
      <Text style={styles.caption}>{dayLabel(leg.boardTime)} · {leg.boardAt} – {leg.alightAt}{overnight ? ' +1' : ''}</Text>
      <Text style={styles.endpoints}>{leg.from} {I18nManager.isRTL ? '←' : '→'} {leg.to}</Text>
      {connection && <Text style={styles.caption}>{connection.minutes} min to transfer to {connection.line} · Board at {connection.at}</Text>}
    </View>
  );
}


const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radii.lg, paddingVertical: spacing.md, overflow: 'hidden' },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs, flexWrap: 'wrap', paddingHorizontal: spacing.md },
  caption: { ...typography.description, marginHorizontal: spacing.md, marginTop: 3 },
  endpoints: { ...typography.body, marginHorizontal: spacing.md, marginTop: spacing.xs, marginBottom: spacing.sm },
  title: typography.cardTitle,
  label: typography.body,
});
