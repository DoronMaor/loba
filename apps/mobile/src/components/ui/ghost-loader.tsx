import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useReducedMotion } from '@/animations/motion-preferences';
import { atlas, colors, radii } from '@/theme';

export function GhostBar({
  width = '100%',
  height = 14,
  borderRadius = 7,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(0.65);

  useEffect(() => {
    if (reducedMotion !== false) {
      opacity.value = 0.65;
      return;
    }
    opacity.value = 0.45;
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.9, { duration: 680, easing: Easing.inOut(Easing.cubic) }),
        withTiming(0.45, { duration: 680, easing: Easing.inOut(Easing.cubic) }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(opacity);
  }, [opacity, reducedMotion]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no"
      style={[styles.bar, { width, height, borderRadius }, pulse, style]}
    />
  );
}

export function GhostRow({
  leading = false,
  trailing = false,
  style,
}: {
  leading?: boolean;
  trailing?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.row, style]}>
      {leading && <GhostBar width={36} height={24} borderRadius={radii.sm} />}
      <View style={styles.rowBody}>
        <GhostBar width="62%" height={15} />
        <GhostBar width="38%" height={12} />
      </View>
      {trailing && <GhostBar width={48} height={16} borderRadius={radii.sm} />}
    </View>
  );
}

export function GhostList({
  count = 4,
  leading = false,
  trailing = false,
  accessibilityLabel,
}: {
  count?: number;
  leading?: boolean;
  trailing?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      style={styles.list}
    >
      {Array.from({ length: count }, (_, index) => (
        <GhostRow key={index} leading={leading} trailing={trailing} />
      ))}
    </View>
  );
}

export function GhostRouteList({
  count = 3,
  accessibilityLabel,
}: {
  count?: number;
  accessibilityLabel?: string;
}) {
  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      style={styles.routeList}
    >
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.routeCard}>
          <View style={styles.routeTop}>
            <View style={styles.routeBadges}>
              <GhostBar width={46} height={22} borderRadius={radii.sm} />
              <GhostBar width={40} height={22} borderRadius={radii.sm} />
            </View>
            <GhostBar width={56} height={22} />
          </View>
          <View style={styles.routeBottom}>
            <GhostBar width="58%" height={13} />
            <GhostBar width={42} height={14} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function GhostMapDetail({
  accessibilityLabel,
}: {
  accessibilityLabel?: string;
}) {
  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      style={styles.detail}
    >
      <GhostBar width="100%" height={164} borderRadius={16} />
      <View style={styles.detailHeading}>
        <GhostBar width="32%" height={12} />
        <GhostBar width="68%" height={24} />
        <GhostBar width="48%" height={14} />
      </View>
      <View style={styles.detailTabs}>
        <GhostBar width="31%" height={40} borderRadius={11} />
        <GhostBar width="31%" height={40} borderRadius={11} />
        <GhostBar width="31%" height={40} borderRadius={11} />
      </View>
      <GhostList count={4} leading trailing />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.atlasSoft },
  list: { gap: 12, paddingVertical: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: atlas.rule,
  },
  rowBody: { flex: 1, gap: 7 },
  routeList: { gap: 12, paddingVertical: 6 },
  routeCard: {
    gap: 10,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: atlas.rule,
  },
  routeTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  routeBadges: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  routeBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  detail: { gap: 16, paddingVertical: 4 },
  detailHeading: { gap: 8 },
  detailTabs: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
});
