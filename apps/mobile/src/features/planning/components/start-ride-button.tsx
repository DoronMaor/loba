
import { useRef, useState } from 'react';
import { router, useNavigation } from 'expo-router';
import { CommonActions } from 'expo-router/react-navigation';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { AtlasAction, atlasCopy as t } from '@/components/ui/fold-atlas';
import { playHaptic } from '@/components/ui/selection-feedback';
import { useActiveJourney, type StartJourneyParams } from '@/features/journey/hooks/active-journey-context';
import { useReducedMotion } from '@/animations/motion-preferences';
import { atlas, colors, typography } from '@/theme/index';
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
        <Text accessibilityRole="alert" style={styles.error}>{t('Couldn’t start the ride. Tap Start ride to retry.','לא ניתן להתחיל את הנסיעה. לחצו שוב על התחלת נסיעה.')}</Text>
      )}
      <AtlasAction label={busy ? t('Starting ride…','הנסיעה מתחילה…') : t('Start ride','התחלת נסיעה')}
        accessibilityLabel={t('Start ride','התחלת נסיעה')} busy={busy} disabled={busy} onPress={() => { void start(); }}
        leading={busy && reducedMotion === false ? <ActivityIndicator color={atlas.ink} style={styles.indicator}/> :
          <RideNavigationMark color={busy ? atlas.ink : atlas.onAction} opacity={busy ? 0.55 : 1}/>} />
    </>
  );
}

const styles = StyleSheet.create({
  indicator: { width: 22, height: 22 },
  error: { ...typography.description, color: colors.warning, textAlign: 'center', marginBottom: 6 },
});
