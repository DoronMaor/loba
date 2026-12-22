import { AnimatedAppText } from '@/components/animated-app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { isRail, transportColors } from '@/api/transport-mode';
import { useCallback, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { I18nManager, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { useReducedMotion } from '@/animations/motion-preferences';
import { colors, radii, spacing, typography } from '@/theme';
import { rideStepTitle, type JourneyStep } from '@/api/journey';
import { Icon } from '@/components/icon';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { confirmSelection } from '@/components/selection-feedback';
import { rideIcon } from './ride-guidance';

const revealItinerary = FadeIn.duration(190).easing(Easing.out(Easing.cubic));
const hideItinerary = FadeOut.duration(120).easing(Easing.in(Easing.cubic));
const highlightStep = FadeIn.duration(150).easing(Easing.out(Easing.cubic)).withInitialValues({ opacity: 0.65 });

export function JourneyPlan({ steps, currentStepIndex, preview = false, returnKey, recenterKey, onBrowse, remainingMinutes, onHeight, busLine }: {
  steps: JourneyStep[];
  currentStepIndex: number;
  preview?: boolean;
  recenterKey?: number;
  returnKey?: number;
  onBrowse?: (index: number) => void;
  remainingMinutes?: number;
  onHeight?: (height: number) => void;
  busLine?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [pageWidth, setPageWidth] = useState(0);
  const [index, setIndex] = useState(currentStepIndex);
  const visibleIndex = useRef(currentStepIndex);
  // Animated scrollTo emits offsets for the page we just left.
  const scrollTarget = useRef<number | null>(null);
  const previousReturn = useRef(returnKey);
  const previousRecenter = useRef(recenterKey);
  const previousStep = useRef(currentStepIndex);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const itinerary = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewportHeight = useRef(0);
  const rowCenters = useRef<number[]>([]);
  const itineraryOffset = useRef<{ index: number; y: number } | undefined>(undefined);
  const centerSelection = useCallback(() => {
    const center = rowCenters.current[index];
    if (center === undefined || !viewportHeight.current) return;
    const saved = itineraryOffset.current;
    const y = saved?.index === index ? saved.y : Math.max(0, center - viewportHeight.current / 2);
    itinerary.current?.scrollTo({ y, animated: false });
  }, [index]);

  useLayoutEffect(() => {
    if (expanded) centerSelection();
    else {
      viewportHeight.current = 0;
      rowCenters.current = [];
    }
  }, [expanded, centerSelection]);

  const reduceMotion = useReducedMotion();
  const morph = useMorph();
  const chevronRotation = useSharedValue(0);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: chevronRotation.value + 'deg' }],
  }));

  useLayoutEffect(() => {
    const angle = expanded ? 180 : 0;
    chevronRotation.value = reduceMotion === false
      ? withTiming(angle, { duration: expanded ? 190 : 120, easing: Easing.out(Easing.cubic) })
      : angle;
  }, [chevronRotation, expanded, reduceMotion]);

  const step = steps[index];
  const updateIndex = useCallback((next: number) => {
    if (visibleIndex.current === next) return;
    visibleIndex.current = next;
    setIndex(next);
    onBrowse?.(next);
  }, [onBrowse]);

  const showPage = useCallback((next: number) => {
    if (next === visibleIndex.current || next < 0 || next >= steps.length) return;
    confirmSelection();
    scrollTarget.current = next;
    pager.current?.scrollTo({ x: next * pageWidth, animated: reduceMotion === false && Math.abs(next - visibleIndex.current) === 1 });
    updateIndex(next);
  }, [pageWidth, reduceMotion, steps.length, updateIndex]);

  useLayoutEffect(() => {
    const returned = previousReturn.current !== returnKey;
    previousReturn.current = returnKey;
    if (returned) setExpanded(false);
    const recentered = returned || previousRecenter.current !== recenterKey;
    previousRecenter.current = recenterKey;
    const following = visibleIndex.current === previousStep.current;
    previousStep.current = currentStepIndex;
    if (!following && !recentered) return;
    scrollTarget.current = visibleIndex.current === currentStepIndex ? null : currentStepIndex;
    updateIndex(currentStepIndex);
    pager.current?.scrollTo({ x: currentStepIndex * pageWidth, animated: false });
  }, [currentStepIndex, pageWidth, recenterKey, returnKey, updateIndex]);

  if (!step) return null;
  return (
    <View style={styles.plan}>
      <View testID="journey-step-panel" style={styles.panel} onLayout={({ nativeEvent }) => {
        const width = nativeEvent.layout.width;
        onHeight?.(nativeEvent.layout.height);
        if (width !== pageWidth) {
          setPageWidth(width);
        }
      }}>
        {pageWidth > 0 && (
          <ScrollView
            testID="journey-pager"
            key={pageWidth}
            ref={pager}
            horizontal
            onContentSizeChange={() => pager.current?.scrollTo({ x: visibleIndex.current * pageWidth, animated: false })}
            pagingEnabled
            style={styles.pager}
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onTouchStart={() => { scrollTarget.current = null; }}
            onScrollBeginDrag={() => { scrollTarget.current = null; }}
            onScroll={({ nativeEvent }) => {
              const offset = Math.abs(nativeEvent.contentOffset.x);
              if (scrollTarget.current !== null) {
                if (Math.abs(offset - scrollTarget.current * pageWidth) < 1) scrollTarget.current = null;
                return;
              }
              updateIndex(Math.max(0, Math.min(steps.length - 1, Math.round(offset / pageWidth))));
            }}
          >
            {steps.map((entry, entryIndex) => (
              <FeedbackPressable key={entry.id} accessibilityRole="button" accessibilityState={{ expanded }}
                accessibilityLabel={`${entry.action === 'Get off next' ? compactTitle(entry, busLine) : rideStepTitle(entry, busLine)}. ${expanded ? 'Collapse itinerary' : 'All steps'}`}
                onPress={() => setExpanded(!expanded)} style={[styles.step, { width: pageWidth }]}
                accessibilityElementsHidden={entryIndex !== index} importantForAccessibility={entryIndex === index ? 'auto' : 'no-hide-descendants'}>
                <View style={[styles.badge, { backgroundColor: tone(entry) }]}>
                  <Icon name={entry.kind === 'transfer' ? 'swap' : rideIcon(entry)} size={18} color={colors.white} />
                  {entry.line && <Text style={styles.line}>{entry.kind === 'bus' ? busLine ?? entry.line : entry.line}</Text>}
                </View>
                <View style={styles.stepCopy}>
                  <AnimatedAppText
                    key={!preview && entryIndex === currentStepIndex ? 'active:' + entry.action : 'step'}
                    entering={!preview && entryIndex === currentStepIndex && morph.entering ? highlightStep : undefined}
                    style={[styles.stepTitle, entry.action === 'Get off next' && styles.exitTitle]}>
                    {compactTitle(entry, busLine)}
                  </AnimatedAppText>
                </View>
                {entryIndex === currentStepIndex && remainingMinutes !== undefined
                  ? <Text style={styles.time}>{remainingMinutes} min left</Text>
                  : entry.minutes > 0 && <Text style={styles.time}>{entry.minutes} min</Text>}
              </FeedbackPressable>
            ))}
          </ScrollView>
        )}
        <View style={styles.navigation}>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Previous" disabled={index === 0 || !pageWidth}
            onPress={() => showPage(index - 1)} style={styles.control}>
            <Text style={[styles.arrow, index === 0 && styles.disabled]}>{I18nManager.isRTL ? '›' : '‹'}</Text>
          </FeedbackPressable>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={expanded ? 'Collapse itinerary' : 'All steps'}
            accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.progress}>
            {steps.map((entry, position) => (
              <View key={entry.id} style={[styles.segment, position < currentStepIndex && styles.done, position === index && styles.focus]}>
                {!preview && position === currentStepIndex && (
                  <Animated.View entering={morph.entering ? highlightStep : undefined} style={styles.activeSegment} />
                )}
              </View>
            ))}
            <Text accessibilityLiveRegion="polite" style={styles.meta}>
              {preview ? 'Preview · ' : index === currentStepIndex ? 'Now · ' : index < currentStepIndex ? 'Past · ' : 'Next · '}{index + 1}/{steps.length} {reduceMotion !== false && (expanded ? '▴' : '▾')}
            </Text>
            {reduceMotion === false && (
              <Animated.View accessible={false} style={chevronStyle}>
                <Text style={styles.chevron}>▾</Text>
              </Animated.View>
            )}
          </FeedbackPressable>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Next" disabled={index === steps.length - 1 || !pageWidth}
            onPress={() => showPage(index + 1)} style={styles.control}>
            <Text style={[styles.arrow, index === steps.length - 1 && styles.disabled]}>{I18nManager.isRTL ? '‹' : '›'}</Text>
          </FeedbackPressable>
        </View>
      </View>
      {expanded && <Animated.View style={styles.itinerary}
        entering={morph.entering ? revealItinerary : undefined} exiting={morph.exiting ? hideItinerary : undefined}>
        <ScrollView
          ref={itinerary}
          testID="journey-itinerary"
          scrollEventThrottle={16}
          onScroll={({ nativeEvent }) => {
            itineraryOffset.current = { index, y: nativeEvent.contentOffset.y };
          }}
          contentContainerStyle={styles.itineraryContent}
          onLayout={({ nativeEvent }) => {
            viewportHeight.current = nativeEvent.layout.height;
            centerSelection();
          }}
          onContentSizeChange={centerSelection}
        >
          <Text accessibilityRole="header" style={styles.itineraryHeading}>All steps</Text>
          {steps.map((entry, entryIndex) => (
            <FeedbackPressable
              key={entry.id}
              accessibilityRole="button"
              testID={`journey-row-${entryIndex}`}
              onLayout={({ nativeEvent }) => {
                const { y, height } = nativeEvent.layout;
                rowCenters.current[entryIndex] = y + height / 2;
                if (entryIndex === index) centerSelection();
              }}
              accessibilityState={{ selected: entryIndex === index }}
              onPress={() => {
                if (entryIndex === index) onBrowse?.(entryIndex);
                else showPage(entryIndex);
                setExpanded(false);
              }}
              style={[styles.itineraryRow, entryIndex === index && styles.itinerarySelected]}
            >
              <View style={styles.track}>
                {entryIndex > 0 && <View style={[styles.before, connector(steps[entryIndex - 1], entry)]} />}
                {entryIndex < steps.length - 1 && <View style={[styles.after, connector(entry, steps[entryIndex + 1])]} />}
                <View style={[styles.dot, { borderColor: tone(entry) }, (preview ? entryIndex === index : entryIndex <= currentStepIndex) && { backgroundColor: tone(entry) }]} />
              </View>
              <View style={styles.itineraryCopy}>
                <Text style={[styles.itineraryTitle, entryIndex < currentStepIndex && styles.completed]}>{rideStepTitle(entry, busLine)}</Text>
                <Text style={styles.description}>{entry.detail}</Text>
              </View>
              {!preview && entryIndex === currentStepIndex && <Text style={styles.controlText}>Now</Text>}
            </FeedbackPressable>
          ))}
        </ScrollView>
      </Animated.View>}
    </View>
  );
}

function compactTitle(step: JourneyStep, busLine?: string) {
  if (step.kind === 'transfer') return 'Transfer at ' + step.stopName;
  if (step.kind === 'walk') return 'Walk to ' + step.stopName;
  if (step.line && step.action === 'Wait here') return 'Board at ' + step.stopName;
  if (step.action === 'Get off next') return 'Get off next · ' + step.stopName;
  if (step.action === 'Enjoy the ride') return 'Ride to ' + step.stopName;
  return rideStepTitle(step, busLine);
}

function tone(step: JourneyStep) {
  return step.kind === 'bus' || isRail(step.kind) ? transportColors[step.kind] : colors.accent;
}

function connector(from: JourneyStep, to: JourneyStep) {
  return { backgroundColor: from.line && from.line === to.line ? tone(from) : colors.borderSoft };
}

const styles = StyleSheet.create({
  plan: { gap: 6, flexShrink: 1 },
  panel: { backgroundColor: colors.dark, borderRadius: 20, overflow: 'hidden', boxShadow: `0px 5px 16px ${colors.shadow}` },
  pager: { direction: 'ltr', flexGrow: 0 },
  step: { direction: I18nManager.isRTL ? 'rtl' : 'ltr', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 9, minHeight: 39, gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 7, height: 29 },
  line: { color: colors.white, fontSize: typeSize.description, fontWeight: typeWeight.extrabold },
  stepCopy: { flex: 1 },
  stepTitle: { color: colors.white, fontSize: typeSize.body, fontWeight: typeWeight.bold },
  exitTitle: { color: colors.warningBright },
  time: { color: colors.accentBright, fontSize: typeSize.label, fontWeight: typeWeight.bold, fontVariant: ['tabular-nums'] },
  meta: { fontSize: typeSize.hint, color: colors.border, marginStart: 6, fontVariant: ['tabular-nums'] },
  chevron: { fontSize: typeSize.hint, color: colors.border },
  description: { ...typography.description, fontSize: typeSize.label },
  navigation: { flexDirection: 'row', alignItems: 'center' },
  progress: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 3 },
  segment: { flex: 1, height: 4, borderRadius: 3, backgroundColor: colors.inkMuted },
  done: { backgroundColor: colors.accentTrack },
  focus: { backgroundColor: colors.accentBright, height: 6, flex: 1.5 },
  activeSegment: { ...StyleSheet.absoluteFill, borderRadius: 3, backgroundColor: colors.accentBright },
  control: { minHeight: 44, width: 46, justifyContent: 'center', alignItems: 'center' },
  arrow: { fontSize: typeSize.display, color: colors.white, lineHeight: 28 },
  controlText: { ...typography.body, color: colors.accent, fontSize: typeSize.description },
  disabled: { color: colors.inkMuted },
  itinerary: { flexShrink: 1, overflow: 'hidden', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radii.lg },
  itineraryContent: { padding: spacing.sm },
  itineraryHeading: { ...typography.cardTitle, margin: spacing.xs },
  itineraryRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.sm, paddingHorizontal: spacing.sm },
  itinerarySelected: { backgroundColor: colors.surfaceMuted },
  track: { width: 12, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  before: { position: 'absolute', top: 0, bottom: '50%', width: 3 },
  after: { position: 'absolute', bottom: 0, top: '50%', width: 3 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: colors.surface },
  itineraryCopy: { flex: 1, gap: 3, paddingVertical: 8 },
  itineraryTitle: typography.body,
  completed: { color: colors.inkMuted },
});
