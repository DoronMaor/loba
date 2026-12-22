import { typeWeight } from '@/theme/typography';
import { useRef, useState } from 'react';
import { router, useNavigation } from 'expo-router';
import { CommonActions } from 'expo-router/react-navigation';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { playHaptic } from '@/components/selection-feedback';
import { useActiveJourney, type StartJourneyParams } from '@/features/journey/active-journey-context';
import { useReducedMotion } from '@/animations/motion-preferences';
import { colors, radii, typography } from '@/theme';
import { RideNavigationMark } from './ride-navigation-mark';

export function StartRideButton({ params }: { params: StartJourneyParams }) {
  const navigation = useNavigation();
  const { startJourney } = useActiveJourney();
  const reducedMotion = useReducedMotion();
  const locked = useRef(false);
  const [state, setState] = useState<'idle' | 'starting' | 'failed'>('idle');
  const busy = state === 'starting';

  async function start() {
    if (locked.current) return;
    locked.current = true;
    setState('starting');
    playHaptic('light');
    let started = false;
    try {
      started = await startJourney(params);
    } catch {
      // Unexpected start errors use the same retry state as an unavailable ride.
    }
    if (started) {
      const stack = navigation.getState();
      const prefix = stack?.routes.slice(0, stack.index);
      // The completed comparison and its quote aren't valid destinations for Back.
      // Preserve the actual caller's routes/keys, not a synthetic Home or a
      // dismiss-then-push sequence that flashes the planner during navigation.
      if (stack?.routes[stack.index]?.name === 'plan/details' && prefix?.at(-1)?.name === 'plan/results') {
        prefix.pop();
        if (prefix.at(-1)?.name === 'plan') prefix.pop();
        navigation.dispatch(CommonActions.reset({ ...stack, index: prefix.length, routes: [...prefix, { name: 'journey' }] }));
      } else {
        router.replace('/journey');
      }
      return;
    }
    locked.current = false;
    setState('failed');
    playHaptic('warning');
  }

  return (
    <>
      {state === 'failed' && (
        <Text accessibilityRole="alert" style={styles.error}>Couldn’t start the ride. Tap Start ride to retry.</Text>
      )}
      <FeedbackPressable
        accessibilityRole="button"
        accessibilityLabel="Start ride"
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        onPress={() => { void start(); }}
        style={styles.button}
      >
        {busy && reducedMotion === false ? <ActivityIndicator color={colors.brandGreen} style={styles.indicator} /> : (
          <RideNavigationMark opacity={busy ? 0.55 : 1} />
        )}
        <Text style={styles.label}>{busy ? 'Starting ride…' : 'Start ride'}</Text>
      </FeedbackPressable>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    width: '100%', minHeight: 56, borderRadius: radii.pill, backgroundColor: colors.darkElevated,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingVertical: 10,
  },
  indicator: { width: 22, height: 22 },
  label: { ...typography.buttonLabel, fontWeight: typeWeight.semibold },
  error: { ...typography.description, color: colors.warning, textAlign: 'center', marginBottom: 6 },
});
