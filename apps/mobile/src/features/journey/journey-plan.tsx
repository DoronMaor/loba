import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { I18nManager, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from '@/animations/motion-preferences';
import { colors, buttons, radii, spacing, typography } from '@/theme';
import { rideStepTitle, type JourneyStep } from '@/api/journey';
import type { createRouteMapStyle } from '@/api/route-map';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { confirmSelection } from '@/components/selection-feedback';
import { HomeMap } from '@/features/home/home-map';

export function JourneyPlan({ steps, currentStepIndex, route, busLine }: {
  steps: JourneyStep[];
  currentStepIndex: number;
  route?: ReturnType<typeof createRouteMapStyle>;
  busLine?: string;
}) {
  const [pageWidth, setPageWidth] = useState(0);
  const [index, setIndex] = useState(currentStepIndex);
  const visibleIndex = useRef(currentStepIndex);
  const previousStep = useRef(currentStepIndex);
  const [recenterKey, setRecenterKey] = useState(0);
  const { height } = useWindowDimensions();
  const mapHeight = Math.min(290, Math.max(164, height * 0.31));
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const reduceMotion = useReducedMotion();
  const step = steps[index];
  const mapStops = useMemo(() => steps.map(({ id, stopName, coordinates }) => ({
    id, name: stopName, coordinates,
  })), [steps]);
  const viewport = useMemo(() => {
    const points = [
      ...mapStops.map((stop) => stop.coordinates),
      ...(route?.sources.itinerary.data.features.flatMap((feature) => feature.geometry.coordinates) ?? []),
    ];
    if (!points.length) return undefined;
    const x = points.map(([longitude]) => longitude / 360);
    const y = points.map(([, latitude]) => Math.asinh(Math.tan(latitude * Math.PI / 180)) / (2 * Math.PI));
    const minX = Math.min(...x), maxX = Math.max(...x);
    const minY = Math.min(...y), maxY = Math.max(...y);
    const center: [number, number] = [(minX + maxX) * 180, Math.atan(Math.sinh((minY + maxY) * Math.PI)) * 180 / Math.PI];
    const scale = Math.min(
      Math.max(1, (pageWidth || 320) - 72) / Math.max(0.000001, maxX - minX),
      (mapHeight - 84) / Math.max(0.000001, maxY - minY),
    );
    return { center, zoom: Math.min(15, Math.log2(scale / 512)) };
  }, [mapHeight, mapStops, pageWidth, route]);

  const updateIndex = useCallback((next: number) => {
    if (visibleIndex.current === next) return;
    visibleIndex.current = next;
    setIndex(next);
  }, []);

  const showPage = useCallback((next: number) => {
    if (next === visibleIndex.current || next < 0 || next >= steps.length) return;
    confirmSelection();
    pager.current?.scrollTo({ x: next * pageWidth, animated: reduceMotion === false });
    updateIndex(next);
  }, [pageWidth, reduceMotion, steps.length, updateIndex]);

  useEffect(() => {
    const following = visibleIndex.current === previousStep.current;
    previousStep.current = currentStepIndex;
    if (!following) return;
    updateIndex(currentStepIndex);
    pager.current?.scrollTo({ x: currentStepIndex * pageWidth, animated: false });
  }, [currentStepIndex, pageWidth, updateIndex]);

  const selectMapStop = useCallback((id: string) => {
    const next = steps.findIndex((entry) => entry.id === id);
    if (next >= 0 && pageWidth) showPage(next);
  }, [steps, pageWidth, showPage]);

  if (!step) return null;
  return (
    <View style={styles.plan}>
      <View style={[styles.map, { height: mapHeight }]}>
        <HomeMap center={viewport?.center} zoom={viewport?.zoom} route={route} stops={mapStops} selectedStopId={step.id} recenterKey={recenterKey} onSelectStop={selectMapStop} />
        <FeedbackPressable accessibilityRole="button" style={styles.resetMap} onPress={() => setRecenterKey((key) => key + 1)}>
          <Text style={styles.controlText}>Whole route</Text>
        </FeedbackPressable>
      </View>
      <View testID="journey-step-panel" style={styles.panel} onLayout={({ nativeEvent }) => {
        const width = nativeEvent.layout.width;
        if (width !== pageWidth) {
          setPageWidth(width);
        }
      }}>
        {pageWidth > 0 && (
          <ScrollView
            key={pageWidth}
            ref={pager}
            horizontal
            onContentSizeChange={() => pager.current?.scrollTo({ x: visibleIndex.current * pageWidth, animated: false })}
            pagingEnabled
            style={styles.pager}
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onScroll={({ nativeEvent }) => {
              const offset = Math.abs(nativeEvent.contentOffset.x);
              updateIndex(Math.max(0, Math.min(steps.length - 1, Math.round(offset / pageWidth))));
            }}
          >
            {steps.map((entry, entryIndex) => (
              <View key={entry.id} style={[styles.step, { width: pageWidth }]} accessibilityElementsHidden={entryIndex !== index} importantForAccessibility={entryIndex === index ? 'auto' : 'no-hide-descendants'}>
                <Text style={styles.status}>{entryIndex === currentStepIndex ? 'Current step' : entryIndex < currentStepIndex ? 'Completed' : 'Upcoming'}</Text>
                <Text accessibilityRole="header" style={styles.stepTitle}>{rideStepTitle(entry, busLine)}</Text>
                <Text style={styles.stepDetail}>{entry.detail}</Text>
                {(entry.kind === 'walk' || entry.kind === 'transfer') && !entry.title.includes(entry.stopName) &&
                  <Text style={styles.stepDetail}>{entry.stopName}</Text>}
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      <View style={styles.navigation}>
        <FeedbackPressable accessibilityRole="button" disabled={index === 0 || !pageWidth} onPress={() => showPage(index - 1)} style={styles.control}>
          <Text style={[styles.controlText, index === 0 && styles.disabled]}>Previous</Text>
        </FeedbackPressable>
        <Text accessibilityLiveRegion="polite" style={styles.description}>Step {index + 1} of {steps.length}</Text>
        <FeedbackPressable accessibilityRole="button" disabled={index === steps.length - 1 || !pageWidth} onPress={() => showPage(index + 1)} style={styles.control}>
          <Text style={[styles.controlText, index === steps.length - 1 && styles.disabled]}>Next</Text>
        </FeedbackPressable>
      </View>
      {index !== currentStepIndex && (
        <FeedbackPressable accessibilityRole="button" style={buttons.secondary} onPress={() => showPage(currentStepIndex)}>
          <Text style={styles.controlText}>Back to current step</Text>
        </FeedbackPressable>
      )}
      <View style={styles.itinerary}>
        <Text accessibilityRole="header" style={styles.itineraryHeading}>All steps</Text>
        {steps.map((entry, entryIndex) => (
          <FeedbackPressable
            key={entry.id}
            accessibilityRole="button"
            accessibilityState={{ selected: entryIndex === index }}
            onPress={() => { if (pageWidth) showPage(entryIndex); }}
            style={[styles.itineraryRow, entryIndex === index && styles.itinerarySelected]}
          >
            <View style={styles.track}>
              {entryIndex > 0 && <View style={[styles.before, connector(steps[entryIndex - 1], entry)]} />}
              {entryIndex < steps.length - 1 && <View style={[styles.after, connector(entry, steps[entryIndex + 1])]} />}
              <View style={[styles.dot, { borderColor: tone(entry) }, entryIndex <= currentStepIndex && { backgroundColor: tone(entry) }]} />
            </View>
            <View style={styles.itineraryCopy}>
              <Text style={[styles.itineraryTitle, entryIndex < currentStepIndex && styles.completed]}>{rideStepTitle(entry, busLine)}</Text>
              <Text style={styles.description}>{entry.detail}</Text>
            </View>
            {entryIndex === currentStepIndex && <Text style={styles.controlText}>Now</Text>}
          </FeedbackPressable>
        ))}
      </View>
    </View>
  );
}

function tone(step: JourneyStep) {
  return step.kind === 'rail' ? colors.rail : step.kind === 'bus' ? colors.blue : colors.inkMuted;
}

function connector(from: JourneyStep, to: JourneyStep) {
  return { backgroundColor: from.line && from.line === to.line ? tone(from) : colors.borderSoft };
}

const styles = StyleSheet.create({
  plan: { gap: spacing.sm },
  map: { borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.mapBg },
  resetMap: { ...buttons.secondary, position: 'absolute', top: spacing.sm, end: spacing.sm, backgroundColor: colors.surface },
  panel: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radii.lg, overflow: 'hidden' },
  pager: { direction: 'ltr' },
  step: { direction: I18nManager.isRTL ? 'rtl' : 'ltr', padding: spacing.md, gap: spacing.xs },
  stepTitle: typography.sectionTitle,
  status: { ...typography.body, fontSize: 13, color: colors.green },
  stepDetail: typography.description,
  description: { ...typography.description, fontSize: 13 },
  navigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs, flexWrap: 'wrap' },
  control: { ...buttons.secondary, paddingHorizontal: spacing.sm },
  controlText: { ...typography.body, color: colors.green, fontSize: 14 },
  disabled: { color: colors.inkMuted },
  itinerary: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radii.lg, padding: spacing.sm },
  itineraryHeading: { ...typography.cardTitle, margin: spacing.xs },
  itineraryRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.sm, paddingHorizontal: spacing.sm },
  itinerarySelected: { backgroundColor: colors.surfaceMuted },
  track: { width: 12, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  before: { position: 'absolute', top: 0, bottom: '50%', width: 2 },
  after: { position: 'absolute', bottom: 0, top: '50%', width: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: colors.surface },
  itineraryCopy: { flex: 1, gap: 3, paddingVertical: 8 },
  itineraryTitle: typography.body,
  completed: { color: colors.inkMuted },
});
