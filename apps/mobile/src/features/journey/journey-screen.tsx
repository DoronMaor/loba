import { isRail, transportColors, transportLabels } from '@/api/transport-mode';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RideRing, rideAccent } from './ride-ring';
import { useMorph } from '@/animations/use-morph';
import { colors, buttons, typography, spacing, radii } from '@/theme';
import { rideStepTitle } from '@/api/journey';
import { Wordmark } from '@/components/brand/wordmark';
import { Icon } from '@/components/icon';
import { rideIcon } from './ride-guidance';
import { useActiveJourney } from './active-journey-context';

const green = colors.accentBright;

function Button({ label, onPress, secondary = false }: { label: string; onPress: () => void; secondary?: boolean }) {
  return (
    <FeedbackPressable accessibilityRole="button" onPress={onPress} style={[styles.button, secondary && styles.secondary]}>
      <Text style={[styles.buttonLabel, secondary && styles.secondaryLabel]}>{label}</Text>
    </FeedbackPressable>
  );
}

export function JourneyScreen() {
  const ride = useActiveJourney();
  const { journey, status, arrival, startJourney } = ride;
  const leaving = useRef(false);
  const goHome = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    router.dismissTo('/');
  }, []);
  const { destinationId, routeId, origin, pickup, dropoff } = useLocalSearchParams<{
    destinationId?: string; routeId?: string; origin?: string; pickup?: string; dropoff?: string;
  }>();
  const [failed, setFailed] = useState(false);
  const didAutoStart = useRef(false);
  const sawActiveRide = useRef(false);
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
    if (status === 'idle' && (sawActiveRide.current || arrival)) goHome();
  }, [arrival, status, goHome]));

  return <JourneyView ride={ride} unavailable={failed || (status === 'idle' && !hasRouteParams)} goHome={goHome} />;
}

type JourneyViewProps = {
  ride: ReturnType<typeof useActiveJourney>;
  unavailable: boolean;
  goHome: () => void;
};

const JourneyView = memo(function JourneyView({ ride, unavailable, goHome }: JourneyViewProps) {
  const { width, height } = useWindowDimensions();
  const ringSize = Math.min(188, width - 72, Math.max(112, height * 0.22));
  const {
    status, mode, journey, currentStepIndex, remainingMinutes, routeLine, disruptionIndex,
    acknowledgedUpdate, feedStatus, autoSimulate, advanceStep, triggerDisruption,
    acknowledgeDisruption, setFeedStatus, setAutoSimulate,
  } = ride;
  const [toolsOpen, setToolsOpen] = useState(false);
  const morph = useMorph();

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode === 'updates') {
        acknowledgeDisruption();
        return true;
      }
      if (status === 'active' || status === 'disrupted') {
        goHome();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [mode, status, acknowledgeDisruption, goHome]));

  if (!journey) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.center}>
          <Text style={styles.heading}>{unavailable ? 'Journey unavailable' : 'Loading journey…'}</Text>
          {unavailable && <Button label="Home" onPress={goHome} />}
        </View>
      </SafeAreaView>
    );
  }

  const { trip, scenario, steps } = journey;
  const activeStep = steps[Math.min(currentStepIndex, steps.length - 1)];
  const line = activeStep.kind === 'bus' ? routeLine ?? activeStep.line : activeStep.line;
  const symbol = rideIcon(activeStep);
  const progress = currentStepIndex / Math.max(1, steps.length - 1);
  const accent = rideAccent(activeStep);
  const next = steps[currentStepIndex + 1];
  const info = scenario.disruptions[disruptionIndex];

  const statusText = feedStatus === 'scheduled'
    ? 'Scheduled fallback · Feed offline'
    : feedStatus === 'stale'
      ? 'Stale prediction · Using last observation'
      : acknowledgedUpdate ?? 'Everything on track';

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView key={mode} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View><Wordmark size={24} /><Text style={styles.meta}>Sample ride</Text></View>
          <View style={styles.arrival}>
            <Text style={styles.time}>Arrive {scenario.arrival}</Text>
            <Text style={styles.meta}>{remainingMinutes} min remaining</Text>
          </View>
        </View>
        {mode === 'zen' && (
          <Animated.View key="zen" entering={morph.entering} style={styles.modeSection}>
            <View style={styles.center}>
              <Text accessibilityLiveRegion="polite" style={[styles.status, feedStatus !== 'live' && styles.warning]}>●  {statusText}</Text>
              <RideRing size={ringSize} progress={progress} color={accent}>
                <Icon name={symbol} size={ringSize / 3} color={colors.white} />
              </RideRing>
              <View accessible accessibilityLiveRegion="polite" style={styles.instructions}>
                <Text accessibilityRole="header" style={styles.heading}>{activeStep.action}</Text>
                <Text style={styles.place}>{activeStep.action === 'Enjoy the ride' ? 'Get off at ' : ''}{activeStep.stopName}</Text>
                {line && (activeStep.kind === 'bus' || isRail(activeStep.kind)) && (
                  <View style={[styles.badge, { backgroundColor: transportColors[activeStep.kind] }, activeStep.kind === 'train' && styles.trainBadge]}>
                    <Icon name={activeStep.kind} size={18} color={colors.white} />
                    <Text style={styles.service}>{transportLabels[activeStep.kind]} {line}</Text>
                  </View>
                )}
                <Text style={styles.caption}>{activeStep.action === 'Enjoy the ride'
                  ? activeStep.stops + ' stops remaining · ' + activeStep.minutes + ' min'
                  : activeStep.detail}</Text>
              </View>
            </View>
            {next && (
              <View style={styles.summary}>
                <Text style={styles.eyebrow}>UP NEXT · STEP {currentStepIndex + 2} OF {steps.length}</Text>
                <Text style={styles.cardTitle}>{rideStepTitle(next, routeLine)}</Text>
                <Text style={styles.meta}>{next.detail}</Text>
              </View>
            )}
            <Button label="Minimize to map" onPress={goHome} secondary />
            <FeedbackPressable accessibilityRole="button" accessibilityState={{ expanded: toolsOpen }}
              onPress={() => setToolsOpen(!toolsOpen)} style={styles.tools}>
              <Text style={styles.meta}>{toolsOpen ? 'Hide simulation controls' : 'Show simulation controls'}</Text>
            </FeedbackPressable>
            {toolsOpen && (
              <View style={styles.simRow}>
                <FeedbackPressable accessibilityRole="button" onPress={advanceStep} style={styles.simChip}>
                  <Text style={styles.meta}>Next cue</Text>
                </FeedbackPressable>
                <FeedbackPressable accessibilityRole="button" onPress={triggerDisruption} style={styles.simChip}>
                  <Text style={styles.meta}>Simulate alert</Text>
                </FeedbackPressable>
                <FeedbackPressable accessibilityRole="switch" accessibilityState={{ checked: autoSimulate }}
                  onPress={() => setAutoSimulate(!autoSimulate)} style={styles.simChip}>
                  <Text style={styles.meta}>{autoSimulate ? 'Auto: On' : 'Auto: Off'}</Text>
                </FeedbackPressable>
                <FeedbackPressable accessibilityRole="button" accessibilityLabel="Cycle feed freshness"
                  onPress={() => setFeedStatus(feedStatus === 'live' ? 'stale' : feedStatus === 'stale' ? 'scheduled' : 'live')} style={styles.simChip}>
                  <Text style={styles.meta}>Feed: {feedStatus}</Text>
                </FeedbackPressable>
              </View>
            )}
          </Animated.View>
        )}
        {mode === 'updates' && (
          <Animated.View key="updates" entering={morph.entering} style={styles.modeSection}>
            <View style={styles.center}>
              <Text style={styles.meta}>Simulated update · Line {routeLine ?? trip.line}</Text>
              <RideRing size={ringSize} progress={progress} color={info.color}>
                <Icon name={info.rerouteLine ? 'swap' : 'bus'} size={ringSize / 3} color={info.color} />
              </RideRing>
              <Text accessibilityRole="header" style={styles.heading}>{info.title}</Text>
              <Text style={styles.caption}>{info.detail}</Text>
            </View>
            <View accessibilityRole="alert" style={styles.summary}>
              <Text style={[styles.eyebrow, { color: info.color }]}>NEXT ACTION</Text>
              <Text style={styles.cardTitle}>{info.action}</Text>
            </View>
            <Button label="Return to Zen" onPress={() => acknowledgeDisruption()} />
            <Button label="Show updated journey" secondary onPress={() => { acknowledgeDisruption(); goHome(); }} />
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}, (previous, next) => {
  // Keep the outgoing scene intact until the stack removes it. The provider
  // emits an arrival step and then clears the ride before the fade finishes.
  if (!previous.ride.journey) return false;
  const { journey, currentStepIndex } = next.ride;
  return !journey || journey.steps[currentStepIndex]?.kind === 'arrived';
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.dark },
  content: { flexGrow: 1, width: '100%', maxWidth: 490, alignSelf: 'center', padding: spacing.md, gap: spacing.sm },
  modeSection: { flexGrow: 1, gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  arrival: { alignItems: 'flex-end', flexShrink: 1 },
  time: { ...typography.cardTitle, fontVariant: ['tabular-nums'], color: colors.white },
  meta: { ...typography.description, color: colors.onDarkMuted },
  status: { ...typography.description, fontWeight: '600', color: green, textAlign: 'center' },
  warning: { color: colors.warningBright },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  instructions: { alignItems: 'center', gap: spacing.xs },
  heading: { ...typography.bigTitle, color: colors.white, textAlign: 'center' },
  place: { ...typography.sectionTitle, color: colors.white, textAlign: 'center' },
  caption: { ...typography.description, color: colors.onDarkMuted, textAlign: 'center', fontSize: 15 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 5, borderRadius: radii.sm },
  trainBadge: { borderColor: colors.white, borderWidth: 1 },
  service: { ...typography.buttonLabel, writingDirection: 'ltr' },
  cardTitle: { ...typography.cardTitle, color: colors.white },
  simRow: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  tools: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  simChip: { ...buttons.secondary, backgroundColor: colors.darkElevated },
  button: { ...buttons.primary, backgroundColor: colors.surface },
  buttonLabel: { ...typography.buttonLabel, color: colors.ink },
  secondary: { backgroundColor: 'transparent' },
  secondaryLabel: { color: colors.onDarkMuted },
  eyebrow: { ...typography.eyebrow, color: colors.onDarkMuted },
  summary: { backgroundColor: colors.darkElevated, borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs },
});
