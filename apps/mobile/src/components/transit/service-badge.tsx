import { typeWeight } from '@/theme/typography';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { transportColors, transportLabels, type TransportMode } from '@/services/transit/transport-mode';
import { Icon } from '@/components/icons/icon';
import { radii, spacing, useTheme, themedStyles } from '@/theme';

export function ServiceBadge({ mode, line, variant = 'compact', decorative = false }: {
  decorative?: boolean; mode: TransportMode; line: string; variant?: 'compact' | 'heading' | 'guidance';
}) {
  const { colors, typography } = useTheme();
  const styles = useStyles();
  const heading = variant === 'heading';
  const guidance = variant === 'guidance';
  const label = transportLabels[mode] + ' ' + line;
  return <View accessible={!decorative} accessibilityLabel={decorative ? undefined : label}
    accessibilityElementsHidden={decorative} importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'} style={[styles.badge, heading && styles.heading, guidance && styles.guidance,
    { backgroundColor: transportColors[mode] }, guidance && mode === 'train' && styles.trainOutline]}>
    <Icon name={mode} size={heading ? 20 : guidance ? 18 : 17} color={colors.white} />
    <Text style={[styles.line, heading && typography.cardTitle, guidance && typography.buttonLabel, styles.onColor]}>
      {guidance ? label : line}
    </Text>
  </View>;
}

const useStyles = themedStyles(({ colors, typography }) => StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radii.sm },
  heading: { paddingHorizontal: spacing.sm, paddingVertical: 8 },
  guidance: { paddingHorizontal: spacing.sm, paddingVertical: 5 },
  trainOutline: { borderColor: colors.white, borderWidth: 1 },
  line: { ...typography.body, fontWeight: typeWeight.bold },
  onColor: { color: colors.white, writingDirection: 'ltr' },
}));
