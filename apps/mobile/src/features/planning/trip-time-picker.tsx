import { colors, radii, typography } from '@/theme';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, currentMinute, dayLabel, parseTime, type TripTime } from '@/api/trip-time';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { wheelRowHeight } from './wheel-geometry';
import { TimeWheel } from './time-wheel';
import { SheetScroll } from './planning-sheet-controls';
import { PlanningSheet } from './planning-sheet';
import { PlanningButton } from './planning-ui';

type TimePickerProps = {
  open?: boolean;
  schedule?: TripTime;
  close: () => void;
  onChange: (value?: TripTime) => void;
};

export function TripTimePicker({ open = true, schedule, onChange, close }: TimePickerProps) {
  const { height } = useWindowDimensions();
  const commit = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(0);
  const [preparedAt, setPreparedAt] = useState(currentMinute);
  // Refresh the closed draft at minute boundaries, never while the user is editing.
  useEffect(() => {
    if (open || !ready) return;
    const now = currentMinute();
    setPreparedAt(now);
    const timer = setTimeout(() => setPreparedAt(currentMinute()), Math.max(1, now + 60000 - Date.now()));
    return () => clearTimeout(timer);
  }, [open, ready, preparedAt]);

  // Prepare the native sheet after route results paint, before the first tap.
  useEffect(() => {
    if (Platform.OS === 'web' || ready) return;
    if (open) { setReady(true); return; }
    const id = requestIdleCallback(() => setReady(true));
    return () => cancelIdleCallback(id);
  }, [open, ready]);

  const finish = useCallback(() => {
    const save = commit.current;
    commit.current = null;
    close();
    save?.();
    setSession(previous => previous + 1);
  }, [close]);
  const stage = useCallback((value?: TripTime) => {
    commit.current = () => onChange(value);
  }, [onChange]);

  if (!open && !ready) return null;
  return (
    <PlanningSheet open={open} height={height} dismissLabel="Dismiss trip time" onDismiss={finish}>
      {({ dismiss }) => (
        <TimeForm key={`${session}-${preparedAt}`} schedule={schedule} stage={stage} dismiss={dismiss} />
      )}
    </PlanningSheet>
  );
}

const TimeForm = memo(function TimeForm({ schedule, stage, dismiss }: {
  schedule?: TripTime;
  stage: (value?: TripTime) => void;
  dismiss: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const [now] = useState(currentMinute);
  const initial = new Date(Math.max(now, schedule?.at ?? now));
  const [day, setDay] = useState(initial.getTime());
  const [mode, setMode] = useState(schedule?.mode ?? 'depart');
  const [hours, setHours] = useState(initial.getHours());
  const [minutes, setMinutes] = useState(initial.getMinutes());
  const [error, setError] = useState('');
  const changeHours = useCallback((hour: number) => { setHours(hour); setError(''); }, []);
  const changeMinutes = useCallback((minute: number) => { setMinutes(minute); setError(''); }, []);
  function apply() {
    const at = parseTime(day, String(hours), String(minutes));
    if (typeof at === 'string') return setError(at);
    stage({ mode, at });
    dismiss();
  }

  return (
    <SheetScroll contentContainerStyle={[styles.body, { paddingBottom: Math.max(20, bottom) }]}>
      <Text accessibilityRole="header" style={styles.heading}>Trip time</Text>
      <View style={styles.row}>
        {(['depart', 'arrive'] as const).map((value) => (
          <FeedbackPressable key={value} accessibilityRole="button" accessibilityState={{ selected: mode === value }}
            onPress={() => setMode(value)} style={[styles.choice, mode === value && styles.active]}>
            <Text style={[styles.label, mode === value && styles.light]}>{value === 'depart' ? 'Depart at' : 'Arrive by'}</Text>
          </FeedbackPressable>
        ))}
      </View>
      <View style={styles.days}>
        {Array.from({ length: 8 }, (_, index) => {
          const date = addDays(now, index);
          const selected = new Date(day).toDateString() === new Date(date).toDateString();
          return (
            <FeedbackPressable key={date} accessibilityRole="button" accessibilityState={{ selected }}
              onPress={() => { setDay(date); setError(''); }} style={[styles.day, selected && styles.active]}>
              <Text style={[styles.date, selected && styles.light]}>{dayLabel(date, now)}</Text>
            </FeedbackPressable>
          );
        })}
      </View>
      <View style={styles.clock}>
        <View pointerEvents="none" style={styles.selection} />
        <TimeWheel label="Hours" value={hours} onChange={changeHours} />
        <Text style={styles.heading}>:</Text>
        <TimeWheel label="Minutes" value={minutes} onChange={changeMinutes} />
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <PlanningButton label="Apply" onPress={apply} />
      <FeedbackPressable accessibilityRole="button" style={styles.link} onPress={() => { stage(); dismiss(); }}>
        <Text style={styles.label}>Leave now</Text>
      </FeedbackPressable>
    </SheetScroll>
  );
});

const styles = StyleSheet.create({
  body: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 12, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: { fontSize: 26, fontWeight: '800', color: colors.ink },
  label: typography.body,
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  choice: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 46, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  day: { flexBasis: '22%', flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radii.sm, backgroundColor: colors.surface },
  date: { fontSize: 13, fontWeight: '600', color: colors.ink },
  active: { backgroundColor: colors.darkElevated },
  light: { color: colors.white },
  clock: { flexDirection: 'row', direction: 'ltr', alignItems: 'center', justifyContent: 'center', gap: 10 },
  selection: { position: 'absolute', top: wheelRowHeight, height: wheelRowHeight, width: 216, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  error: { color: colors.danger, textAlign: 'center' },
});
