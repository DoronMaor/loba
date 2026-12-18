import { FeedbackPressable } from '@/components/feedback-pressable';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useMorph } from '@/animations/use-morph';
import { createRouteMapStyle } from '@/api/route-map';
import { BrandBadge, Wordmark } from '@/components/brand/wordmark';
import { Icon } from '@/components/icon';
import { JourneyPlan } from './journey-plan';
import { ArrivalScreen } from './arrival-screen';
import { useActiveJourney } from './active-journey-context';

const green = '#72df95';

function Ring({ size, children, color = green }: {
  size: number; children: ReactNode; color?: string;
}) {
  return (
    <View style={[styles.ring, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
        <Circle cx="100" cy="100" r="86" stroke="#333" strokeWidth={15} strokeDasharray="74 16" strokeLinecap="round" fill="none" />
        <Circle cx="100" cy="100" r="86" stroke={color} strokeWidth="15" strokeDasharray="74 16 74 16 74 16 74 200" strokeLinecap="round" fill="none" rotation="67" origin="100,100" />
      </Svg>
      {children}
    </View>
  );
}

function Button({ label, onPress, secondary = false }: { label: string; onPress: () => void; secondary?: boolean }) {
  return (
    <FeedbackPressable accessibilityRole="button" onPress={onPress} style={[styles.button, secondary && styles.secondary]}>
      <Text style={[styles.buttonLabel, secondary && styles.secondaryLabel]}>{label}</Text>
    </FeedbackPressable>
  );
}

function Timeline({ stops, currentIndex }: { stops: string[]; currentIndex: number }) {
  const visible = stops.length > 5 ? [...stops.slice(0, 4), stops[stops.length - 1]] : stops;
  const clamped = Math.max(0, Math.min(visible.length - 1, currentIndex));
  return (
    <View style={styles.timeline}>
      <View style={styles.timelineLine} />
      {visible.map((stop, index) => (
        <View style={styles.timelineItem} key={`${stop}-${index}`}>
          <View style={[styles.node, index < clamped && styles.passed, index === clamped && styles.current]}>
            {index < clamped && <Text style={styles.check}>✓</Text>}
          </View>
          <Text numberOfLines={2} style={styles.stopName}>{stop}</Text>
        </View>
      ))}
    </View>
  );
}

export function JourneyScreen() {
  const { width, height } = useWindowDimensions();
  const ringSize = Math.min(216, width - 72, Math.max(152, height * 0.28));
  const { destinationId, routeId, origin, pickup, dropoff } = useLocalSearchParams<{
    destinationId?: string; routeId?: string; origin?: string; pickup?: string; dropoff?: string;
  }>();
  const {
    status,
    mode,
    journey,
    arrival,
    dismissArrival,
    currentStepIndex,
    remainingMinutes,
    routeLine,
    disruptionIndex,
    acknowledgedUpdate,
    feedStatus,
    autoSimulate,
    startJourney,
    setMode,
    advanceStep,
    triggerDisruption,
    acknowledgeDisruption,
    setFeedStatus,
    setAutoSimulate,
  } = useActiveJourney();
  const [failed, setFailed] = useState(false);
  const didAutoStart = useRef(false);
  const sawActiveRide = useRef(false);
  const morph = useMorph();
  const hasRouteParams = Boolean(destinationId || routeId);

  useEffect(() => {
    if (journey) {
      sawActiveRide.current = true;
      return;
    }
    if (didAutoStart.current || sawActiveRide.current || arrival || status !== 'idle' || !hasRouteParams) return;
    didAutoStart.current = true;
    let active = true;
    void startJourney({ destinationId, routeId, origin, pickup, dropoff }).then((ok) => {
      if (active && !ok) setFailed(true);
    });
    return () => { active = false; };
  }, [status, journey, arrival, hasRouteParams, destinationId, routeId, origin, pickup, dropoff, startJourney]);

  useFocusEffect(useCallback(() => {
    if (status === 'idle' && sawActiveRide.current && !arrival) router.dismissTo('/');
  }, [arrival, status]));

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode !== 'zen') {
        setMode('zen');
        return true;
      }
      if (status === 'active' || status === 'disrupted') {
        router.dismissTo('/');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [mode, setMode, status]));

  const routeStyle = useMemo(
    () => (journey ? createRouteMapStyle(journey.route.geometry) : undefined),
    [journey],
  );

  if (arrival) return <ArrivalScreen arrival={arrival} onDone={() => {
    dismissArrival();
    router.dismissTo('/');
  }} />;

  if (!journey) {
    if (status === 'idle' && sawActiveRide.current) return null;
    const unavailable = failed || (status === 'idle' && !hasRouteParams);
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.center}>
          <Text style={styles.heading}>{unavailable ? 'Journey unavailable' : 'Loading journey…'}</Text>
          {unavailable && <Button label="Home" onPress={() => router.dismissTo('/')} />}
        </View>
      </SafeAreaView>
    );
  }

  const { trip, scenario, steps } = journey;
  const activeStep = steps[Math.min(currentStepIndex, steps.length - 1)];
  const line = routeLine ?? activeStep?.line ?? trip.line;
  const info = scenario.disruptions[disruptionIndex];
  const stop = activeStep?.stopName ?? scenario.nextStop;
  const isMap = mode === 'map';

  const statusText = feedStatus === 'scheduled'
    ? 'Scheduled fallback · Feed offline'
    : feedStatus === 'stale'
      ? 'Stale prediction · Using last observation'
      : acknowledgedUpdate ?? 'Everything on track';

  const timelineProgress = Math.min(
    scenario.stops.length - 1,
    Math.floor((currentStepIndex / Math.max(1, steps.length - 1)) * (scenario.stops.length - 1)),
  );

  return (
    <SafeAreaView style={[styles.screen, isMap && styles.mapScreen]}>
      <StatusBar barStyle={isMap ? 'dark-content' : 'light-content'} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          {isMap ? <BrandBadge /> : <Wordmark />}
          <Text style={[styles.arrival, isMap && styles.mapTime]}>
            {mode === 'updates' ? info.time : `Arrive ${scenario.arrival}`}
          </Text>
        </View>

        {mode === 'zen' && (
          <Animated.View key="zen" layout={morph.layout} entering={morph.entering} exiting={morph.exiting} style={styles.modeSection}>
            <View style={styles.topControls}>
              <FeedbackPressable
                accessibilityRole="button"
                accessibilityLabel="Cycle feed freshness"
                onPress={() => setFeedStatus(feedStatus === 'live' ? 'stale' : feedStatus === 'stale' ? 'scheduled' : 'live')}
                style={[styles.status, feedStatus !== 'live' && styles.statusWarn]}
              >
                <Text style={[styles.statusText, feedStatus !== 'live' && styles.statusWarnText]}>●  {statusText}</Text>
              </FeedbackPressable>
            </View>

            <View style={styles.center}>
              <Ring size={ringSize}>
                <Icon name={activeStep?.kind === 'walk' || activeStep?.kind === 'transfer' ? 'locate' : 'bus'} size={ringSize / 3} color="#fff" />
              </Ring>
              <Text accessibilityRole="header" style={styles.heading}>{activeStep?.action ?? 'Enjoy the ride'}</Text>
              <Text style={styles.caption}>
                {activeStep?.title} · {remainingMinutes} min remaining
              </Text>
              <Text style={styles.subCaption}>{activeStep?.detail}</Text>
            </View>

            <FeedbackPressable accessibilityRole="button" onPress={() => setMode('map')} style={styles.stopCard}>
              <Text style={styles.lineChip}>{line}</Text>
              <View style={styles.stopCopy}>
                <Text style={styles.cardTitle}>{stop}</Text>
                <Text style={styles.caption}>Step {currentStepIndex + 1} of {steps.length} · View journey</Text>
              </View>
              <Text style={styles.caption}>›</Text>
            </FeedbackPressable>

            <Timeline stops={scenario.stops} currentIndex={timelineProgress} />

            <View style={styles.simRow}>
              <FeedbackPressable accessibilityRole="button" onPress={advanceStep} style={styles.simChip}>
                <Text style={styles.simChipText}>Next step →</Text>
              </FeedbackPressable>
              <FeedbackPressable accessibilityRole="button" onPress={triggerDisruption} style={styles.simChip}>
                <Text style={styles.simChipText}>Simulate alert</Text>
              </FeedbackPressable>
              <FeedbackPressable accessibilityRole="button" onPress={() => setAutoSimulate(!autoSimulate)} style={styles.simChip}>
                <Text style={styles.simChipText}>{autoSimulate ? 'Auto: On' : 'Auto: Off'}</Text>
              </FeedbackPressable>
            </View>

            <Button label="View journey" onPress={() => setMode('map')} />
            <Button label="Minimize to map" onPress={() => router.dismissTo('/')} secondary />
          </Animated.View>
        )}

        {mode === 'map' && (
          <Animated.View key="map" layout={morph.layout} entering={morph.entering} exiting={morph.exiting} style={styles.modeSection}>
            <JourneyPlan steps={steps} currentStepIndex={currentStepIndex} route={routeStyle} busLine={routeLine} />
            <Button label="Return to Zen" onPress={() => setMode('zen')} />
          </Animated.View>
        )}

        {mode === 'updates' && (
          <Animated.View key="updates" layout={morph.layout} entering={morph.entering} exiting={morph.exiting} style={styles.modeSection}>
            <View style={styles.center}>
              <Ring size={ringSize} color={info.color}>
                <Icon name="bus" size={73} color={info.color} />
              </Ring>
              <Text accessibilityRole="header" style={styles.heading}>{info.title}</Text>
              <Text style={styles.caption}>{info.detail}</Text>
            </View>
            <View style={styles.summary}>
              <Text style={[styles.small, { color: info.color }]}>NEXT ACTION</Text>
              <Text style={styles.cardTitle}>{info.action}</Text>
            </View>
            <Button label="OK" onPress={() => acknowledgeDisruption('zen')} />
            <Button label="Show updated journey" secondary onPress={() => acknowledgeDisruption('map')} />
          </Animated.View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#111212' },
  mapScreen: { backgroundColor: '#edf0e8' },
  content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, gap: 16 },
  modeSection: { flexGrow: 1, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 40 },
  topControls: { alignItems: 'center' },
  arrival: { color: '#efefee', fontSize: 16, fontWeight: '500' },
  mapTime: { color: '#161716' },
  status: { alignSelf: 'center', borderWidth: 1, borderColor: '#35473e', backgroundColor: '#19241e', borderRadius: 26, paddingHorizontal: 14, paddingVertical: 8 },
  statusWarn: { borderColor: '#5c4928', backgroundColor: '#292114' },
  statusText: { color: green, fontWeight: '600' },
  statusWarnText: { color: '#e8bd6a' },
  center: { alignItems: 'center', gap: 6, paddingVertical: 4 },
  ring: { alignItems: 'center', justifyContent: 'center' },
  heading: { color: '#fff', fontSize: 30, fontWeight: '800', textAlign: 'center' },
  caption: { color: '#b9b9b9', fontSize: 15, textAlign: 'center' },
  subCaption: { color: '#8f9691', fontSize: 13, textAlign: 'center' },
  stopCard: { minHeight: 62, padding: 10, borderColor: '#383838', borderTopWidth: 1, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  stopCopy: { flex: 1, gap: 4 },
  lineChip: { color: '#fff', backgroundColor: '#245b97', paddingVertical: 8, paddingHorizontal: 13, borderRadius: 10, fontSize: 19, fontWeight: '700' },
  cardTitle: { fontSize: 20, color: '#fff', fontWeight: '700' },
  timeline: { position: 'relative', flexDirection: 'row', justifyContent: 'space-between', gap: 2, paddingBottom: 4 },
  timelineLine: { position: 'absolute', top: 9, left: '8%', right: '8%', height: 3, backgroundColor: '#555' },
  timelineItem: { flex: 1, alignItems: 'center', gap: 7 },
  node: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#656565', alignItems: 'center', justifyContent: 'center' },
  passed: { backgroundColor: green },
  current: { borderColor: green, borderWidth: 3, backgroundColor: '#fff' },
  check: { color: '#112419', fontWeight: '800', fontSize: 12 },
  stopName: { color: '#b9b9b9', textAlign: 'center', fontSize: 12 },
  simRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
  simChip: { backgroundColor: '#202421', borderWidth: 1, borderColor: '#323a34', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  simChipText: { color: '#d6e3d9', fontSize: 12, fontWeight: '700' },
  button: { minHeight: 50, borderRadius: 26, backgroundColor: '#fafafa', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  buttonLabel: { color: '#171717', fontWeight: '800', fontSize: 16 },
  secondary: { backgroundColor: 'transparent' },
  secondaryLabel: { color: '#aaa' },
  small: { color: '#b9b9b9', fontSize: 11, marginBottom: 4 },
  summary: { backgroundColor: '#262727', borderRadius: 16, padding: 16, gap: 12 },
});
