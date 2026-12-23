import { typeSize, typeWeight } from '@/theme/typography';
import { SelectionOption } from '@/components/ui/selection-option';
import { atlas, colors, radii, typography } from '@/theme/index';
import { memo, useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, currentMinute, parseTime, sameLocalDay, type TripTime } from '@/lib/time/trip-time';
import { AtlasHeading, atlasCopy as t } from '@/components/ui/fold-atlas';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { scaledWheelRow } from '../lib/wheel-geometry';
import { transitDay } from '../lib/planning-labels';
import { TimeWheel } from './time-wheel';
import { SheetScroll } from '../lib/planning-sheet-controls';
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
  const finish = useCallback(() => {
    const save = commit.current;
    commit.current = null;
    close();
    save?.();
  }, [close]);
  const stage = useCallback((value?: TripTime) => {
    commit.current = () => onChange(value);
  }, [onChange]);

  if (!open) return null;
  return (
    <PlanningSheet open={open} height={height} dismissLabel={t('Dismiss trip time','סגירת בחירת זמן')} onDismiss={finish}>
      {({ dismiss }) => (
        <TimeForm schedule={schedule} stage={stage} dismiss={dismiss} />
      )}
    </PlanningSheet>
  );
}

export const TimeForm = memo(function TimeForm({ schedule, stage, dismiss, inPlanner = false }: {
  inPlanner?: boolean;
  schedule?: TripTime;
  stage: (value?: TripTime) => void;
  dismiss: () => void;
}) {
  const rowHeight = scaledWheelRow(useWindowDimensions().fontScale);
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

  const TimeScroll = inPlanner ? ScrollView : SheetScroll;
  return (
    <TimeScroll contentContainerStyle={[styles.body, { paddingBottom: Math.max(20, bottom) }]}>
      <AtlasHeading compact eyebrow={t('Field notes / Schedule','אטלס / לוח זמנים')} title={t('Trip time','זמן הנסיעה')} />
      <View style={styles.row}>
        {(['depart', 'arrive'] as const).map((value) => (
          <SelectionOption key={value} selected={mode === value}
            onPress={() => setMode(value)} style={styles.choice}>
            {(color) => <Text style={[styles.label, { color }]}>{value === 'depart' ? t('Depart at','יציאה בשעה') : t('Arrive by','הגעה עד')}</Text>}
          </SelectionOption>
        ))}
      </View>
      <View style={styles.days}>
        {Array.from({ length: 8 }, (_, index) => {
          const date = addDays(now, index);
          const selected = sameLocalDay(day, date);
          return (
            <SelectionOption key={date} selected={selected}
              onPress={() => { setDay(date); setError(''); }} style={styles.day}>
              {(color) => <Text style={[styles.date, { color }]}>{transitDay(date, now)}</Text>}
            </SelectionOption>
          );
        })}
      </View>
      <View style={styles.clock}>
        <View pointerEvents="none" style={[styles.selection, {top:rowHeight,height:rowHeight}]} />
        <TimeWheel rowHeight={rowHeight} label="Hours" value={hours} onChange={changeHours} />
        <Text style={styles.heading}>:</Text>
        <TimeWheel rowHeight={rowHeight} label="Minutes" value={minutes} onChange={changeMinutes} />
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <PlanningButton label={t('Apply','אישור')} onPress={apply} />
      <FeedbackPressable accessibilityRole="button" style={styles.link} onPress={() => { stage(); dismiss(); }}>
        <Text style={styles.label}>{t('Leave now','יציאה עכשיו')}</Text>
      </FeedbackPressable>
    </TimeScroll>
  );
});

const styles = StyleSheet.create({
  body: { width: '100%', maxWidth: 480, alignSelf:'center', backgroundColor:atlas.paper, paddingHorizontal:atlas.gutter, paddingTop: 12, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: { fontSize: typeSize.display, fontWeight: typeWeight.extrabold, color: colors.ink },
  label: typography.body,
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  choice: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 46, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  day: { flexBasis: '22%', flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radii.sm, backgroundColor: colors.surface },
  date: { fontSize: typeSize.label, fontWeight: typeWeight.semibold, color: colors.ink },
  clock: { flexDirection: 'row', direction: 'ltr', alignItems: 'center', justifyContent: 'center', gap: 10 },
  selection: { position: 'absolute', width: 216, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  error: { color: colors.danger, textAlign: 'center' },
});
