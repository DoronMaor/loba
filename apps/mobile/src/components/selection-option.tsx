import { useReducedMotion } from '@/animations/motion-preferences';
import { colors } from '@/theme';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { FeedbackPressable } from './feedback-pressable';

type Props = Omit<PressableProps, 'children' | 'style' | 'accessibilityState'> & {
  selected: boolean;
  style?: StyleProp<ViewStyle>;
  children: (foreground: string) => ReactNode;
};

export function SelectionOption({ selected, disabled, style, children, accessibilityRole = 'button', ...props }: Props) {
  const reducedMotion = useReducedMotion();
  const previous = useRef(selected);
  const scale = useSharedValue(1);

  useLayoutEffect(() => {
    const newlySelected = selected && !previous.current;
    previous.current = selected;
    if (newlySelected && !disabled && reducedMotion === false) {
      scale.value = 0.94;
      scale.value = withTiming(1, { duration: 150, easing: Easing.out(Easing.cubic) });
    } else {
      scale.value = 1;
    }
  }, [disabled, reducedMotion, scale, selected]);

  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const shape = StyleSheet.flatten(style);
  const foreground = selected ? colors.white : colors.ink;
  return (
    <FeedbackPressable {...props} disabled={disabled} accessibilityRole={accessibilityRole}
      accessibilityState={{ selected, disabled: !!disabled }} style={disabled ? () => [styles.option, style, styles.disabled] : [styles.option, style]}>
      {selected && <Animated.View testID="selection-fill" pointerEvents="none"
        style={[styles.selection, { borderRadius: shape?.borderRadius }, motion]} />}
      {children(foreground)}
    </FeedbackPressable>
  );
}

const styles = StyleSheet.create({
  option: { backgroundColor: colors.surfaceMuted, justifyContent: 'center', alignItems: 'center', minHeight: 44 },
  selection: { ...StyleSheet.absoluteFill, backgroundColor: colors.dark },
  disabled: { opacity: 0.5 },
});
