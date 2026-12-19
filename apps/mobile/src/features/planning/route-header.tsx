import { buttons, colors, radii, spacing, typography } from '@/theme';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { clock, dayLabel, type TripTime } from '@/api/trip-time';
import { TripTimePicker } from './trip-time-picker';
import { BackButton } from '@/components/back-button';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';

export function RouteHeader({ origin, destination, schedule, edit, swap, changeTime }: {
  origin: string;
  destination: string;
  schedule?: TripTime;
  edit: (field: 'origin' | 'destination') => void;
  swap: () => void;
  changeTime: (schedule?: TripTime) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.header}>
      <BackButton fallbackHref="/plan" style={styles.back} />
      <View style={styles.row}>
        <View style={styles.fields}>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={'From: ' + origin}
            style={styles.field} onPress={() => edit('origin')}>
            <View style={styles.dot} />
            <Text style={styles.place} numberOfLines={2}>{origin}</Text>
          </FeedbackPressable>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={'To: ' + destination}
            style={styles.field} onPress={() => edit('destination')}>
            <Icon name="pin" size={21} color={colors.green} />
            <Text style={styles.place} numberOfLines={2}>{destination}</Text>
          </FeedbackPressable>
          <View pointerEvents="none" style={styles.divider} />
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Swap starting point and destination"
            onPress={swap} style={styles.swap}>
            <Icon name="swap" size={22} color={colors.ink} />
          </FeedbackPressable>
        </View>
      </View>
      <View style={styles.controls}>
        <FeedbackPressable accessibilityRole="button" accessibilityState={{ expanded }}
          onPress={() => setExpanded(true)} style={styles.time}>
          <Icon name="calendar" size={17} color={colors.inkMuted} />
          <Text style={styles.timeText}>{schedule
            ? `${schedule.mode === 'depart' ? 'Depart at' : 'Arrive by'} ${clock(schedule.at)} · ${dayLabel(schedule.at)}`
            : 'Leave now'}</Text>
          <Text style={styles.arrow}>▾</Text>
        </FeedbackPressable>
        <Text style={styles.sample}>Sample routes</Text>
      </View>
      {expanded && <TripTimePicker schedule={schedule} close={() => setExpanded(false)}
        onChange={(value) => { setExpanded(false); changeTime(value); }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs },
  controls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm },
  sample: typography.hint,
  row: { flexDirection: 'row', paddingStart: 50 },
  back: { top: 2, left: undefined, start: 0 },
  fields: { flex: 1, justifyContent: 'center', backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingVertical: spacing.xs, paddingStart: spacing.md, paddingEnd: 58, gap: spacing.sm },
  dot: { width: 13, height: 13, borderRadius: radii.pill, marginHorizontal: 4, borderWidth: 3, borderColor: colors.inkMuted },
  divider: { position: 'absolute', start: 45, end: 58, height: 1, backgroundColor: colors.border },
  place: { ...typography.body, flex: 1 },
  swap: { ...buttons.secondary, position: 'absolute', end: spacing.xs, width: 44, borderRadius: radii.pill },
  time: { ...buttons.secondary, flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.pill, flexShrink: 1 },
  timeText: { ...typography.body, fontSize: 14, flexShrink: 1 },
  arrow: { fontSize: 16, color: colors.inkMuted },
});
