import { useCallback, useState } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { Icon } from '@/components/icons/icon';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { playHaptic } from '@/components/ui/selection-feedback';
import { message } from '@/i18n/interface-locale';
import { themedStyles } from '@/theme/index';

export function useMapOrientation() {
  const [rotated, onMapRotated] = useState(false);
  const [northResetKey, setNorthResetKey] = useState(0);
  const pointNorth = useCallback(() => setNorthResetKey(key => key + 1), []);
  return {rotated, onMapRotated, northResetKey, pointNorth};
}

export function MapOrientationButton({rotated, pointNorth, onRecenter, label, hint, color, style}: {
  rotated: boolean;
  pointNorth: () => void;
  onRecenter?: () => void;
  label?: string;
  hint?: string;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const morph = useMorph();
  if (!rotated && !onRecenter) return null;
  return <FeedbackPressable accessibilityRole="button" accessibilityLabel={rotated ? message('pointMapNorth') : label}
    accessibilityHint={rotated ? undefined : hint} onPress={rotated ? () => { playHaptic('light'); pointNorth(); } : onRecenter}
    style={[styles.control, style]}>
    <Animated.View key={rotated ? 'compass' : 'locate'} entering={morph.entering} exiting={morph.exiting}
      pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glyph]}>
      <Icon name={rotated ? 'compass' : 'locate'} size={22} color={color} />
    </Animated.View>
  </FeedbackPressable>;
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  control: {width: 46, height: 46, borderRadius: 23, borderWidth: 1, backgroundColor: colors.glassSurface,
    borderColor: colors.glassBorder, boxShadow: `0px 3px 12px ${colors.shadowLight}`},
  glyph: {alignItems: 'center', justifyContent: 'center'},
}));
