import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { I18nManager, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from '@/animations/motion-preferences';
import type { JourneyStep } from '@/api/journey';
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
  const [index, setIndex] = useState(0);
  const visibleIndex = useRef(0);
  const [recenterKey, setRecenterKey] = useState(0);
  const { height } = useWindowDimensions();
  const mapHeight = Math.min(460, Math.max(290, height * 0.53));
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

  const selectMapStop = useCallback((id: string) => {
    const next = steps.findIndex((entry) => entry.id === id);
    if (next >= 0 && pageWidth) showPage(next);
  }, [steps, pageWidth, showPage]);

  if (!step) return null;
  return (
    <View style={styles.plan}>
      <Text accessibilityRole="header" style={styles.heading}>Journey plan</Text>
      <View style={[styles.map, { height: mapHeight }]}>
        <HomeMap center={viewport?.center} zoom={viewport?.zoom} route={route} stops={mapStops} selectedStopId={step.id} recenterKey={recenterKey} onSelectStop={selectMapStop} />
        <FeedbackPressable accessibilityRole="button" style={styles.resetMap} onPress={() => setRecenterKey((key) => key + 1)}>
          <Text style={styles.controlText}>Whole route</Text>
        </FeedbackPressable>
      </View>
      <View style={styles.panel} onLayout={({ nativeEvent }) => {
        const width = nativeEvent.layout.width;
        if (width !== pageWidth) {
          setPageWidth(width);
          updateIndex(0);
        }
      }}>
        {pageWidth > 0 && (
          <ScrollView
            key={pageWidth}
            ref={pager}
            horizontal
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
                <Text accessibilityRole="header" style={styles.stepTitle}>{entry.title}</Text>
                <Text style={styles.stepDetail}>
                  {entry.stopName}{entry.line ? ` · Line ${entry.kind === 'bus' ? busLine ?? entry.line : entry.line}` : ''}
                </Text>
                <Text style={styles.stepDetail}>{entry.detail}</Text>
                {entry.minutes > 0 && <Text style={styles.status}>{entry.minutes} min</Text>}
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
            <Text style={styles.stepNumber}>{entryIndex + 1}</Text>
            <View style={styles.itineraryCopy}>
              <Text style={styles.itineraryTitle}>{entry.title}</Text>
              <Text style={styles.description}>{entry.detail}</Text>
            </View>
            {entryIndex === currentStepIndex && <Text style={styles.controlText}>Now</Text>}
          </FeedbackPressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plan: { gap: 12 },
  heading: { color: '#18221a', fontSize: 28, fontWeight: '800' },
  map: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#f2f3f5' },
  resetMap: { position: 'absolute', top: 10, end: 10, minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, backgroundColor: '#fff' },
  panel: { backgroundColor: '#19241e', borderRadius: 18, overflow: 'hidden' },
  pager: { direction: 'ltr' },
  step: { direction: I18nManager.isRTL ? 'rtl' : 'ltr', padding: 16, gap: 6 },
  stepTitle: { color: '#fff', fontSize: 21, fontWeight: '800' },
  status: { color: '#72df95', fontWeight: '700', fontSize: 13 },
  stepDetail: { color: '#d3dfd6', fontSize: 14 },
  description: { color: '#536357', fontSize: 14, fontWeight: '600' },
  navigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  control: { minHeight: 44, minWidth: 68, paddingHorizontal: 10, justifyContent: 'center', alignItems: 'center' },
  controlText: { color: '#214632', fontSize: 14, fontWeight: '800' },
  disabled: { color: '#7b867c' },
  itinerary: { gap: 4 },
  itineraryHeading: { color: '#18221a', fontSize: 18, fontWeight: '800', marginBottom: 4 },
  itineraryRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  itinerarySelected: { backgroundColor: '#dce9dc' },
  stepNumber: { color: '#214632', width: 24, textAlign: 'center', fontWeight: '800' },
  itineraryCopy: { flex: 1, gap: 2 },
  itineraryTitle: { color: '#18221a', fontSize: 15, fontWeight: '700' },
});
