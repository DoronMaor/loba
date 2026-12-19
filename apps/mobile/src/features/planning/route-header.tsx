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
            <Icon name="pin" size={21} color="#237747" />
            <Text style={styles.place} numberOfLines={2}>{destination}</Text>
          </FeedbackPressable>
          <View pointerEvents="none" style={styles.connector} />
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Swap starting point and destination"
            onPress={swap} style={styles.swap}>
            <Icon name="swap" size={22} color="#fff" />
          </FeedbackPressable>
        </View>
      </View>
      <View style={styles.controls}>
        <FeedbackPressable accessibilityRole="button" accessibilityState={{ expanded }}
          onPress={() => setExpanded(true)} style={styles.time}>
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
  header: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 2 },
  controls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 },
  sample: { fontSize: 12, color: '#c5cacf' },
  row: { flexDirection: 'row', paddingStart: 52 },
  back: { top: 9, left: undefined, start: 12 },
  fields: { flex: 1, gap: 4, justifyContent: 'center' },
  field: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f7f8fa', minHeight: 44, borderRadius: 11, paddingVertical: 6, paddingStart: 12, paddingEnd: 56, gap: 10 },
  dot: { width: 15, height: 15, borderRadius: 8, marginHorizontal: 3, borderWidth: 4, borderColor: '#60666d' },
  connector: { position: 'absolute', start: 21.5, height: 26, width: 2, backgroundColor: '#c5cacf' },
  place: { flex: 1, fontSize: 15, fontWeight: '500', color: '#191c20' },
  swap: { position: 'absolute', end: 8, width: 44, height: 44, borderRadius: 14, backgroundColor: '#303338', alignItems: 'center', justifyContent: 'center' },
  time: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, flexShrink: 1 },
  timeText: { flexShrink: 1, color: '#fff', fontSize: 15, fontWeight: '600' },
  arrow: { fontSize: 17, color: '#fff' },
});
