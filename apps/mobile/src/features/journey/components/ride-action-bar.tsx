import type { ComponentProps } from 'react';
import { StyleSheet, Text as SystemText, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { Icon } from '@/components/icons/icon';
import { NavigationHighlight, RideDetailsChevron, useNavigationWidths } from '@/features/home/components/map-navigation';
import { themedStyles, useTheme } from '@/theme/index';

type IconName = ComponentProps<typeof Icon>['name'];

export function RideActionBar({
  bottom,
  onLayout,
  highlight,
  left,
  center,
  right,
}: {
  bottom: number;
  onLayout?: ViewProps['onLayout'];
  highlight?: 'profile' | 'search';
  left: {
    icon: IconName;
    label: string;
    onPress: () => void;
    color?: string;
    circleStyle?: StyleProp<ViewStyle>;
    accessibilityLabel?: string;
  };
  center: {
    icon: IconName;
    label: string;
    onPress: ComponentProps<typeof FeedbackPressable>['onPress'];
    testID?: string;
    accessibilityLabel?: string;
    expanded?: boolean;
    showChevron?: boolean;
    chevronExpanded?: boolean;
    progress?: number;
  };
  right: {
    icon: IconName;
    label: string;
    onPress: () => void;
    selected?: boolean;
    accessibilityLabel?: string;
  };
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { barWidth, sideWidth, primaryWidth } = useNavigationWidths();

  return (
    <View
      pointerEvents="box-none"
      onLayout={onLayout}
      style={[styles.bottomBar, { bottom, width: barWidth }]}
    >
      <NavigationHighlight active={highlight} sideWidth={sideWidth} primaryWidth={primaryWidth} />
      <FeedbackPressable
        accessibilityRole="button"
        accessibilityLabel={left.accessibilityLabel}
        onPress={left.onPress}
        style={[styles.action, { width: sideWidth }]}
      >
        <View style={[styles.secondary, left.circleStyle]}>
          <Icon name={left.icon} size={22} color={left.color ?? colors.ink} />
        </View>
        <SystemText maxFontSizeMultiplier={1.25} style={[styles.actionLabel, { color: colors.ink }]}>
          {left.label}
        </SystemText>
      </FeedbackPressable>

      <FeedbackPressable
        testID={center.testID}
        accessibilityRole="button"
        accessibilityState={center.expanded !== undefined ? { expanded: center.expanded } : undefined}
        accessibilityLabel={center.accessibilityLabel}
        accessibilityLiveRegion="polite"
        onPress={center.onPress}
        style={[styles.primary, { width: primaryWidth }]}
      >
        <Icon name={center.icon} size={21} strokeWidth={2.1} color={colors.ink} />
        <SystemText maxFontSizeMultiplier={1.25} style={styles.primaryLabel}>
          {center.label}
        </SystemText>
        {center.showChevron && <RideDetailsChevron visible={!highlight} expanded={center.chevronExpanded ?? true} />}
        {center.progress !== undefined && (
          <View pointerEvents="none" style={styles.rideProgress}>
            <View style={[styles.rideProgressFill, { width: `${Math.max(0, Math.min(1, center.progress)) * 100}%` }]} />
          </View>
        )}
      </FeedbackPressable>

      <FeedbackPressable
        accessibilityRole="button"
        accessibilityLabel={right.accessibilityLabel}
        accessibilityState={right.selected !== undefined ? { selected: right.selected } : undefined}
        onPress={right.onPress}
        style={[styles.action, { width: sideWidth }]}
      >
        <View style={styles.secondary}>
          <Icon name={right.icon} size={22} color={colors.ink} />
        </View>
        <SystemText maxFontSizeMultiplier={1.25} style={[styles.actionLabel, { color: colors.ink }]}>
          {right.label}
        </SystemText>
      </FeedbackPressable>
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  bottomBar: {
    direction: 'ltr',
    position: 'absolute',
    zIndex: 10,
    alignSelf: 'center',
    width: '100%',
    borderWidth: 1,
    borderRadius: 34,
    padding: 5,
    gap: 4,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.glassSurface,
    borderColor: colors.glassBorder,
    boxShadow: `0px 5px 18px ${colors.shadow}`,
  },
  action: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    minWidth: 44,
    gap: 2,
  },
  secondary: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    minWidth: 28,
    minHeight: 24,
  },
  primary: {
    minWidth: 44,
    minHeight: 54,
    paddingHorizontal: 8,
    borderRadius: 28,
    backgroundColor: 'transparent',
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rideProgress: {
    position: 'absolute',
    bottom: 6,
    start: 16,
    end: 16,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.glassBorder,
  },
  rideProgressFill: {
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.ink,
  },
  primaryLabel: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  actionLabel: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
}));
