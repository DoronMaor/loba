import type { ReactNode } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { atlas, spacing } from '@/theme';
import { hasHebrew } from '@/theme/typography';
import { AppText } from './app-text';
import { FeedbackPressable } from './feedback-pressable';

// Language and layout direction are independent (e.g. Arabic also uses RTL).
// Expo's Hermes runtime exposes the device locale through Intl, as does web.
// The app's existing bilingual type selection continues in AppText.
export function atlasUsesHebrew(locale: string) { return /^(he|iw)(?:[-_]|$)/i.test(locale); }
let deviceHebrew: boolean | undefined;
function currentHebrew() {
  if (deviceHebrew === undefined) {
    try { deviceHebrew = atlasUsesHebrew(Intl.DateTimeFormat().resolvedOptions().locale); }
    catch { deviceHebrew = false; }
  }
  return deviceHebrew;
}
/** Choose interface copy, never translate operator IDs or API-provided names. */
export const atlasCopy = (en: string, he: string, hebrew = currentHebrew()) => hebrew ? he : en;
/** Isolate identifiers, times and amounts inside mixed-script sentences. */
export const isolateTransitValue = (value: string) => value ? '\u2068' + value + '\u2069' : value;

export function AtlasHeading({ eyebrow, title, detail, compact = false }: {
  eyebrow?: string; title: string; detail?: string; compact?: boolean;
}) {
  return <View style={styles.heading}>
    {!!eyebrow && <AppText variant="atlasKicker" style={!hasHebrew(eyebrow) && styles.latinKicker}>{eyebrow}</AppText>}
    <AppText accessibilityRole="header" variant={compact ? 'atlasSubhead' : 'atlasDecision'}
      style={!hasHebrew(title) && styles.latinTitle}>{title}</AppText>
    {!!detail && <AppText variant="atlasBody">{detail}</AppText>}
  </View>;
}

export function AtlasRule() {
  return <View accessible={false} importantForAccessibility="no" style={styles.rule}/>;
}

export function AtlasSheet({ children, style, testID }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  return <View testID={testID} style={[styles.sheet, style]}>{children}</View>;
}

/** A field note, not another card. Warning adds shape as well as color. */
export function AtlasNote({ children, tone = 'neutral' }: {
  children: ReactNode; tone?: 'neutral' | 'warning';
}) {
  const warning = tone === 'warning';
  return <View style={warning ? styles.warning : undefined}>
    {typeof children === 'string' || typeof children === 'number'
      ? <AppText variant="atlasBody" style={warning && styles.warningText}>{children}</AppText> : children}
  </View>;
}

export function AtlasFact({ label, value, detail }: { label: string; value: string; detail?: string }) {
  const { width, fontScale } = useWindowDimensions();
  const stack = width < 350 || fontScale > 1.3;
  return <View style={styles.fact}>
    <View style={stack ? styles.column : styles.row}>
      <AppText variant="atlasBody" style={styles.factLabel}>{label}</AppText>
      <AppText variant="atlasFact" style={[styles.factValue, !stack && styles.trailing]}>{value}</AppText>
    </View>
    {!!detail && <AppText variant="atlasBody">{detail}</AppText>}
  </View>;
}

export function AtlasAction({ label, onPress, disabled = false, secondary = false, testID, accessibilityHint, leading }: {
  label: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
  testID?: string; accessibilityHint?: string; leading?: ReactNode;
}) {
  return <FeedbackPressable testID={testID} accessibilityRole="button" accessibilityLabel={label}
    accessibilityHint={accessibilityHint} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[styles.action, secondary && styles.secondary, disabled && styles.disabled]}>
    {leading}
    <AppText variant="atlasFact" style={[styles.actionText, (secondary || disabled) && styles.secondaryText]}>{label}</AppText>
    <AppText accessible={false} importantForAccessibility="no" variant="atlasFact"
      style={[styles.arrow, (secondary || disabled) && styles.secondaryText]}>{I18nManager.isRTL ? '←' : '→'}</AppText>
  </FeedbackPressable>;
}

const styles = StyleSheet.create({
  heading: { gap: spacing.xs, minWidth: 0 },
  latinTitle: { letterSpacing: -0.8 },
  latinKicker: { textTransform: 'uppercase', letterSpacing: 0.8 },
  sheet: { backgroundColor: atlas.paper, paddingHorizontal: atlas.gutter, paddingVertical: spacing.lg, gap: spacing.md },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule },
  warning: { backgroundColor: atlas.warningSurface, borderStartWidth: 3, borderColor: atlas.warningRule,
    borderRadius: 4, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  warningText: { color: atlas.warning },
  fact: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule, paddingVertical: spacing.sm, gap: spacing.xs },
  row: { flexDirection:'row', alignItems:'baseline', justifyContent:'space-between', gap: spacing.md },
  column: { gap: spacing.xs },
  factLabel: { flexShrink: 1, minWidth: 0 }, factValue: { flexShrink: 1, minWidth: 0 },
  trailing: { textAlign: I18nManager.isRTL ? 'left' : 'right' },
  action: { backgroundColor: atlas.action, borderRadius: atlas.radius, minHeight: 54, paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm, flexDirection:'row', alignItems:'center', gap: spacing.sm },
  actionText: { color: atlas.onAction, flex: 1, minWidth: 0 }, arrow: { color: atlas.onAction },
  secondary: { backgroundColor: atlas.paper, borderWidth: 1, borderColor: atlas.muted },
  secondaryText: { color: atlas.ink }, disabled: { backgroundColor: atlas.soft },
});
