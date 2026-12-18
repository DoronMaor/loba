import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '@/animations/motion-preferences';
import { Wordmark } from '@/components/brand/wordmark';

import { getSplashKeyframes, splashTiming } from './keyframes';

export function Splash({ width, height, top, onFinish }: {
  width: number;
  height: number;
  top: number;
  onFinish: () => void;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion === null) return;
    if (reducedMotion) {
      onFinish();
      return;
    }
    const animation = Animated.sequence([
      Animated.delay(splashTiming.holdMs),
      Animated.timing(progress, { toValue: 1, duration: splashTiming.morphMs, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
    ]);

    animation.start(({ finished }) => { if (finished) onFinish(); });
    return () => animation.stop();
  }, [onFinish, progress, reducedMotion]);

  const frames = getSplashKeyframes(width, height, top);
  const interpolate = (property: Exclude<keyof (typeof frames)[number], 'phase'>) => progress.interpolate({
    inputRange: frames.map((frame) => frame.phase),
    outputRange: frames.map((frame) => frame[property]),
  });

  return (
    <View pointerEvents="auto" style={styles.overlay} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[
        styles.shape,
        {
          left: interpolate('left'),
          top: interpolate('top'),
          width: interpolate('width'),
          height: interpolate('height'),
          borderRadius: interpolate('radius'),
        },
      ]}>
        <Animated.View style={{ transform: [{ scale: interpolate('logoScale') }] }}>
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
