import { useState } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { themedStyles } from '@/theme';

type FeedbackProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> |
    ((state: Readonly<{ pressed: boolean; hovered: boolean }>) => StyleProp<ViewStyle>);
};

export function FeedbackPressable({
  style,
  disabled,
  unstable_pressDelay = 0,
  onFocus,
  onBlur,
  onHoverIn,
  onHoverOut,
  ...props
}: FeedbackProps) {
  const styles = useStyles();
  const dynamicStyle = typeof style === 'function';
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      {...props}
      disabled={disabled}
      unstable_pressDelay={unstable_pressDelay}
      onFocus={event => { setFocused(true); onFocus?.(event); }}
      onBlur={event => { setFocused(false); onBlur?.(event); }}
      onHoverIn={dynamicStyle || onHoverIn ? event => { if (dynamicStyle) setHovered(true); onHoverIn?.(event); } : undefined}
      onHoverOut={dynamicStyle || onHoverOut ? event => { if (dynamicStyle) setHovered(false); onHoverOut?.(event); } : undefined}
      style={state => [
        dynamicStyle ? style({ pressed: state.pressed, hovered }) : style,
        state.pressed && !disabled && styles.pressed,
        focused && !disabled && styles.focused,
      ]}
    />
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  pressed: { opacity: 0.78 },
  focused: { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2, outlineColor: colors.inkMuted },
}));
