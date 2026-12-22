import { typeSize, typeWeight } from '@/theme/typography';
import { ServiceBadge } from '@/components/service-badge';
import { isRail } from '@/api/transport-mode';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { type ComponentRef, memo, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RideRing, rideAccent } from './ride-ring';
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
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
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
    void startJourney({ destinationId, routeId, origin, pickup, dropoff }).then((ok) => {
      // The provider changes to loading before the request settles. That is
      // not an unmount; a failed direct-link start must still offer a way out.
      if (mounted.current && !ok) setFailed(true);
    });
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
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const previousMode = useRef(mode);
  useEffect(() => {
    // A local update needs its new instruction in view, not another screen entrance.
    if (previousMode.current !== mode) scroll.current?.scrollTo({ y: 0, animated: false });
    previousMode.current = mode;
  }, [mode]);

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
    ? 'Scheduled times'
    : feedStatus === 'stale'
      ? 'Stale prediction · Using last observation'
      : acknowledgedUpdate ?? (feedStatus === 'simulated' ? 'Simulated tracking' : 'Live tracking');

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View><Wordmark size={24} /><Text style={styles.meta}>Sample ride</Text></View>
          <View style={styles.arrival}>
            <Text style={styles.time}>Arrive {scenario.arrival}</Text>
            <Text style={styles.meta}>{remainingMinutes} min remaining</Text>
          </View>
        </View>
        {mode === 'zen' && (
          <View style={styles.modeSection}>
            <View style={styles.center}>
              <Text accessibilityLiveRegion="polite" style={[styles.status, feedStatus === 'stale' ? styles.warning : feedStatus !== 'live' && styles.neutral]}>●  {statusText}</Text>
              <RideRing size={ringSize} progress={progress} color={accent}>
                <Icon name={symbol} size={ringSize / 3} color={colors.white} />
              </RideRing>
              <View accessible accessibilityLiveRegion="polite" style={styles.instructions}>
                <Text accessibilityRole="header" style={styles.heading}>{activeStep.action}</Text>
                <Text style={styles.place}>{activeStep.action === 'Enjoy the ride' ? 'Get off at ' : ''}{activeStep.stopName}</Text>
                {line && (activeStep.kind === 'bus' || isRail(activeStep.kind)) && (
                  <ServiceBadge mode={activeStep.kind} line={line} variant="guidance" />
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
                  onPress={() => setFeedStatus(feedStatus === 'simulated' || feedStatus === 'live' ? 'stale' : feedStatus === 'stale' ? 'scheduled' : 'simulated')} style={styles.simChip}>
                  <Text style={styles.meta}>Feed: {feedStatus}</Text>
                </FeedbackPressable>
              </View>
            )}
          </View>
        )}
        {mode === 'updates' && (
          <View style={styles.modeSection}>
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
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}, (previous, next) => {
  // Keep the outgoing scene intact until the stack removes it. The provider
  // emits an arrival step and then clears the ride before the navigator finishes returning to Home.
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
  status: { ...typography.description, fontWeight: typeWeight.semibold, color: green, textAlign: 'center' },
  neutral: { color: colors.onDarkMuted },
  warning: { color: colors.warningBright },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  instructions: { alignItems: 'center', gap: spacing.xs },
  heading: { ...typography.bigTitle, color: colors.white, textAlign: 'center' },
  place: { ...typography.sectionTitle, color: colors.white, textAlign: 'center' },
  caption: { ...typography.description, color: colors.onDarkMuted, textAlign: 'center', fontSize: typeSize.body },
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
