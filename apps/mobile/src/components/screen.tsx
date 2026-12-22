import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '@/theme';
import { BackButton } from './back-button';

export type ScreenVariant = 'page' | 'floating';

export function Screen({
  children,
  variant = 'page',
  title,
  subtitle,
  dark = false,
  scroll = true,
  showBack = true,
  backFallback = '/',
  onBackPress,
  header,
  footer,
  contentStyle,
}: {
  children: ReactNode;
  variant?: ScreenVariant;
  title?: ReactNode;
  subtitle?: string;
  dark?: boolean;
  scroll?: boolean;
  showBack?: boolean;
  backFallback?: Href;
  onBackPress?: () => void;
  header?: ReactNode;
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const { width } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const floating = variant === 'floating';
  const bodyPaddingTop = top + spacing.md;

  const inner = (
    <>
      {!floating && (showBack || title || header) ? (
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {showBack && <BackButton floating={false} dark={dark} fallbackHref={backFallback} onPress={onBackPress} />}
            {title ? <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, dark && styles.darkText]}>{title}</Text> : null}
          </View>
          {header}
        </View>
      ) : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {children}
    </>
  );

  return (
    <View style={[styles.viewport, { width: Math.min(width, 490) }, dark && styles.dark]}>
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.content,
            { paddingTop: bodyPaddingTop, paddingBottom: footer ? spacing.md : bottom + spacing.lg },
            contentStyle,
          ]}
        >
          {inner}
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.content, { paddingTop: bodyPaddingTop, paddingBottom: bottom + spacing.md }, contentStyle]}>
          {inner}
        </View>
      )}
      {footer ? <View style={[styles.footer, { paddingBottom: Math.max(bottom, 12) }]}>{footer}</View> : null}
      {floating && showBack ? <BackButton fallbackHref={backFallback} onPress={onBackPress} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    alignSelf: 'center',
    backgroundColor: colors.bg,
  },
  dark: {
    backgroundColor: colors.darkElevated,
  },
  flex: {
    flex: 1,
    minHeight: 0,
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    width: '100%',
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minWidth: 0,
  },
  title: {
    ...typography.bigTitle,
    lineHeight: 36,
    includeFontPadding: false,
    flexShrink: 1,
  },
  subtitle: typography.description,
  darkText: {
    color: colors.white,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: colors.bgNeutral,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
  },
});
