import { StyleSheet, View } from 'react-native';
import { Icon } from '@/components/icons/icon';
import { radii, useTheme } from '@/theme';
import { FeedbackPressable } from './feedback-pressable';

type Props = {
  variant?: 'normal' | 'small-subtle';
  accessibilityLabel: string;
  onPress: () => void;
};

export function CloseButton({ accessibilityLabel, onPress, variant = 'normal' }: Props) {
  const { colors } = useTheme();
  const subtle = variant === 'small-subtle';
  return (
    <FeedbackPressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      onPress={onPress} style={styles.target}>
      <View style={[styles.circle, subtle && styles.small, { backgroundColor: colors.surfaceMuted }]}>
        <Icon name="close" size={subtle ? 14 : 16} color={subtle ? colors.inkSubtle : colors.ink} />
      </View>
    </FeedbackPressable>
  );
}

const styles = StyleSheet.create({
  target: { width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  small: { width: 26, height: 26 },
  circle: { width: 36, height: 36, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
