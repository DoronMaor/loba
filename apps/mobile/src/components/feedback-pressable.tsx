import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { useReducedMotion } from '@/animations/motion-preferences';

const MotionPressable = Animated.createAnimatedComponent(Pressable);

const feedback = {
  small: { opacity: 0.72, scale: 0.92 },
  regular: { opacity: 0.82, scale: 0.96 },
  large: { opacity: 0.9, scale: 0.98 },
} as const;

export function FeedbackPressable({ onLayout, style, onPressIn, onPressOut, onHoverIn, onHoverOut, ...props }: PressableProps) {
  const [size, setSize] = useState<keyof typeof feedback>('regular');
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion !== false) {
      progress.stopAnimation();
      progress.setValue(0);
    }
    return () => progress.stopAnimation();
  }, [progress, reducedMotion]);
  function respond(isPressed: boolean) {
    setPressed(isPressed);
    progress.stopAnimation();
    if (reducedMotion !== false) return;
    Animated.timing(progress, {
      toValue: isPressed ? 1 : 0,
      duration: isPressed ? 95 : 160,
      easing: Easing.out(isPressed ? Easing.quad : Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    }).start();
  }

  const base = typeof style === 'function' ? style({ pressed, hovered }) : style;
  const transform = StyleSheet.flatten(base)?.transform;
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, feedback[size].scale] });

  return (
    <MotionPressable
      {...props}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        const edge = Math.min(width, height);
        setSize(edge <= 32 ? 'small' : edge <= 56 ? 'regular' : 'large');
        onLayout?.(event);
      }}
      onHoverIn={(event) => { setHovered(true); onHoverIn?.(event); }}
      onHoverOut={(event) => { setHovered(false); onHoverOut?.(event); }}
      onPressIn={(event) => { respond(true); onPressIn?.(event); }}
      onPressOut={(event) => { respond(false); onPressOut?.(event); }}
      style={[
        base,
        pressed && !props.disabled && { opacity: feedback[size].opacity },
        !props.disabled && typeof transform !== 'string' && { transform: [...(transform ?? []), { scale }] },
      ]}
    />
  );
}
