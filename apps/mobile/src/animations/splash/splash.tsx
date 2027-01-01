import { colors } from '@/theme';
import { useCallback, useEffect, useMemo, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useReducedMotion } from '@/animations/motion-preferences';
import { Wordmark } from '@/components/brand/wordmark';

import { getSplashKeyframes, splashTiming } from './keyframes';

export function Splash({ width, height, top, ready = true, onFinish }: {
  width: number;
  height: number;
  top: number;
  ready?: boolean;
  onFinish: () => void;
}) {
  const progress = useSharedValue(0);
  const [artworkReady, setArtworkReady] = useState(false);
  const markArtworkReady = useCallback(() => setArtworkReady(true), []);

  const reducedMotion = useReducedMotion();

  const [morphing, setMorphing] = useState(false);

  useEffect(() => {
    if (!artworkReady || reducedMotion === null) return;
    SplashScreen.hide();
  }, [artworkReady, reducedMotion]);

  useEffect(() => {
    if (!artworkReady || reducedMotion === null || !ready) return;
    if (reducedMotion) {
      onFinish();
      return;
    }
    const timer = setTimeout(() => setMorphing(true), splashTiming.holdMs);
    progress.value = withDelay(splashTiming.holdMs, withTiming(1, {
      duration: splashTiming.morphMs, easing: Easing.inOut(Easing.cubic),
    }, (finished) => {
      if (finished) scheduleOnRN(onFinish);
    }));
    return () => {
      clearTimeout(timer);
      cancelAnimation(progress);
    };
  }, [artworkReady, onFinish, progress, ready, reducedMotion]);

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
    <View pointerEvents={morphing ? 'none' : 'auto'} style={styles.overlay} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.shape, shapeStyle]}>
        <Animated.View style={logoStyle}>
          <Wordmark size={29} onReady={markArtworkReady} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 5 },
  shape: { position: 'absolute', backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
});
