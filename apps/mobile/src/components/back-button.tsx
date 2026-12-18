import { router, type Href } from 'expo-router';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
    position: 'absolute',
    left: 24,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e6e9e5',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 12px #151b181f',
  },
  floatingText: {
    color: '#202020',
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
    fontSize: 36,
    color: '#151515',
  },
  darkText: {
    color: '#fff',
  },
});
