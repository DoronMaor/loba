import { typeSize, typeWeight } from '@/theme/typography';
import { atlas, colors, radii, spacing, typography } from '@/theme/index';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, NativeScrollEvent, NativeSyntheticEvent, Pressable, StyleSheet, Text as NativeText, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, currentMinute, parseTime, sameLocalDay, type TripTime } from '@/lib/time/trip-time';
import { useReducedMotion } from '@/animations/motion-preferences';
import { Icon } from '@/components/icons/icon';
import { playHaptic } from '@/components/ui/selection-feedback';
import { AtlasHeading, atlasCopy as t } from '@/components/ui/fold-atlas';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { SelectionGroup, SelectionOption } from '@/components/ui/selection-option';
import { adjustmentDelta, wheelAccessibility, wheelDigits } from '../lib/wheel-accessibility';
import { transitDay } from '../lib/planning-labels';
import { PlanningSheet } from './planning-sheet';
import { PlanningButton } from './planning-ui';

const ROW_HEIGHT = 44;
const VISIBLE_ROWS = 5;
const DRUM_HEIGHT = ROW_HEIGHT * VISIBLE_ROWS;
const DRUM_PAD = ROW_HEIGHT * 2;
const HOUR_ITEMS = Array.from({ length: 24 }, (_, i) => wheelDigits(i));
const MINUTE_ITEMS = Array.from({ length: 60 }, (_, i) => wheelDigits(i));
const getDrumItemLayout = (_: ArrayLike<string> | null | undefined, index: number) => ({
  length: ROW_HEIGHT,
  offset: ROW_HEIGHT * index,
  index,
});
const keyExtractor = (_: string, index: number) => String(index);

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
  align: 'left' | 'center';
  numeric: boolean;
  testID: string;
  onPressIndex: (index: number) => void;
}) {
  const Label = numeric ? NativeText : Text;
  return (
    <Pressable
      testID={testID}
      unstable_pressDelay={0}
      style={[styles.drumRow, align === 'left' && styles.drumRowLeft]}
      onPress={() => onPressIndex(index)}
    >
      <Label numberOfLines={1} style={[styles.drumText, selected && styles.drumTextSelected]}>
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
  align?: 'left' | 'center';
  numeric?: boolean;
  flex?: number;
  accessibilityProps: Record<string, unknown>;
  onStep: (delta: number) => void;
}) {
  const listRef = useRef<FlatList<string>>(null);
  const selectedRef = useRef(selectedIndex);
  selectedRef.current = selectedIndex;
  const reducedMotion = useReducedMotion();

  const commitOffset = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const raw = Math.round(event.nativeEvent.contentOffset.y / ROW_HEIGHT);
    const clamped = Math.max(0, Math.min(items.length - 1, raw));
    if (clamped !== selectedRef.current) {
      playHaptic('selection');
      onSelect(clamped);
    }
  }, [items.length, onSelect]);

  const handlePressIndex = useCallback((index: number) => {
    if (index !== selectedRef.current) {
      playHaptic('selection');
      onSelect(index);
    }
    listRef.current?.scrollToOffset?.({ offset: index * ROW_HEIGHT, animated: reducedMotion === false });
  }, [onSelect, reducedMotion]);

  const renderItem = useCallback(({ item, index }: { item: string; index: number }) => (
    <DrumRow
      index={index}
      testID={`${idPrefix}-${index}`}
      label={item}
      selected={index === selectedIndex}
      align={align}
      numeric={numeric}
      onPressIndex={handlePressIndex}
    />
  ), [align, handlePressIndex, idPrefix, numeric, selectedIndex]);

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
      <FlatList
        ref={listRef}
        testID={`${idPrefix}-drum`}
        data={items}
        extraData={selectedIndex}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        getItemLayout={getDrumItemLayout}
        initialScrollIndex={process.env.NODE_ENV === 'test' ? 0 : selectedIndex}
        initialNumToRender={process.env.NODE_ENV === 'test' ? items.length : 7}
        maxToRenderPerBatch={8}
        windowSize={3}
        nestedScrollEnabled
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW_HEIGHT}
        decelerationRate="fast"
        contentContainerStyle={styles.drumContent}
        onMomentumScrollEnd={commitOffset}
        onScrollEndDrag={commitOffset}
      />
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
  const stepDay = useCallback((delta: number) => {
    setDayIndex((prev) => Math.max(0, Math.min(days.length - 1, prev + delta)));
    setError('');
  }, [days.length]);
  const stepHours = useCallback((delta: number) => {
    setHours((prev) => (prev + delta + 24) % 24);
    setError('');
  }, []);
  const stepMinutes = useCallback((delta: number) => {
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
    if (typeof at === 'string') return setError(at);
    stage({ mode, at });
    dismiss();
  }

  return (
    <View style={[styles.body, { paddingBottom: Math.max(24, bottom) }]}>
      <View style={styles.headerRow}>
        <View style={styles.headerTitle}>
          <AtlasHeading eyebrow={t('Field notes / Schedule', 'אטלס / לוח זמנים')} title={t('Trip time', 'זמן הנסיעה')} />
        </View>
        {!inPlanner && (
          <FeedbackPressable
            accessibilityRole="button"
            accessibilityLabel={t('Close', 'סגירה')}
            onPress={dismiss}
            style={styles.closeTarget}
          >
            <View style={styles.closeCircle}>
              <Icon name="close" size={16} color={atlas.ink} />
            </View>
          </FeedbackPressable>
        )}
      </View>

      <SelectionGroup value={mode} highlightStyle={styles.segmentThumbActive} style={styles.segmentTrack} accessibilityRole="tablist">
        {(['depart', 'arrive'] as const).map((value) => {
          const selected = mode === value;
          return (
            <SelectionOption
              key={value}
              optionKey={value}
              accessibilityRole="tab"
              selected={selected}
              onPress={() => setMode(value)}
              style={styles.segmentThumb}
            >
              {() => <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                {value === 'depart' ? t('Depart at', 'יציאה בשעה') : t('Arrive by', 'הגעה עד')}
              </Text>}
            </SelectionOption>
          );
        })}
      </SelectionGroup>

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
            accessibilityProps={dayAccessibility}
            onStep={stepDay}
          />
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
    </View>
  );
});

const styles = StyleSheet.create({
  body: { width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: atlas.paper, paddingHorizontal: atlas.gutter, paddingTop: spacing.xs, gap: spacing.lg },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  headerTitle: { flex: 1, minWidth: 0 },
  closeTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeCircle: { width: 36, height: 36, borderRadius: radii.pill, backgroundColor: atlas.soft, alignItems: 'center', justifyContent: 'center' },
  segmentTrack: { flexDirection: 'row', backgroundColor: atlas.soft, borderRadius: radii.md, padding: 3, gap: 3 },
  segmentThumb: { flex: 1, minHeight: 38, borderRadius: radii.sm, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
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
  drumText: { fontSize: 19, fontWeight: typeWeight.medium, color: colors.inkSubtle, fontVariant: ['tabular-nums'] },
  drumTextSelected: { fontSize: 21, fontWeight: typeWeight.semibold, color: atlas.ink },
  colon: { fontSize: 20, fontWeight: typeWeight.bold, color: atlas.ink, paddingHorizontal: 2 },
  error: { color: colors.danger, textAlign: 'center', fontSize: typeSize.label },
  actions: { gap: 6 },
  resetButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  resetLabel: { ...typography.body, fontWeight: typeWeight.semibold, color: atlas.muted },
});
