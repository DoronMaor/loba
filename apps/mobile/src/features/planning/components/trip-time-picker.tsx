import { typeSize, typeWeight } from '@/theme/typography';
import { atlas, colors, radii, spacing, typography } from '@/theme/index';
import { type ComponentRef, memo, useCallback, useMemo, useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, currentMinute, parseTime, sameLocalDay, type TripTime } from '@/lib/time/trip-time';
import { AtlasHeading, atlasCopy as t } from '@/components/ui/fold-atlas';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { adjustmentDelta, wheelAccessibility, wheelDigits } from '../lib/wheel-accessibility';
import { transitDay } from '../lib/planning-labels';
import { SheetScroll } from '../lib/planning-sheet-controls';
import { PlanningSheet } from './planning-sheet';
import { PlanningButton } from './planning-ui';

const ROW_HEIGHT = 44;
const VISIBLE_ROWS = 5;
const DRUM_HEIGHT = ROW_HEIGHT * VISIBLE_ROWS;
const DRUM_PAD = ROW_HEIGHT * 2;
const HOUR_ITEMS = Array.from({ length: 24 }, (_, i) => wheelDigits(i));
const MINUTE_ITEMS = Array.from({ length: 60 }, (_, i) => wheelDigits(i));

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
    <PlanningSheet open={open} height={height} dismissLabel={t('Dismiss trip time', 'סגירת בחירת זמן')} onDismiss={finish}>
      {({ dismiss }) => (
        <TimeForm schedule={schedule} stage={stage} dismiss={dismiss} />
      )}
    </PlanningSheet>
  );
}

const DrumRow = memo(function DrumRow({
  label,
  selected,
  align,
  testID,
  onPress,
}: {
  label: string;
  selected: boolean;
  align: 'left' | 'center';
  testID: string;
  onPress: () => void;
}) {
  return (
    <Pressable testID={testID} style={[styles.drumRow, align === 'left' && styles.drumRowLeft]} onPress={onPress}>
      <Text numberOfLines={1} style={[styles.drumText, selected && styles.drumTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
});

const NativeDrum = memo(function NativeDrum({
  items,
  selectedIndex,
  onSelect,
  idPrefix,
  align = 'center',
  flex = 1,
  accessibilityProps,
  onStep,
}: {
  items: readonly string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  idPrefix: string;
  align?: 'left' | 'center';
  flex?: number;
  accessibilityProps: Record<string, unknown>;
  onStep: (delta: number) => void;
}) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const initialized = useRef(false);

  const syncScroll = useCallback((index: number, animated: boolean) => {
    scrollRef.current?.scrollTo?.({ y: index * ROW_HEIGHT, animated });
  }, []);

  const commitOffset = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const raw = Math.round(event.nativeEvent.contentOffset.y / ROW_HEIGHT);
    const clamped = Math.max(0, Math.min(items.length - 1, raw));
    if (clamped !== selectedIndex) onSelect(clamped);
  }, [items.length, onSelect, selectedIndex]);

  const handlePress = useCallback((index: number) => {
    if (index !== selectedIndex) onSelect(index);
    syncScroll(index, true);
  }, [onSelect, selectedIndex, syncScroll]);

  return (
    <View
      style={[styles.drumCol, { flex }]}
      {...accessibilityProps}
      onAccessibilityAction={({ nativeEvent }) => {
        const delta = adjustmentDelta(nativeEvent.actionName);
        if (!delta) return;
        onStep(delta);
      }}
    >
      <ScrollView
        ref={scrollRef}
        testID={`${idPrefix}-drum`}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW_HEIGHT}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: selectedIndex * ROW_HEIGHT }}
        contentContainerStyle={styles.drumContent}
        onLayout={() => {
          if (initialized.current) return;
          initialized.current = true;
          syncScroll(selectedIndex, false);
        }}
        onMomentumScrollEnd={commitOffset}
        onScrollEndDrag={commitOffset}
      >
        {items.map((label, index) => (
          <DrumRow
            key={index}
            testID={`${idPrefix}-${index}`}
            label={label}
            selected={index === selectedIndex}
            align={align}
            onPress={() => handlePress(index)}
          />
        ))}
      </ScrollView>
    </View>
  );
});

export const TimeForm = memo(function TimeForm({ schedule, stage, dismiss, inPlanner = false }: {
  inPlanner?: boolean;
  schedule?: TripTime;
  stage: (value?: TripTime) => void;
  dismiss: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const [now] = useState(currentMinute);
  const days = useMemo(() => Array.from({ length: 8 }, (_, index) => addDays(now, index)), [now]);
  const dayLabels = useMemo(() => days.map((date) => transitDay(date, now)), [days, now]);

  const initial = new Date(Math.max(now, schedule?.at ?? now));
  const initialDayIndex = Math.max(0, days.findIndex((date) => sameLocalDay(initial.getTime(), date)));

  const [dayIndex, setDayIndex] = useState(initialDayIndex);
  const [mode, setMode] = useState(schedule?.mode ?? 'depart');
  const [hours, setHours] = useState(initial.getHours());
  const [minutes, setMinutes] = useState(initial.getMinutes());
  const [error, setError] = useState('');

  const changeDay = useCallback((index: number) => { setDayIndex(index); setError(''); }, []);
  const changeHours = useCallback((hour: number) => { setHours(hour); setError(''); }, []);
  const changeMinutes = useCallback((minute: number) => { setMinutes(minute); setError(''); }, []);

  function apply() {
    const at = parseTime(days[dayIndex] ?? now, String(hours), String(minutes));
    if (typeof at === 'string') return setError(at);
    stage({ mode, at });
    dismiss();
  }

  const TimeScroll = inPlanner ? ScrollView : SheetScroll;
  return (
    <TimeScroll contentContainerStyle={[styles.body, { paddingBottom: Math.max(24, bottom) }]}>
      <AtlasHeading eyebrow={t('Field notes / Schedule', 'אטלס / לוח זמנים')} title={t('Trip time', 'זמן הנסיעה')} />

      <View style={styles.segmentTrack} accessibilityRole="tablist">
        {(['depart', 'arrive'] as const).map((value) => {
          const selected = mode === value;
          return (
            <FeedbackPressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setMode(value)}
              style={[styles.segmentThumb, selected && styles.segmentThumbActive]}
            >
              <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                {value === 'depart' ? t('Depart at', 'יציאה בשעה') : t('Arrive by', 'הגעה עד')}
              </Text>
            </FeedbackPressable>
          );
        })}
      </View>

      <View style={styles.pickerCard}>
        <View pointerEvents="none" style={styles.selectionBand} />
        <View style={styles.drumsRow}>
          <NativeDrum
            idPrefix="Day"
            items={dayLabels}
            selectedIndex={dayIndex}
            onSelect={changeDay}
            align="left"
            flex={1.8}
            accessibilityProps={{
              accessible: true,
              accessibilityRole: 'adjustable',
              accessibilityLabel: t('Date', 'תאריך'),
              accessibilityValue: { min: 0, max: days.length - 1, now: dayIndex, text: dayLabels[dayIndex] },
              accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
            }}
            onStep={(delta) => changeDay(Math.max(0, Math.min(days.length - 1, dayIndex + delta)))}
          />
          <NativeDrum
            idPrefix="Hours"
            items={HOUR_ITEMS}
            selectedIndex={hours}
            onSelect={changeHours}
            flex={0.85}
            accessibilityProps={wheelAccessibility('Hours', hours)}
            onStep={(delta) => changeHours((hours + delta + 24) % 24)}
          />
          <Text style={styles.colon} aria-hidden>:</Text>
          <NativeDrum
            idPrefix="Minutes"
            items={MINUTE_ITEMS}
            selectedIndex={minutes}
            onSelect={changeMinutes}
            flex={0.85}
            accessibilityProps={wheelAccessibility('Minutes', minutes)}
            onStep={(delta) => changeMinutes((minutes + delta + 60) % 60)}
          />
        </View>
      </View>

      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

      <View style={styles.actions}>
        <PlanningButton label={t('Apply', 'אישור')} onPress={apply} />
        <FeedbackPressable
          accessibilityRole="button"
          style={styles.resetButton}
          onPress={() => { stage(); dismiss(); }}
        >
          <Text style={styles.resetLabel}>{t('Leave now', 'יציאה עכשיו')}</Text>
        </FeedbackPressable>
      </View>
    </TimeScroll>
  );
});

const styles = StyleSheet.create({
  body: { width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: atlas.paper, paddingHorizontal: atlas.gutter, paddingTop: spacing.xs, gap: spacing.lg },
  segmentTrack: { flexDirection: 'row', backgroundColor: atlas.soft, borderRadius: radii.md, padding: 3, gap: 3 },
  segmentThumb: { flex: 1, minHeight: 38, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
  segmentThumbActive: { backgroundColor: atlas.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule, shadowColor: colors.ink, shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segmentText: { ...typography.body, fontSize: typeSize.label, fontWeight: typeWeight.medium, color: atlas.muted },
  segmentTextActive: { color: atlas.ink, fontWeight: typeWeight.semibold },
  pickerCard: { height: DRUM_HEIGHT, justifyContent: 'center', borderRadius: radii.lg, backgroundColor: atlas.paper, borderWidth: 1, borderColor: atlas.rule, paddingHorizontal: 10, overflow: 'hidden' },
  selectionBand: { position: 'absolute', left: 8, right: 8, top: DRUM_PAD, height: ROW_HEIGHT, borderRadius: radii.sm, backgroundColor: atlas.soft },
  drumsRow: { flexDirection: 'row', direction: 'ltr', alignItems: 'center', height: DRUM_HEIGHT },
  drumCol: { height: DRUM_HEIGHT },
  drumContent: { paddingVertical: DRUM_PAD },
  drumRow: { height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  drumRowLeft: { alignItems: 'flex-start', paddingLeft: 10 },
  drumText: { fontSize: 19, fontWeight: typeWeight.medium, color: atlas.muted, opacity: 0.55, fontVariant: ['tabular-nums'] },
  drumTextSelected: { fontSize: 21, fontWeight: typeWeight.semibold, color: atlas.ink, opacity: 1 },
  colon: { fontSize: 20, fontWeight: typeWeight.bold, color: atlas.ink, paddingHorizontal: 2 },
  error: { color: colors.danger, textAlign: 'center', fontSize: typeSize.label },
  actions: { gap: 6 },
  resetButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  resetLabel: { ...typography.body, fontWeight: typeWeight.semibold, color: atlas.muted },
});
