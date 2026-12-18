import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useReducedMotion } from '@/animations/motion-preferences';
import { Wordmark } from '@/components/brand/wordmark';

import { getSplashKeyframes, splashTiming } from './keyframes';

export function Splash({ width, height, top, onFinish }: {
  width: number;
  height: number;
  top: number;
  onFinish: () => void;
}) {
  const progress = useSharedValue(0);

  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion === null) return;
    if (reducedMotion) {
      onFinish();
      return;
    }
    progress.value = withDelay(splashTiming.holdMs, withTiming(1, {
      duration: splashTiming.morphMs, easing: Easing.inOut(Easing.cubic),
    }, (finished) => {
      if (finished) scheduleOnRN(onFinish);
    }));
    return () => cancelAnimation(progress);
  }, [onFinish, progress, reducedMotion]);

  const frames = useMemo(() => {
    const keyframes = getSplashKeyframes(width, height, top);
    return {
      phase: keyframes.map((frame) => frame.phase),
      left: keyframes.map((frame) => frame.left),
      top: keyframes.map((frame) => frame.top),
      width: keyframes.map((frame) => frame.width),
      height: keyframes.map((frame) => frame.height),
      radius: keyframes.map((frame) => frame.radius),
      logoScale: keyframes.map((frame) => frame.logoScale),
    };
  }, [width, height, top]);
  const shapeStyle = useAnimatedStyle(() => ({
    left: interpolate(progress.value, frames.phase, frames.left),
    top: interpolate(progress.value, frames.phase, frames.top),
    width: interpolate(progress.value, frames.phase, frames.width),
    height: interpolate(progress.value, frames.phase, frames.height),
    borderRadius: interpolate(progress.value, frames.phase, frames.radius),
  }));
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(progress.value, frames.phase, frames.logoScale) }],
  }));

  return (
    <View pointerEvents="auto" style={styles.overlay} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.shape, shapeStyle]}>
        <Animated.View style={logoStyle}>
          <Wordmark size={29} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 5 },
  shape: { position: 'absolute', backgroundColor: '#202020', alignItems: 'center', justifyContent: 'center' },
});
