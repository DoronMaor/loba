import { interfaceDirection, interfaceIsRTL } from '@/i18n/interface-locale';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { spacing, useTheme, themedStyles } from '@/theme';
import { hasHebrew } from '@/theme/typography';
import { Icon } from '../icons/icon';
import { AppText } from './app-text';
import { FeedbackPressable } from './feedback-pressable';

export { atlasCopy, atlasUsesHebrew } from '@/i18n/interface-locale';
/** Isolate identifiers, times and amounts inside mixed-script sentences. */
export const isolateTransitValue = (value: string) => value ? '\u2068' + value + '\u2069' : value;

export function AtlasHeading({ eyebrow, title, detail, compact = false, textAlign }: {
  eyebrow?: string; title: string; detail?: string; compact?: boolean; textAlign?: 'left' | 'right';
}) {
  const styles = useStyles();
  return <View style={styles.heading}>
    {!!eyebrow && <AppText variant="atlasKicker" style={!hasHebrew(eyebrow) && styles.latinKicker}>{eyebrow}</AppText>}
    <AppText accessibilityRole="header" variant={compact ? 'atlasSubhead' : 'atlasDecision'}
      style={[!hasHebrew(title) && styles.latinTitle, { textAlign }]}>{title}</AppText>
    {!!detail && <AppText variant="atlasBody" style={{ textAlign }}>{detail}</AppText>}
  </View>;
}

export function AtlasRule() {
  const styles = useStyles();
  return <View accessible={false} importantForAccessibility="no" style={styles.rule}/>;
}

export function AtlasSheet({ children, style, testID }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  const styles = useStyles();
  return <View testID={testID} style={[styles.sheet, style]}>{children}</View>;
}

// Android Fabric resolves left and right against the paragraph's Yoga direction.
export function atlasLeadingTextAlign(): 'left' | 'right' {
  return interfaceIsRTL() && Platform.OS !== 'android' ? 'right' : 'left';
}

export function AtlasNote({ children, tone = 'neutral' }: {
  children: ReactNode; tone?: 'neutral' | 'warning';
}) {
  const { atlas } = useTheme();
  const styles = useStyles();
  const warning = tone === 'warning';
  return <View style={warning && [styles.warning, { direction: interfaceDirection() }]}>
    {warning && <View style={styles.warningIcon}><Icon name="warning" size={18} color={atlas.warning} /></View>}
    {typeof children === 'string' || typeof children === 'number'
      ? <AppText variant="atlasBody" style={warning && [styles.warningText, { textAlign: atlasLeadingTextAlign() }]}>{children}</AppText> : children}
  </View>;
}

export function AtlasFact({ label, value, detail, textAlign }: { label: string; value: string; detail?: string; textAlign?: 'left' | 'right' }) {
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const stack = width < 350 || fontScale > 1.3;
  return <View style={styles.fact}>
    <View style={stack ? styles.column : styles.row}>
      <AppText variant="atlasBody" style={[styles.factLabel, { textAlign }]}>{label}</AppText>
      <AppText variant="atlasFact" style={[styles.factValue, { textAlign: stack ? textAlign : interfaceIsRTL() ? 'left' : 'right' }]}>{value}</AppText>
    </View>
    {!!detail && <AppText variant="atlasBody">{detail}</AppText>}
  </View>;
}

export function AtlasAction({ label, onPress, disabled = false, busy = false, secondary = false, testID, accessibilityLabel, accessibilityHint, leading }: {
  label: string; onPress: NonNullable<PressableProps['onPress']>; disabled?: boolean; busy?: boolean; secondary?: boolean;
  testID?: string; accessibilityLabel?: string; accessibilityHint?: string; leading?: ReactNode;
}) {
  const styles = useStyles();
  const unavailable = disabled || busy;
  return <FeedbackPressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
    accessibilityHint={accessibilityHint} accessibilityState={{ disabled: unavailable, busy }} disabled={unavailable} onPress={onPress}
    style={[styles.action, secondary && styles.secondary, unavailable && styles.disabled]}>
    {leading}
    <AppText variant="atlasFact" style={[styles.actionText, (secondary || unavailable) && styles.secondaryText]}>{label}</AppText>
    <AppText accessible={false} importantForAccessibility="no" variant="atlasFact"
      style={[styles.arrow, (secondary || unavailable) && styles.secondaryText]}>{interfaceIsRTL() ? '←' : '→'}</AppText>
  </FeedbackPressable>;
}

const useStyles = themedStyles(({ atlas }) => StyleSheet.create({
  heading: { gap: spacing.xs, minWidth: 0 },
  latinTitle: { letterSpacing: -0.8 },
  latinKicker: { textTransform: 'uppercase', letterSpacing: 0.8 },
  sheet: { backgroundColor: atlas.paper, paddingHorizontal: atlas.gutter, paddingVertical: spacing.lg, gap: spacing.md },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule },
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  warningIcon: { flexShrink: 0, marginTop: 2 },
  warningText: { flex: 1, color: atlas.warning },
  fact: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule, paddingVertical: spacing.sm, gap: spacing.xs },
  row: { flexDirection:'row', alignItems:'baseline', justifyContent:'space-between', gap: spacing.md },
  column: { gap: spacing.xs },
  factLabel: { flexShrink: 1, minWidth: 0 }, factValue: { flexShrink: 1, minWidth: 0 },
  action: { backgroundColor: atlas.action, borderRadius: atlas.radius, minHeight: 54, paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm, flexDirection:'row', alignItems:'center', gap: spacing.sm },
  actionText: { color: atlas.onAction, flex: 1, minWidth: 0 }, arrow: { color: atlas.onAction },
  secondary: { backgroundColor: atlas.paper, borderWidth: 1, borderColor: atlas.muted },
  secondaryText: { color: atlas.ink }, disabled: { backgroundColor: atlas.soft },
}));
