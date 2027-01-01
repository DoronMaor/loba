import { AnimatedAppText } from '@/components/ui/animated-app-text';
import { typeSize } from '@/theme/typography';
import { radii, spacing, useTheme, themedStyles } from '@/theme/index';
import { useRef, useState } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { springConfig, useMorph } from '@/animations/use-morph';
import { useReducedMotion } from '@/animations/motion-preferences';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Svg, { Line } from 'react-native-svg';
import { scheduleLabel } from '../lib/planning-labels';
import { type TripTime } from '@/lib/time/trip-time';
import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { BackButton } from '@/components/ui/back-button';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { Icon } from '@/components/icons/icon';
import { confirmSelection } from '@/components/ui/selection-feedback';

export function RouteHeader({ origin, destination, schedule, edit, swap, expanded, openTime }: {
  origin: string;
  destination: string;
  schedule?: TripTime;
  edit: (field: 'origin' | 'destination') => void;
  swap: () => void;
  expanded: boolean;
  openTime: () => void;
}) {
  const { typography, colors } = useTheme();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const morph = useMorph();
  const [swapped, setSwapped] = useState(false);
  const turns = useRef(0);
  const rotation = useSharedValue(0);
  const swapIcon = useAnimatedStyle(() => ({
    transform: [{ rotate: rotation.value + 'deg' }],
  }));

  function swapEndpoints() {
    confirmSelection();
    setSwapped(true);
    if (reducedMotion === false) {
      turns.current += 1;
      rotation.value = withSpring(turns.current * 180, springConfig);
    } else {
      turns.current = 0;
      rotation.value = 0;
    }
    swap();
    AccessibilityInfo.announceForAccessibility(t(`Swapped. From ${destination}. To ${origin}.`,`המוצא והיעד הוחלפו. מוצא: ${destination}. יעד: ${origin}.`));
  }

  return (
    <View style={styles.header}>
      <View style={styles.row}>
        <BackButton floating={false} fallbackHref="/plan" style={styles.back} />
        <View style={styles.fields}>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('From: ', 'מוצא: ') + origin}
            style={styles.field} onPress={() => edit('origin')}>
            <View style={styles.dot} />
            <View style={styles.place}>
              <AnimatedAppText key={origin} entering={swapped ? morph.entering : undefined}
                exiting={swapped ? morph.exiting : undefined} style={typography.body}>{origin}</AnimatedAppText>
            </View>
          </FeedbackPressable>
          <View pointerEvents="none" style={styles.endpointSeparator}>
            <Svg width={2} height={18} style={styles.connector} accessible={false}>
              <Line x1={1} y1={1} x2={1} y2={17} stroke={colors.inkMuted}
                strokeWidth={2} strokeDasharray="0 5" strokeLinecap="round" />
            </Svg>
          </View>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('To: ', 'יעד: ') + destination}
            style={styles.field} onPress={() => edit('destination')}>
            <Icon name="pin" size={21} color={colors.accent} />
            <View style={styles.place}>
              <AnimatedAppText key={destination} entering={swapped ? morph.entering : undefined}
                exiting={swapped ? morph.exiting : undefined} style={typography.body}>{destination}</AnimatedAppText>
            </View>
          </FeedbackPressable>
          <View pointerEvents="none" style={styles.divider} />
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Swap starting point and destination','החלפה בין מוצא ליעד')}
            onPress={swapEndpoints} style={styles.swap}>
            <Animated.View style={reducedMotion === false ? swapIcon : undefined}>
              <Icon name="swap" size={22} color={colors.ink} />
            </Animated.View>
          </FeedbackPressable>
        </View>
      </View>
      <View style={styles.controls}>
        <FeedbackPressable accessibilityRole="button" accessibilityState={{ expanded }}
          onPress={openTime} style={styles.time}>
          <Icon name="calendar" size={17} color={colors.inkMuted} />
          <Text style={styles.timeText}>{scheduleLabel(schedule)}</Text>
          <Icon name="chevronDown" size={14} color={colors.inkMuted} />
        </FeedbackPressable>
      </View>
    </View>
  );
}

const useStyles = themedStyles(({ atlas, colors, buttons, typography }) => StyleSheet.create({
  header: { gap: spacing.xs },
  controls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  back: { marginTop: 2 },
  fields: { flex: 1, justifyContent: 'center', backgroundColor: atlas.paper, borderTopWidth:1, borderBottomWidth:1, borderColor:atlas.rule },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingVertical: spacing.xs, paddingStart: spacing.md, paddingEnd: 58, gap: spacing.sm },
  dot: { width: 13, height: 13, borderRadius: radii.pill, marginHorizontal: 4, borderWidth: 3, borderColor: colors.inkMuted },
  endpointSeparator: { height: 0 },
  connector: { position: 'absolute', start: spacing.md + 9.5, top: -9 },
  divider: { position: 'absolute', start: 45, end: 58, height: 1, backgroundColor: colors.border },
  place: { flex: 1 },
  swap: { ...buttons.secondary, position: 'absolute', end: spacing.xs, width: 44, borderRadius: radii.pill },
  time: { ...buttons.secondary, flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.pill, flexShrink: 1 },
  timeText: { ...typography.body, fontSize: typeSize.description, flexShrink: 1 },
}));
