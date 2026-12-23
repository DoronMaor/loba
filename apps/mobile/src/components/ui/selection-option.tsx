import { useReducedMotion } from '@/animations/motion-preferences';
import { springConfig } from '@/animations/use-morph';
import { colors } from '@/theme';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { FeedbackPressable } from './feedback-pressable';

type Props = Omit<PressableProps, 'children' | 'style' | 'accessibilityState'> & {
  selected: boolean;
  style?: StyleProp<ViewStyle>;
  surfaceStyle?: StyleProp<ViewStyle>;
  surfaceTestID?: string;
  children: (foreground: string) => ReactNode;
};

export function SelectionOption({ selected, disabled, style, surfaceStyle, surfaceTestID, children, accessibilityRole = 'button', ...props }: Props) {
  const reducedMotion = useReducedMotion();
  const previous = useRef(selected);
  const scale = useSharedValue(1);

  useLayoutEffect(() => {
    const newlySelected = selected && !previous.current;
    previous.current = selected;
    if (newlySelected && !disabled && reducedMotion === false) {
      scale.value = 0.94;
      scale.value = withSpring(1, springConfig);
    } else {
      scale.value = 1;
    }
  }, [disabled, reducedMotion, scale, selected]);

  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const shape = StyleSheet.flatten(surfaceStyle ?? style);
  const foreground = selected ? colors.white : colors.ink;
  const target = [styles.target, !surfaceStyle && styles.option, style];
  const content = <>
    {selected && <Animated.View testID="selection-fill" pointerEvents="none" accessible={false}
      style={[styles.selection, { borderRadius: shape?.borderRadius }, motion]} />}
    {children(foreground)}
  </>;
  return (
    <FeedbackPressable {...props} disabled={disabled} accessibilityRole={accessibilityRole}
      accessibilityState={{ selected, disabled: !!disabled }} style={disabled ? () => [...target, styles.disabled] : target}>
      {surfaceStyle ? <View testID={surfaceTestID} pointerEvents="none" style={surfaceStyle}>{content}</View> : content}
    </FeedbackPressable>
  );
}

const styles = StyleSheet.create({
  target: { justifyContent: 'center', alignItems: 'center', minHeight: 44 },
  option: { backgroundColor: colors.surfaceMuted },
  selection: { ...StyleSheet.absoluteFill, backgroundColor: colors.dark },
  disabled: { opacity: 0.5 },
});
