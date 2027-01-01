import { backChevron, atlasCopy } from '@/i18n/interface-locale';
import { typeSize, typeWeight } from '@/theme/typography';
import { router, type Href } from 'expo-router';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { themedStyles } from '@/theme';
import { FeedbackPressable } from './feedback-pressable';

export function BackButton({
  floating = true,
  fallbackHref = '/',
  onPress,
  accessibilityLabel = atlasCopy('Back', 'חזרה'),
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
  const styles = useStyles();
  // LRM pins the punctuation direction: bidi must not mirror the arrow again.
  const backGlyph = backChevron();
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
        <Text accessible={false} allowFontScaling={false} style={styles.floatingText}>{backGlyph}</Text>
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
      <Text accessible={false} allowFontScaling={false} style={[styles.inlineText, dark && styles.darkText]}>{backGlyph}</Text>
    </FeedbackPressable>
  );
}

const useStyles = themedStyles(({ buttons, colors, typography }) => StyleSheet.create({
  floating: {
    ...buttons.iconCircle,
    position: 'absolute',
    start: 24,
    zIndex: 10,
    boxShadow: `0px 4px 12px ${colors.shadowLight}`,
  },
  floatingText: {
    writingDirection: 'ltr',
    color: colors.ink,
    fontSize: typeSize.display,
    fontWeight: typeWeight.medium,
    lineHeight: 28,
    marginTop: -2,
  },
  inline: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingEnd: 4,
  },
  inlineText: {
    writingDirection: 'ltr',
    ...typography.bigTitle,
    fontSize: typeSize.hero,
    lineHeight: 36,
    fontWeight: typeWeight.regular,
    includeFontPadding: false,
    marginTop: -2,
  },
  darkText: {
    color: colors.white,
  },
}));
