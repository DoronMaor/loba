import { typeSize } from '@/theme/typography';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { buttons, colors, radii, typography } from '@/theme';

type Action = { onPress: () => void; style?: StyleProp<ViewStyle> };

export function FavoriteMapButton({ kind, favorite, onPress, style }: Action & { kind: 'line' | 'stop'; favorite: boolean }) {
  return <FeedbackPressable accessibilityRole="button" accessibilityLabel={(favorite ? 'Remove favorite ' : 'Favorite ') + kind}
    accessibilityState={{ selected: favorite }} onPress={onPress} style={[styles.favoriteButton, style]}>
    <Text style={[styles.star, favorite && styles.selected]}>{favorite ? '★' : '☆'}</Text>
  </FeedbackPressable>;
}

export function ExpandMapButton({ expanded, onPress, style }: Action & { expanded: boolean }) {
  return <FeedbackPressable accessibilityRole="button" accessibilityLabel={expanded ? 'Collapse map' : 'Expand map'}
    accessibilityState={{ expanded }} onPress={onPress} style={[styles.expandButton, style]}>
    <Text style={styles.label}>{expanded ? 'Collapse' : 'Expand map'}</Text>
  </FeedbackPressable>;
}

const styles = StyleSheet.create({
  favoriteButton: { ...buttons.iconCircle, width: 48, height: 48, borderRadius: radii.pill },
  star: { fontSize: typeSize.headingLarge, color: colors.ink },
  selected: { color: colors.accent },
  expandButton: { ...buttons.secondary, backgroundColor: colors.surface, borderRadius: radii.pill },
  label: { ...typography.body, fontSize: typeSize.description },
});
