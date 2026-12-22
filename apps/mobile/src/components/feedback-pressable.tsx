import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';
import { useReducedMotion } from '@/animations/motion-preferences';

const MotionPressable = Animated.createAnimatedComponent(Pressable);

const feedback = {
  small: { opacity: 0.72, scale: 0.97 },
  regular: { opacity: 0.82, scale: 0.985 },
  large: { opacity: 0.9, scale: 0.995 },
} as const;

type FeedbackProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: Readonly<{ pressed: boolean; hovered: boolean }>) => StyleProp<ViewStyle>);
};

export function FeedbackPressable({ onLayout, style, onPressIn, onPressOut, onHoverIn, onHoverOut, onFocus, onBlur, ...props }: FeedbackProps) {
  const [size, setSize] = useState<keyof typeof feedback>('regular');
  const [pressed, setPressed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const reducedMotion = useReducedMotion();
  const hasStyleFn = typeof style === 'function';

  useEffect(() => {
    if (reducedMotion !== false) {
      progress.stopAnimation();
      progress.setValue(0);
    }
    return () => progress.stopAnimation();
  }, [progress, reducedMotion]);
  function respond(isPressed: boolean) {
    if (hasStyleFn || reducedMotion !== false) setPressed(isPressed);
    progress.stopAnimation();
    if (reducedMotion !== false) return;
    Animated.timing(progress, {
      toValue: isPressed ? 1 : 0,
      duration: isPressed ? 65 : 110,
      easing: Easing.out(isPressed ? Easing.quad : Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    }).start();
  }

  const base = hasStyleFn ? style({ pressed, hovered }) : style;
  const transform = StyleSheet.flatten(base)?.transform;
  const { scale, opacity } = useMemo(() => ({
    scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, feedback[size].scale] }),
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, props.disabled ? 1 : feedback[size].opacity] }),
  }), [progress, size, props.disabled]);

  return (
    <MotionPressable
      {...props}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        const edge = Math.min(width, height);
        const nextSize = edge <= 32 ? 'small' : edge <= 56 ? 'regular' : 'large';
        if (nextSize !== size) setSize(nextSize);
        onLayout?.(event);
      }}
      onFocus={event => { setFocused(true); onFocus?.(event); }}
      onBlur={event => { setFocused(false); onBlur?.(event); }}
      onHoverIn={(event) => { if (hasStyleFn) setHovered(true); onHoverIn?.(event); }}
      onHoverOut={(event) => { if (hasStyleFn) setHovered(false); onHoverOut?.(event); }}
      onPressIn={(event) => { respond(true); onPressIn?.(event); }}
      onPressOut={(event) => { respond(false); onPressOut?.(event); }}
      style={[
        base,
        !hasStyleFn && reducedMotion === false && { opacity },
        reducedMotion !== false && pressed && !props.disabled && { opacity: feedback[size].opacity },
        focused && !props.disabled && { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2, outlineColor: colors.inkMuted },
        !props.disabled && typeof transform !== 'string' && { transform: [...(transform ?? []), { scale }] },
      ]}
    />
  );
}
