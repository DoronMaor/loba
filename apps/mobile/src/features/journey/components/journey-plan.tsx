import { TimelineStroke } from '@/components/transit/timeline-stroke';
import { interfaceDirection } from '@/i18n/interface-locale';
import { AnimatedAppText } from '@/components/ui/animated-app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { isRail, transportColors } from '@/services/transit/transport-mode';
import { useCallback, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Animated, { Easing, FadeIn, FadeInDown, FadeInUp, FadeOut, FadeOutDown, LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { springConfig, useMorph } from '@/animations/use-morph';
import { useReducedMotion } from '@/animations/motion-preferences';
import { colors, radii, spacing, useTheme, themedStyles } from '@/theme/index';
import type { JourneyStep } from '@/services/journey/journey';
import { atlasCopy as t, isolateTransitValue as iso } from '@/components/ui/fold-atlas';
import { Icon } from '@/components/icons/icon';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { confirmSelection } from '@/components/ui/selection-feedback';
import { foldStepDetail, foldStepLabel } from '../lib/fold-step-label';
import { rideIcon } from '../lib/ride-guidance';

const itineraryTravel = LinearTransition.duration(220).easing(Easing.out(Easing.cubic));
const revealItinerary = FadeInDown.duration(220).easing(Easing.out(Easing.cubic))
  .withInitialValues({ opacity: 1, transform: [{ translateY: -24 }] });
const revealAbove = FadeInUp.duration(300).easing(Easing.out(Easing.cubic))
  .withInitialValues({ opacity: 0, transform: [{ translateY: 28 }] });
const retractBelow = FadeOutDown.duration(200).easing(Easing.inOut(Easing.cubic));
const hideItinerary = FadeOut.duration(160);
const highlightStep = FadeIn.duration(150).easing(Easing.out(Easing.cubic)).withInitialValues({ opacity: 0.65 });

export function JourneyPlan({ steps, currentStepIndex, preview = false, expanded: controlledExpanded, onExpandedChange, returnKey, recenterKey, onBrowse, remainingMinutes, scheduledArrival, acknowledgedUpdate, onHeight, busLine }: {
  steps: JourneyStep[];
  currentStepIndex: number;
  preview?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  recenterKey?: number;
  returnKey?: number;
  onBrowse?: (index: number) => void;
  remainingMinutes?: number;
  scheduledArrival?: string;
  acknowledgedUpdate?: string;
  onHeight?: (height: number) => void;
  busLine?: string;
}) {
  const { colors, atlas } = useTheme();
  const styles = useStyles();
  const [inlineExpanded, setInlineExpanded] = useState(false);
  const expanded = controlledExpanded ?? inlineExpanded;
  const setExpanded = onExpandedChange ?? setInlineExpanded;
  const [pageWidth, setPageWidth] = useState(0);
  const [index, setIndex] = useState(currentStepIndex);
  const visibleIndex = useRef(currentStepIndex);
  const previousReturn = useRef(returnKey);
  const previousRecenter = useRef(recenterKey);
  const previousStep = useRef(currentStepIndex);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const itinerary = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewportHeight = useRef(0);
  const rowCenters = useRef<number[]>([]);
  const itineraryOffset = useRef<{ index: number; y: number } | undefined>(undefined);
  const itineraryFocusIndex = controlledExpanded === undefined ? index : currentStepIndex;
  const centerSelection = useCallback(() => {
    const center = rowCenters.current[itineraryFocusIndex];
    if (center === undefined || !viewportHeight.current) return;
    const saved = controlledExpanded === undefined ? itineraryOffset.current : undefined;
    const y = saved?.index === itineraryFocusIndex ? saved.y : Math.max(0, center - viewportHeight.current / 2);
    itinerary.current?.scrollTo({ y, animated: false });
  }, [controlledExpanded, itineraryFocusIndex]);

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
      ? withSpring(angle, springConfig)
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
    updateIndex(currentStepIndex);
    pager.current?.scrollTo({ x: currentStepIndex * pageWidth, animated: false });
  }, [currentStepIndex, pageWidth, recenterKey, returnKey, updateIndex]);

  const disclosureLabel = preview ? t('All steps', 'כל השלבים') : t('Itinerary', 'מסלול הנסיעה');

  const renderItinerary = () => (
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
      <View style={styles.itineraryHeader}>
        <Text accessibilityRole="header" style={styles.itineraryHeading}>{t('Itinerary','מסלול הנסיעה')}</Text>
        {scheduledArrival && (
          <Text style={styles.etaText}>{t('Arrival ', 'הגעה ')}{iso(scheduledArrival)}</Text>
        )}
      </View>
      {!!acknowledgedUpdate && (
        <Text style={styles.updateNote}>{acknowledgedUpdate}</Text>
      )}
      {steps.map((entry, entryIndex) => (
        <FeedbackPressable
          key={entry.id}
          accessibilityRole="button"
          testID={`journey-row-${entryIndex}`}
          onLayout={({ nativeEvent }) => {
            const { y, height } = nativeEvent.layout;
            rowCenters.current[entryIndex] = y + height / 2;
            if (entryIndex === itineraryFocusIndex) centerSelection();
          }}
          accessibilityState={{ selected: entryIndex === itineraryFocusIndex }}
          onPress={() => {
            if (entryIndex === index) onBrowse?.(entryIndex);
            else showPage(entryIndex);
            setExpanded(false);
          }}
          style={[styles.itineraryRow, entryIndex === itineraryFocusIndex && styles.itinerarySelected]}
        >
          <View style={styles.track}>
            {entryIndex > 0 && <TimelineStroke style={styles.before} kind={entry.kind} />}
            {entryIndex < steps.length - 1 && <TimelineStroke style={styles.after} kind={steps[entryIndex + 1].kind} />}
            <View style={[styles.dot, { borderColor: tone(entry) }, (preview ? entryIndex === index : entryIndex <= currentStepIndex) && { backgroundColor: tone(entry) }]} />
          </View>
          <View style={styles.itineraryCopy}>
            <Text style={[styles.itineraryTitle, entryIndex < currentStepIndex && styles.completed]}>{foldStepLabel(entry, busLine)}</Text>
            <Text style={styles.description}>{foldStepDetail(entry)}</Text>
          </View>
          {!preview && entryIndex === currentStepIndex && <Text style={styles.controlText}>{t('Now','כעת')}</Text>}
        </FeedbackPressable>
      ))}
    </ScrollView>
  );

  const itineraryPanel = expanded && <Animated.View style={[styles.itinerary, !preview && styles.compactItinerary, controlledExpanded !== undefined && styles.floatingItinerary]}
          entering={morph.entering ? (controlledExpanded === undefined ? revealItinerary : revealAbove) : undefined} exiting={morph.exiting ? (controlledExpanded === undefined ? hideItinerary : retractBelow) : undefined}>
          {renderItinerary()}
        </Animated.View>;

  if (!step) return null;
  return (
    <View style={styles.plan}>
      {controlledExpanded !== undefined && itineraryPanel}
      <View testID="journey-step-panel" style={styles.panel}
        onLayout={({ nativeEvent }) => onHeight?.(nativeEvent.layout.height)}>
        <View testID="journey-pager-viewport" style={styles.viewport}
          onLayout={({ nativeEvent }) => setPageWidth(nativeEvent.layout.width)}>
          {pageWidth > 0 && (
            <ScrollView
              testID="journey-pager"
              key={pageWidth}
              ref={pager}
              horizontal
              onContentSizeChange={() => pager.current?.scrollTo({ x: visibleIndex.current * pageWidth, animated: false })}
              snapToInterval={pageWidth}
              decelerationRate="fast"
              disableIntervalMomentum
              bounces={false}
              overScrollMode="never"
              contentInsetAdjustmentBehavior="never"
              automaticallyAdjustContentInsets={false}
              style={styles.pager}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={({ nativeEvent }) => {
                const offset = Math.abs(nativeEvent.contentOffset.x);
                updateIndex(Math.max(0, Math.min(steps.length - 1, Math.round(offset / pageWidth))));
              }}
            >
              {steps.map((entry, entryIndex) => (
                <View key={entry.id} style={[styles.step, { direction: interfaceDirection(), width: pageWidth }]}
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
                      {foldStepLabel(entry, busLine)}
                    </AnimatedAppText>
                  </View>
                  {entryIndex === currentStepIndex && remainingMinutes !== undefined
                    ? <Text style={styles.time}>{t(`${remainingMinutes} min planned`, `${remainingMinutes} דק׳ לפי התכנון`)}</Text>
                    : entry.minutes > 0 && <Text style={styles.time}>{t(`${entry.minutes} min`, `${entry.minutes} דק׳`)}</Text>}
                </View>
              ))}
            </ScrollView>
          )}
        </View>
        <View style={styles.navigation}>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Previous','הקודם')} disabled={index === 0 || !pageWidth}
            onPress={() => showPage(index - 1)} style={styles.control}>
            <Text style={[styles.arrow, index === 0 && styles.disabled]}>{'\u200e‹'}</Text>
          </FeedbackPressable>
          <View style={styles.progress}>
            <View style={styles.segments} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {steps.map((entry, position) => (
                <View key={entry.id} style={[styles.segment, position < currentStepIndex && styles.done, position === index && styles.focus]}>
                  {!preview && position === currentStepIndex && (
                    <Animated.View entering={morph.entering ? highlightStep : undefined} style={styles.activeSegment} />
                  )}
                </View>
              ))}
            </View>
            <Text style={styles.meta}>
              {preview ? t('Preview · ','תצוגה · ') : index === currentStepIndex ? t('Now · ','כעת · ') : index < currentStepIndex ? t('Past · ','קודם · ') : t('Next · ','הבא · ')}{index + 1}/{steps.length}
            </Text>
          </View>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Next','הבא')} disabled={index === steps.length - 1 || !pageWidth}
            onPress={() => showPage(index + 1)} style={styles.control}>
            <Text style={[styles.arrow, index === steps.length - 1 && styles.disabled]}>{'\u200e›'}</Text>
          </FeedbackPressable>
        </View>
      </View>
      {controlledExpanded === undefined && <Animated.View style={styles.disclosurePanel} layout={reduceMotion === false ? itineraryTravel : undefined}>
        {itineraryPanel}
        <Animated.View layout={reduceMotion === false ? itineraryTravel : undefined}>
          <FeedbackPressable
            accessibilityRole="button" accessibilityState={{ expanded }}
            accessibilityLabel={disclosureLabel}
            accessibilityHint={expanded ? t('Collapses the itinerary', 'כיווץ המסלול') : t('Expands the itinerary', 'הרחבת המסלול')}
            onPress={() => { confirmSelection(); setExpanded(!expanded); }}
            style={styles.disclosure}
          >
            <View pointerEvents="none" style={styles.disclosureFill} />
            <Animated.View accessible={false} style={chevronStyle}>
              <Icon name="chevronDown" size={18} color={atlas.ink} />
            </Animated.View>
          </FeedbackPressable>
        </Animated.View>
      </Animated.View>}
    </View>
  );

}

function tone(step: JourneyStep) {
  return step.kind === 'bus' || isRail(step.kind) ? transportColors[step.kind] : colors.accent;
}

const useStyles = themedStyles(({ colors, atlas, typography }) => StyleSheet.create({
  plan: { flexShrink: 1 },
  panel: { zIndex: 1, backgroundColor: colors.glassSurface, borderColor: colors.glassBorder, borderWidth: 1, borderRadius: atlas.radius, overflow: 'hidden', boxShadow: `0px 5px 16px ${colors.shadow}` },
  viewport: { alignSelf: 'stretch', direction: 'ltr' },
  pager: { direction: 'ltr', flexGrow: 0 },
  step: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 9, minHeight: atlas.touch, gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 7, minHeight: 29 },
  line: { color: colors.white, fontSize: typeSize.description, fontWeight: typeWeight.extrabold },
  stepCopy: { flex: 1 },
  stepTitle: { color: atlas.ink, fontSize: typeSize.body, fontWeight: typeWeight.bold },
  exitTitle: { color: atlas.warning },
  time: { color: atlas.muted, fontSize: typeSize.label, fontWeight: typeWeight.bold, fontVariant: ['tabular-nums'] },
  meta: { fontSize: typeSize.hint, color: atlas.muted, marginStart: 6, fontVariant: ['tabular-nums'] },
  description: { ...typography.description, fontSize: typeSize.label },
  navigation: { direction: 'ltr', flexDirection: 'row', alignItems: 'center' },
  progress: { flex: 1, minHeight: atlas.touch, justifyContent: 'center', gap: 3 },
  segments: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  segment: { flex: 1, height: 4, borderRadius: 3, backgroundColor: atlas.rule },
  done: { backgroundColor: atlas.muted },
  focus: { backgroundColor: atlas.ink, height: 6, flex: 1.5 },
  activeSegment: { ...StyleSheet.absoluteFill, borderRadius: 3, backgroundColor: atlas.ink },
  control: { minHeight: atlas.touch, width: atlas.touch, justifyContent: 'center', alignItems: 'center' },
  arrow: { fontSize: typeSize.display, color: atlas.ink, lineHeight: 28 },
  disclosurePanel: { marginHorizontal: spacing.md, marginTop: -8, paddingTop: 8, flexShrink: 1,
    overflow: 'hidden' },
  disclosure: { minHeight: atlas.touch, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 5 },
  disclosureFill: { position: 'absolute', top: 0, start: 0, end: 0, height: 28,
    backgroundColor: atlas.soft, borderColor: atlas.rule, borderWidth: 1, borderTopWidth: 0,
    borderBottomStartRadius: radii.lg, borderBottomEndRadius: radii.lg },
  controlText: { ...typography.body, color: colors.accent, fontSize: typeSize.description },
  disabled: { opacity: 0.35 },
  itinerary: { flexShrink: 1, backgroundColor: atlas.paper },
  compactItinerary: { maxHeight: 190 },
  floatingItinerary: { borderRadius: radii.lg, borderWidth: 1, borderColor: atlas.rule,
    overflow: 'hidden', marginBottom: spacing.xs, boxShadow: `0px 8px 24px ${colors.shadow}` },
  itineraryContent: { padding: spacing.sm },
  itineraryHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm, margin: spacing.xs },
  itineraryHeading: { ...typography.cardTitle },
  etaText: { fontSize: typeSize.label, fontWeight: typeWeight.semibold, color: atlas.muted, fontVariant: ['tabular-nums'] },
  updateNote: { fontSize: typeSize.label, color: atlas.muted, marginHorizontal: spacing.xs, marginBottom: spacing.xs },
  itineraryRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.sm, paddingHorizontal: spacing.sm },
  itinerarySelected: { backgroundColor: colors.surfaceMuted },
  track: { width: 12, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  before: { position: 'absolute', top: 0, bottom: '50%', width: 3 },
  after: { position: 'absolute', bottom: 0, top: '50%', width: 3 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: colors.surface },
  itineraryCopy: { flex: 1, gap: 3, paddingVertical: 8 },
  itineraryTitle: typography.body,
  completed: { color: colors.inkMuted },
}));
