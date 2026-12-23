import { useState } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/theme';

type FeedbackProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> |
    ((state: Readonly<{ pressed: boolean; hovered: boolean }>) => StyleProp<ViewStyle>);
};

export function FeedbackPressable({ style, disabled, onFocus, onBlur, onHoverIn, onHoverOut, ...props }: FeedbackProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      {...props}
      disabled={disabled}
      onFocus={event => { setFocused(true); onFocus?.(event); }}
      onBlur={event => { setFocused(false); onBlur?.(event); }}
      onHoverIn={event => { setHovered(true); onHoverIn?.(event); }}
      onHoverOut={event => { setHovered(false); onHoverOut?.(event); }}
      style={state => [
        typeof style === 'function' ? style({ pressed: state.pressed, hovered }) : style,
        state.pressed && !disabled && styles.pressed,
        focused && !disabled && styles.focused,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.82 },
  focused: { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2, outlineColor: colors.inkMuted },
});
