import { typeWeight } from '@/theme/typography';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { transportColors, transportLabels, type TransportMode } from '@/api/transport-mode';
import { Icon } from '@/components/icon';
import { colors, radii, spacing, typography } from '@/theme';

export function ServiceBadge({ mode, line, variant = 'compact' }: {
  mode: TransportMode; line: string; variant?: 'compact' | 'heading' | 'guidance';
}) {
  const heading = variant === 'heading';
  const guidance = variant === 'guidance';
  return <View style={[styles.badge, heading && styles.heading, guidance && styles.guidance,
    { backgroundColor: transportColors[mode] }, guidance && mode === 'train' && styles.trainOutline]}>
    <Icon name={mode} size={heading ? 20 : guidance ? 18 : 17} color={colors.white} />
    <Text style={[styles.line, heading && typography.cardTitle, guidance && typography.buttonLabel, styles.onColor]}>
      {guidance ? transportLabels[mode] + ' ' + line : line}
    </Text>
  </View>;
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radii.sm },
  heading: { paddingHorizontal: spacing.sm, paddingVertical: 8 },
  guidance: { paddingHorizontal: spacing.sm, paddingVertical: 5 },
  trainOutline: { borderColor: colors.white, borderWidth: 1 },
  line: { ...typography.body, fontWeight: typeWeight.bold },
  onColor: { color: colors.white, writingDirection: 'ltr' },
});
