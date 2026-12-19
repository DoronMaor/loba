import { useRef, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';
import { useReducedMotion } from '@/animations/motion-preferences';
import { playHaptic } from '@/components/selection-feedback';
import { useActiveJourney, type StartJourneyParams } from '@/features/journey/active-journey-context';
import { colors, radii, typography } from '@/theme';

const handle = 48;
const inset = 4;
const threshold = 0.8;
const settle = { stiffness: 400, damping: 40, mass: 1, overshootClamping: true };

// Keep the gesture linear inside the track. Only the visible overshoot is resisted.
export function handleOffset(distance: number, travel: number) {
  'worklet';
  const edge = Math.max(0, Math.min(distance, travel));
  const excess = distance - edge;
  return edge + excess / (1 + Math.abs(excess) / 3);
}

export function StartRideSlider({ params }: { params: StartJourneyParams }) {
  const { startJourney } = useActiveJourney();
  const reduced = useReducedMotion() !== false;
  const travel = useSharedValue(0);
  const progress = useSharedValue(0);
  const grabbedAt = useSharedValue(0);
  const pressed = useSharedValue(false);
  const ticked = useSharedValue(false);
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function start() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setFailed(false);
    progress.value = reduced ? 1 : withSpring(1, settle);
    const started = await startJourney(params);
    if (started) {
      playHaptic('success');
      router.replace('/journey');
      return;
    }
    locked.current = false;
    setBusy(false);
    setFailed(true);
    progress.value = reduced ? 0 : withSpring(0, settle);
    playHaptic('warning');
  }

  const pan = usePanGesture({
    enabled: !busy,
    minDistance: 1,
    shouldCancelWhenOutside: false,
    maxPointers: 1,
    onBegin: () => {
      'worklet';
      cancelAnimation(progress);
      grabbedAt.value = progress.value;
      pressed.value = true;
      ticked.value = false;
      scheduleOnRN(playHaptic, 'light');
    },
    onUpdate: (event) => {
      'worklet';
      const width = travel.value;
      if (width <= 0) return;
      const distance = grabbedAt.value * width + event.translationX;
      const visible = reduced ? Math.max(0, Math.min(distance, width)) : handleOffset(distance, width);
      progress.value = visible / width;
      if (progress.value >= threshold && !ticked.value && event.translationX > 0) {
        ticked.value = true;
        scheduleOnRN(playHaptic, 'selection');
      }
    },
    onDeactivate: (event) => {
      'worklet';
      pressed.value = false;
      const width = travel.value;
      const release = grabbedAt.value * width + event.translationX;
      if (!event.canceled && width > 0 && event.translationX > 0 && release >= width * threshold) {
        scheduleOnRN(start);
        return;
      }
      // Bound the return velocity so a short flick cannot carry the handle to the end.
      const velocity = event.canceled || !width ? 0 : Math.max(-4, Math.min(0, event.velocityX / width));
      progress.value = reduced ? 0 : withSpring(0, { ...settle, velocity });
    },
    onFinalize: () => {
      'worklet';
      // A touch ending before activation still needs to resume the interrupted return.
      if (!pressed.value) return;
      pressed.value = false;
      progress.value = reduced ? 0 : withSpring(0, settle);
    },
  });

  const position = useAnimatedStyle(() => {
    const x = progress.value * travel.value;
    return {
      transform: [{ translateX: x }, { scale: pressed.value && !reduced ? 1.04 : 1 }],
      backgroundColor: progress.value >= threshold ? colors.greenSoft : pressed.value ? colors.surfaceMuted : colors.white,
    };
  });
  const fill = useAnimatedStyle(() => ({
    transform: [{ translateX: (Math.max(0, Math.min(1, progress.value)) - 1) * (travel.value + handle + inset * 2) }],
  }));
  const label = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, 1 - progress.value * 3)) }));
  const keyboard = {
    onKeyDown(event: { key?: string; nativeEvent?: { key: string }; repeat?: boolean; preventDefault: () => void }) {
      const key = event.key ?? event.nativeEvent?.key;
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        if (!event.repeat) void start();
      }
    },
  };

  return (
    <View>
      {failed && <Text accessibilityRole="alert" style={styles.error}>Couldn’t start the ride. Slide again to retry.</Text>}
      <View
        {...keyboard}
        testID="start-ride-slider"
        accessible
        accessibilityRole="button"
        accessibilityLabel="Start ride"
        accessibilityHint="Slide right or activate to start your ride"
        accessibilityState={{ busy, disabled: busy }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName === 'activate') void start(); }}
        onAccessibilityTap={() => void start()}
        tabIndex={0}
        onLayout={({ nativeEvent }) => { travel.value = Math.max(0, nativeEvent.layout.width - handle - 2 * inset); }}
        style={styles.track}
      >
        <Animated.View pointerEvents="none" style={[styles.fill, fill]} />
        <Animated.Text pointerEvents="none" style={[styles.label, label]}>Slide to start ride</Animated.Text>
        <GestureDetector gesture={pan} touchAction="none">
          <Animated.View testID="start-ride-handle" style={[styles.handle, position]}>
            {busy ? <ActivityIndicator color={colors.green} /> : (
              <Svg width={26} height={26} viewBox="0 0 26 26" pointerEvents="none">
                <Path d="M4 13h18m-8-8 8 8-8 8" stroke={colors.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </Svg>
            )}
          </Animated.View>
        </GestureDetector>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { direction: 'ltr', backgroundColor: colors.darkElevated, borderRadius: radii.pill, overflow: 'hidden', minHeight: handle + inset * 2, justifyContent: 'center' },
  fill: { ...StyleSheet.absoluteFill, backgroundColor: colors.green, borderRadius: radii.pill },
  label: { ...typography.buttonLabel, textAlign: 'center', paddingHorizontal: handle + inset * 2, paddingVertical: 8 },
  handle: { position: 'absolute', start: inset, width: handle, height: handle, borderRadius: radii.pill, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  error: { ...typography.description, color: colors.amber, textAlign: 'center', marginBottom: 6 },
});
