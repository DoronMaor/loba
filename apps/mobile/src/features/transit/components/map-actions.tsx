import { useReducedMotion } from '@/animations/motion-preferences';
import { springConfig } from '@/animations/use-morph';
import { Icon } from '@/components/icons/icon';
import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { playHaptic } from '@/components/ui/selection-feedback';
import { typeSize } from '@/theme/typography';
import { useLayoutEffect, useRef } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { AppText as Text } from '@/components/ui/app-text';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { radii, useTheme, themedStyles } from '@/theme/index';

type Action = { onPress: () => void; style?: StyleProp<ViewStyle> };

export function FavoriteMapButton({ kind, favorite, onPress, style }: Action & { kind: 'line' | 'stop'; favorite: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const previous = useRef(favorite);
  const scale = useSharedValue(1);

  useLayoutEffect(() => {
    if (previous.current === favorite) return;
    previous.current = favorite;
    if (reducedMotion === false) {
      scale.value = withSpring(1.18, springConfig, (finished) => {
        if (finished) {
          scale.value = withSpring(1, springConfig);
        }
      });
    } else {
      scale.value = 1;
    }
  }, [favorite, reducedMotion, scale]);

  const bounceStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return <FeedbackPressable accessibilityRole="button" accessibilityLabel={t((favorite ? 'Remove favorite ' : 'Favorite ') + kind, (favorite ? 'הסרה מהמועדפים: ' : 'הוספה למועדפים: ') + (kind === 'line' ? 'קו' : 'תחנה'))}
    accessibilityState={{ selected: favorite }} onPress={() => { playHaptic('selection'); onPress(); }} style={[styles.favoriteButton, style]}>
    <Animated.View style={bounceStyle}>
      <Icon name={favorite ? 'starFilled' : 'star'} size={20} color={favorite ? colors.accent : colors.ink} />
    </Animated.View>
  </FeedbackPressable>;
}

export function ExpandMapButton({ expanded, onPress, style }: Action & { expanded: boolean }) {
  const styles = useStyles();
  return <FeedbackPressable accessibilityRole="button" accessibilityLabel={expanded ? t('Collapse map','הקטנת המפה') : t('Expand map','הגדלת המפה')}
    accessibilityState={{ expanded }} onPress={onPress} style={[styles.expandButton, style]}>
    <Text style={styles.label}>{expanded ? t('Collapse','הקטנה') : t('Expand map','הגדלת המפה')}</Text>
  </FeedbackPressable>;
}

const useStyles = themedStyles(({ buttons, colors, typography }) => StyleSheet.create({
  favoriteButton: { ...buttons.iconCircle, width: 48, height: 48, borderRadius: radii.pill, backgroundColor: colors.glassSurface, borderWidth: 1, borderColor: colors.glassBorder },
  expandButton: { ...buttons.secondary, backgroundColor: colors.glassSurface, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: radii.pill },
  label: { ...typography.body, fontSize: typeSize.description },
}));
