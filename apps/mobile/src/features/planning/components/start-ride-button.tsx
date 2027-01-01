
import { useEffect, useRef, useState } from 'react';
import { router, useNavigation } from 'expo-router';
import { CommonActions } from 'expo-router/react-navigation';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/app-text';
import { AtlasAction, atlasCopy as t } from '@/components/ui/fold-atlas';
import { playHaptic } from '@/components/ui/selection-feedback';
import { useActiveJourneyActions, type StartJourneyParams } from '@/features/journey/hooks/active-journey-context';
import { useReducedMotion } from '@/animations/motion-preferences';
import { useTheme, themedStyles } from '@/theme/index';
import { RideNavigationMark } from './ride-navigation-mark';

export function StartRideButton({ params }: { params: StartJourneyParams }) {
  const { atlas } = useTheme();
  const styles = useStyles();
  const navigation = useNavigation();
  const { startJourney } = useActiveJourneyActions();
  const reducedMotion = useReducedMotion();
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  const [state, setState] = useState<'idle' | 'starting' | 'failed'>('idle');
  const busy = state === 'starting';
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (!busy) {
      pulse.value = 1;
      return;
    }
    if (reducedMotion !== false) {
      pulse.value = 0.55;
      return;
    }
    pulse.value = 0.45;
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.85, { duration: 600, easing: Easing.inOut(Easing.cubic) }),
        withTiming(0.45, { duration: 600, easing: Easing.inOut(Easing.cubic) }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(pulse);
  }, [busy, pulse, reducedMotion]);

  const leadingStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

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
      playHaptic('success');
      try {
        const stack = navigation.getState();
        const prefix = stack?.routes.slice(0, stack.index);
        // The completed comparison and its quote aren't valid destinations for Back.
        // Preserve the actual caller's routes/keys, not a synthetic Home or a
        // dismiss-then-push sequence that flashes the planner during navigation.
        if (stack?.routes[stack.index]?.name === 'plan/details' && prefix?.at(-1)?.name === 'plan/results') {
          prefix.pop();
          if (prefix.at(-1)?.name === 'plan') prefix.pop();
          if (prefix.length > 0) {
            navigation.dispatch(CommonActions.reset({ ...stack, index: prefix.length - 1, routes: prefix }));
          } else {
            router.replace('/');
          }
        } else {
          router.replace('/');
        }
        if (mounted.current) {
          locked.current = false;
          setState('idle');
        }
        return;
      } catch {
        // Navigation failure falls through to retry state.
      }
    }
    locked.current = false;
    if (mounted.current) {
      setState('failed');
      playHaptic('error');
    }
  }

  return (
    <>
      {state === 'failed' && (
        <Text accessibilityRole="alert" style={styles.error}>{t('Couldn’t start the ride. Tap Start ride to retry.','לא ניתן להתחיל את הנסיעה. לחצו שוב על התחלת נסיעה.')}</Text>
      )}
      <AtlasAction label={busy ? t('Starting ride…','הנסיעה מתחילה…') : t('Start ride','התחלת נסיעה')}
        accessibilityLabel={t('Start ride','התחלת נסיעה')} busy={busy} disabled={busy} onPress={() => { void start(); }}
        leading={(
          <Animated.View style={leadingStyle} accessible={false} importantForAccessibility="no">
            <RideNavigationMark color={busy ? atlas.ink : atlas.onAction} />
          </Animated.View>
        )} />
    </>
  );
}

const useStyles = themedStyles(({ typography, colors }) => StyleSheet.create({
  error: { ...typography.description, color: colors.warning, textAlign: 'center', marginBottom: 6 },
}));
