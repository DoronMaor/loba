import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';
import { BackButton } from './back-button';

export type ScreenVariant = 'page' | 'floating';

export function Screen({
  children,
  variant = 'page',
  dark = false,
  scroll = true,
  showBack = true,
  backFallback = '/',
  header,
  footer,
  contentStyle,
}: {
  children: ReactNode;
  variant?: ScreenVariant;
  dark?: boolean;
  scroll?: boolean;
  showBack?: boolean;
  backFallback?: Href;
  header?: ReactNode;
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const { width } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const floating = variant === 'floating';
  const bodyPaddingTop = top + (floating ? spacing.md : spacing.sm);

  const inner = (
    <>
      {!floating && (showBack || header) ? (
        <View style={styles.header}>
          {showBack && <BackButton floating={false} dark={dark} fallbackHref={backFallback} />}
          {header}
        </View>
      ) : null}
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
      {floating && showBack ? <BackButton fallbackHref={backFallback} /> : null}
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
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: colors.bgNeutral,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSoft,
  },
});
