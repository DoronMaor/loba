import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, themedStyles } from '@/theme';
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
  mapBehind = false,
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
  mapBehind?: boolean;
}) {
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  const floating = variant === 'floating';
  const bodyPaddingTop = top + spacing.md;

  const inner = (
    <>
      {!floating && (showBack || title || header) ? (
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {showBack && <BackButton floating={false} dark={dark} fallbackHref={backFallback} onPress={onBackPress} />}
            {title ? <Text accessibilityRole="header" variant="atlasDecision" style={[styles.title, dark && styles.darkText]}>{title}</Text> : null}
          </View>
          {header}
        </View>
      ) : null}
      {subtitle ? <Text variant="description" style={dark && styles.darkText}>{subtitle}</Text> : null}
      {children}
    </>
  );

  return (
    <View pointerEvents={mapBehind ? 'box-none' : 'auto'} style={[styles.viewport, dark && styles.dark, mapBehind && styles.transparent]}>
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
        <View pointerEvents={mapBehind ? 'box-none' : 'auto'} style={[styles.flex, styles.content, { paddingTop: bodyPaddingTop, paddingBottom: bottom + spacing.md }, contentStyle]}>
          {inner}
        </View>
      )}
      {footer ? <View style={[styles.footer, { paddingBottom: Math.max(bottom, 12) }]}>{footer}</View> : null}
      {floating && showBack ? <BackButton fallbackHref={backFallback} onPress={onBackPress} /> : null}
    </View>
  );
}

const useStyles = themedStyles(({ atlas, colors }) => StyleSheet.create({
  viewport: { width: '100%', maxWidth: 490,
    flex: 1,
    alignSelf: 'center',
    backgroundColor: atlas.paper,
  },
  dark: {
    backgroundColor: colors.darkElevated,
  },
  transparent: { backgroundColor: 'transparent' },
  flex: {
    flex: 1,
    minHeight: 0,
  },
  content: {
    paddingHorizontal: atlas.gutter,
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
    includeFontPadding: false,
    flexShrink: 1,
  },
  darkText: {
    color: colors.white,
  },
  footer: {
    paddingHorizontal: atlas.gutter,
    paddingTop: 10,
    backgroundColor: atlas.paper,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: atlas.rule,
  },
}));
