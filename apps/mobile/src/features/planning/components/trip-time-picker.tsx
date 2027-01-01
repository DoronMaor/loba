import { CloseButton } from '@/components/ui/close-button';
import { typeSize, typeWeight } from '@/theme/typography';
import { radii, spacing, themedStyles } from '@/theme/index';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text as NativeText, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, currentMinute, parseTime, sameLocalDay, type TripTime } from '@/lib/time/trip-time';
import { useReducedMotion } from '@/animations/motion-preferences';
import { playHaptic } from '@/components/ui/selection-feedback';
import { AtlasHeading, atlasCopy as t } from '@/components/ui/fold-atlas';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { adjustmentDelta, wheelAccessibility, wheelDigits } from '../lib/wheel-accessibility';
import { useLanguage } from '@/i18n/interface-locale';
import { transitDay } from '../lib/planning-labels';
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
    <PlanningSheet open={open} contentPanning={false} height={height} dismissLabel={t('Dismiss trip time', 'סגירת בחירת זמן')} onDismiss={finish}>
      {({ dismiss }) => (
        <TimeForm schedule={schedule} stage={stage} dismiss={dismiss} />
      )}
    </PlanningSheet>
  );
}

const DrumRow = memo(function DrumRow({
  index,
  label,
  selected,
  align,
  numeric,
  testID,
  onPressIndex,
}: {
  index: number;
  label: string;
  selected: boolean;
  align: 'left' | 'right' | 'center';
  numeric: boolean;
  testID: string;
  onPressIndex: (index: number) => void;
}) {
  const styles = useStyles();
  const Label = numeric ? NativeText : Text;
  return (
    <Pressable
      testID={testID}
      unstable_pressDelay={0}
      style={[styles.drumRow, align === 'left' && styles.drumRowLeft, align === 'right' && styles.drumRowRight]}
      onPress={() => onPressIndex(index)}
    >
      <Label numberOfLines={1} adjustsFontSizeToFit={!numeric} style={[styles.drumText, selected && styles.drumTextSelected]}>
        {label}
      </Label>
    </Pressable>
  );
});

const NativeDrum = memo(function NativeDrum({
  items,
  selectedIndex,
  onSelect,
  idPrefix,
  align = 'center',
  numeric = false,
  flex = 1,
  accessibilityProps,
  onStep,
}: {
  items: readonly string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  idPrefix: string;
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  flex?: number;
  accessibilityProps: Record<string, unknown>;
  onStep: (delta: number) => void;
}) {
  const styles = useStyles();
  const listRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const selectedRef = useRef(selectedIndex);
  selectedRef.current = selectedIndex;
  const scrolledIndexRef = useRef(selectedIndex);
  const [initialOffset] = useState(() => ({ x: 0, y: selectedIndex * ROW_HEIGHT }));
  const snapToOffsets = useMemo(() => items.map((_, i) => i * ROW_HEIGHT), [items]);
  const reducedMotion = useReducedMotion();

  const settleAtOffset = useCallback((offsetY: number) => {
    const raw = Math.round(offsetY / ROW_HEIGHT);
    const clamped = Math.max(0, Math.min(items.length - 1, raw));
    const targetOffset = clamped * ROW_HEIGHT;
    scrolledIndexRef.current = clamped;
    if (Math.abs(offsetY - targetOffset) > 0.5) {
      listRef.current?.scrollTo({ y: targetOffset, animated: reducedMotion === false });
    }
    if (clamped !== selectedRef.current) {
      playHaptic('selection');
      onSelect(clamped);
    }
  }, [items.length, onSelect, reducedMotion]);

  const handleMomentumScrollEnd = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    settleAtOffset(event.nativeEvent.contentOffset.y);
  }, [settleAtOffset]);

  const handleScrollEndDrag = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const velocityY = event.nativeEvent.velocity?.y;
    if (velocityY === undefined || Math.abs(velocityY) < 0.01) {
      settleAtOffset(event.nativeEvent.contentOffset.y);
    }
  }, [settleAtOffset]);

  const handlePressIndex = useCallback((index: number) => {
    scrolledIndexRef.current = index;
    if (index !== selectedRef.current) {
      playHaptic('selection');
      onSelect(index);
    }
    listRef.current?.scrollTo({ y: index * ROW_HEIGHT, animated: reducedMotion === false });
  }, [onSelect, reducedMotion]);

  useEffect(() => {
    if (process.env.NODE_ENV === 'test' || scrolledIndexRef.current === selectedIndex) return;
    scrolledIndexRef.current = selectedIndex;
    listRef.current?.scrollTo({ y: selectedIndex * ROW_HEIGHT, animated: reducedMotion === false });
  }, [selectedIndex, reducedMotion]);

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
        ref={listRef}
        testID={`${idPrefix}-drum`}
        contentOffset={process.env.NODE_ENV === 'test' ? undefined : initialOffset}
        nestedScrollEnabled
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        snapToOffsets={snapToOffsets}
        snapToAlignment="start"
        snapToStart
        snapToEnd
        decelerationRate="fast"
        contentContainerStyle={styles.drumContent}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        onScrollEndDrag={handleScrollEndDrag}
      >
        {items.map((item, index) => (
          <DrumRow
            key={index}
            index={index}
            testID={`${idPrefix}-${index}`}
            label={item}
            selected={index === selectedIndex}
            align={align}
            numeric={numeric}
            onPressIndex={handlePressIndex}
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
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const [now] = useState(currentMinute);
  const days = useMemo(() => Array.from({ length: 8 }, (_, index) => addDays(now, index)), [now]);
  const hebrew = useLanguage() === 'he';
  const dayLabels = useMemo(() => days.map((date) => {
    const day = new Date(date);
    const weekday = hebrew
      ? ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'][day.getDay()]
      : day.toLocaleDateString('en-US', { weekday: 'short' });
    return weekday + ', ' + transitDay(date, now);
  }), [days, now, hebrew]);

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
  const stepDay = useCallback((delta: number) => {
    setDayIndex((prev) => {
      const next = Math.max(0, Math.min(days.length - 1, prev + delta));
      if (next !== prev) playHaptic('selection');
      return next;
    });
    setError('');
  }, [days.length]);
  const stepHours = useCallback((delta: number) => {
    playHaptic('selection');
    setHours((prev) => (prev + delta + 24) % 24);
    setError('');
  }, []);
  const stepMinutes = useCallback((delta: number) => {
    playHaptic('selection');
    setMinutes((prev) => (prev + delta + 60) % 60);
    setError('');
  }, []);

  const dayAccessibility = useMemo(() => ({
    accessible: true,
    accessibilityRole: 'adjustable',
    accessibilityLabel: t('Date', 'תאריך'),
    accessibilityValue: { min: 0, max: days.length - 1, now: dayIndex, text: dayLabels[dayIndex] },
    accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
  }), [dayIndex, dayLabels, days.length]);
  const hoursAccessibility = useMemo(() => wheelAccessibility('Hours', hours), [hours]);
  const minutesAccessibility = useMemo(() => wheelAccessibility('Minutes', minutes), [minutes]);

  function apply() {
    const at = parseTime(days[dayIndex] ?? now, String(hours), String(minutes));
    if (typeof at === 'string') {
      playHaptic('error');
      return setError(at);
    }
    playHaptic('light');
    stage({ mode, at });
    dismiss();
  }

  const dayDrum = (
    <NativeDrum
      idPrefix="Day"
      items={dayLabels}
      selectedIndex={dayIndex}
      onSelect={changeDay}
      align={hebrew ? 'right' : 'left'}
      flex={2.2}
      accessibilityProps={dayAccessibility}
      onStep={stepDay}
    />
  );

  return (
    <View style={[styles.body, { paddingBottom: Math.max(24, bottom) }]}>
      {!inPlanner && (
        <View style={styles.headerRow}>
          <View style={styles.headerTitle}>
            <AtlasHeading title={t('Trip time', 'זמן הנסיעה')} />
          </View>
          <CloseButton accessibilityLabel={t('Close', 'סגירה')} onPress={dismiss} />
        </View>
      )}

      <SegmentedControl<TripTime['mode']> role="tab" size="compact" value={mode} onChange={setMode}
        options={[
          {value: 'depart', label: t('Depart at', 'יציאה בשעה')},
          {value: 'arrive', label: t('Arrive by', 'הגעה עד')},
        ]} />

      <View style={styles.pickerCard}>
        <View pointerEvents="none" style={styles.selectionBand} />
        <View style={styles.drumsRow}>
          {!hebrew && dayDrum}
          <NativeDrum
            idPrefix="Hours"
            items={HOUR_ITEMS}
            selectedIndex={hours}
            onSelect={changeHours}
            numeric
            flex={0.85}
            accessibilityProps={hoursAccessibility}
            onStep={stepHours}
          />
          <NativeText style={styles.colon} aria-hidden>:</NativeText>
          <NativeDrum
            idPrefix="Minutes"
            items={MINUTE_ITEMS}
            selectedIndex={minutes}
            onSelect={changeMinutes}
            numeric
            flex={0.85}
            accessibilityProps={minutesAccessibility}
            onStep={stepMinutes}
          />
          {hebrew && dayDrum}
        </View>
      </View>

      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

      <View style={styles.actions}>
        <PlanningButton label={t('Apply', 'אישור')} onPress={apply} />
        <FeedbackPressable
          accessibilityRole="button"
          style={styles.resetButton}
          onPress={() => { playHaptic('light'); stage(); dismiss(); }}
        >
          <Text style={styles.resetLabel}>{t('Leave now', 'יציאה עכשיו')}</Text>
        </FeedbackPressable>
      </View>
    </View>
  );
});

const useStyles = themedStyles(({ atlas, colors, typography }) => StyleSheet.create({
  body: { width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: atlas.paper, paddingHorizontal: atlas.gutter, paddingTop: spacing.xs, gap: spacing.lg },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  headerTitle: { flex: 1, minWidth: 0 },
  pickerCard: { height: DRUM_HEIGHT, justifyContent: 'center', borderRadius: radii.lg, backgroundColor: atlas.paper, borderWidth: 1, borderColor: atlas.rule, paddingHorizontal: 10, overflow: 'hidden' },
  selectionBand: { position: 'absolute', left: 8, right: 8, top: DRUM_PAD, height: ROW_HEIGHT, borderRadius: radii.sm, backgroundColor: atlas.soft },
  drumsRow: { flexDirection: 'row', direction: 'ltr', alignItems: 'center', height: DRUM_HEIGHT },
  drumCol: { height: DRUM_HEIGHT },
  drumContent: { paddingVertical: DRUM_PAD },
  drumRow: { height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  drumRowRight: { alignItems: 'flex-end', paddingRight: 10 },
  drumRowLeft: { alignItems: 'flex-start', paddingLeft: 10 },
  drumText: { fontSize: 19, fontWeight: typeWeight.medium, color: colors.inkSubtle, fontVariant: ['tabular-nums'] },
  drumTextSelected: { fontSize: 21, fontWeight: typeWeight.semibold, color: atlas.ink },
  colon: { fontSize: 20, fontWeight: typeWeight.bold, color: atlas.ink, paddingHorizontal: 2 },
  error: { color: colors.danger, textAlign: 'center', fontSize: typeSize.label },
  actions: { gap: 6 },
  resetButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  resetLabel: { ...typography.body, fontWeight: typeWeight.semibold, color: atlas.muted },
}));
