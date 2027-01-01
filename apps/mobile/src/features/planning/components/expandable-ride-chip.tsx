import { useMorph } from '@/animations/use-morph';
import { AppText } from '@/components/ui/app-text';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { useTheme, themedStyles } from '@/theme/index';
import { typeSize, typeWeight } from '@/theme/typography';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { rideChipHeight, rideChipTopInset, rideChipTouchSize } from '../lib/ride-chip-metrics';

export function ExpandableRideChip({ active, dashed = false, label, role = 'button', accessibilityLabel, onPress,
  testID, surfaceID, children }: {
  active: boolean; dashed?: boolean; label: string; role?: 'button' | 'switch'; accessibilityLabel: string;
  onPress: () => void; testID?: string; surfaceID: string; children: (color: string) => ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const morph = useMorph();
  // Animate the actual target's frame, not just the painted pill inside it.
  return <Animated.View layout={morph.layout} collapsable={false} testID={surfaceID + '-frame'}>
    <FeedbackPressable accessibilityRole={role} accessibilityLabel={accessibilityLabel}
      accessibilityState={role === 'switch' ? { checked: active } : { selected: active }}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      onPress={onPress} testID={testID} style={[styles.target, !active && styles.collapsedTarget]}>
      <Animated.View testID={surfaceID} layout={morph.layout} pointerEvents="none"
        style={[styles.surface, active ? styles.expanded : styles.circle, dashed && styles.dashed]}>
        {children(active ? colors.selectionInk : dashed ? colors.inkMuted : colors.ink)}
        {active && <AppText numberOfLines={1} style={styles.label}>{label}</AppText>}
      </Animated.View>
    </FeedbackPressable>
  </Animated.View>;
}
const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  target: { minHeight: rideChipTouchSize, minWidth: 32, justifyContent: 'flex-start', alignItems: 'center', paddingTop: rideChipTopInset },
  collapsedTarget: { width: 32, height: rideChipTouchSize },
  surface: { minHeight: rideChipHeight, height: rideChipHeight, borderRadius: rideChipHeight / 2, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, borderColor: colors.surfaceMuted },
  circle: { width: rideChipHeight, height: rideChipHeight },
  expanded: { gap: 3, paddingHorizontal: 6, backgroundColor: colors.selectionSurface, borderColor: colors.selectionSurface },
  dashed: { borderStyle: 'dashed', borderColor: colors.controlBorder },
  label: { fontSize: typeSize.hint, lineHeight: 16, fontWeight: typeWeight.semibold, color: colors.selectionInk },
}));
