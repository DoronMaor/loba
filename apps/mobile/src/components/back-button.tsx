import { router, type Href } from 'expo-router';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buttons, colors, typography } from '@/theme';
import { FeedbackPressable } from './feedback-pressable';

export function BackButton({
  floating = true,
  fallbackHref = '/',
  onPress,
  accessibilityLabel = 'Back',
  dark = false,
  style,
}: {
  floating?: boolean;
  fallbackHref?: Href;
  onPress?: () => void;
  accessibilityLabel?: string;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { top } = useSafeAreaInsets();
  const handlePress = onPress ?? (() => (router.canGoBack() ? router.back() : router.replace(fallbackHref)));

  if (floating) {
    return (
      <FeedbackPressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        hitSlop={10}
        onPress={handlePress}
        style={[styles.floating, { top: top + 20 }, style]}
      >
        <Text style={styles.floatingText}>‹</Text>
      </FeedbackPressable>
    );
  }

  return (
    <FeedbackPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={10}
      onPress={handlePress}
      style={[styles.inline, style]}
    >
      <Text style={[styles.inlineText, dark && styles.darkText]}>‹</Text>
    </FeedbackPressable>
  );
}

const styles = StyleSheet.create({
  floating: {
    ...buttons.iconCircle,
    position: 'absolute',
    left: 24,
    zIndex: 10,
    boxShadow: '0px 4px 12px #151b181f',
  },
  floatingText: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: '500',
    lineHeight: 28,
    marginTop: -2,
  },
  inline: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineText: {
    ...typography.bigTitle,
    fontSize: 36,
    fontWeight: '400',
  },
  darkText: {
    color: colors.white,
  },
});
