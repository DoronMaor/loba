import { typeSize, typeWeight } from '@/theme/typography';
import { colors } from '@/theme';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '@/animations/motion-preferences';
import { transitApi, type ApproachingBus } from '@/api/transit';
import { StationSign } from '@/components/station-sign';
import { FeedbackPressable } from '@/components/feedback-pressable';

type StopPreviewData = NonNullable<ReturnType<typeof transitApi.getStationPreview>>;

export function StopPreview({ stop, bus, onOpen }: {
  stop: StopPreviewData;
  bus?: ApproachingBus;
  onOpen: () => void;
}) {
  const motion = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion === null) return;
    motion.value = reducedMotion ? 1 : withTiming(1, { duration: 140, easing: Easing.out(Easing.cubic) });
  }, [motion, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: motion.value,
    transform: [{ translateY: interpolate(motion.value, [0, 1], [-6, 0]) }],
  }));

  return (
    <Animated.View style={[styles.card, animatedStyle]}>
      <View style={styles.header}>
        <StationSign mode={bus ? 'bus' : stop.mode} size={32} />
        <View style={styles.nameBlock}>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.name}>{bus ? `Bus ${bus.id} · ${bus.destination}` : stop.name}</Text>
          <Text style={styles.meta}>{bus ? stop.name : `Stop #${stop.number}`} · Simulated tracking</Text>
        </View>
        <FeedbackPressable accessibilityRole="button" onPress={onOpen} style={styles.open}>
          <Text style={styles.openText}>{bus ? 'Back to stop' : 'View stop'}</Text>
        </FeedbackPressable>
      </View>
      {bus ? [
        ['Scheduled departure', bus.scheduledDeparture],
        ['Expected departure', bus.expectedDeparture],
        ['Delay status', bus.status],
      ].map(([label, value]) => (
        <View key={label} style={styles.departure}>
          <Text style={styles.destination}>{label}</Text>
          <Text style={styles.minutes}>{value}</Text>
        </View>
      )) : stop.departures.length ? stop.departures.map((departure) => (
        <View key={departure.line} style={styles.departure}>
          <Text style={[styles.line, { color: departure.color }]}>{departure.line}</Text>
          <Text numberOfLines={1} style={styles.destination}>{departure.destination}</Text>
          <Text style={styles.minutes}>{departure.minutes} min</Text>
        </View>
      )) : <Text style={styles.meta}>No upcoming departures</Text>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'center', width: '92%', maxWidth: 430,
    padding: 12, gap: 5, borderRadius: 19, borderWidth: 1, borderColor: colors.surfaceMuted,
    backgroundColor: colors.surface, boxShadow: `0px 8px 24px ${colors.shadow}`,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameBlock: { flex: 1, gap: 2 },
  name: { color: colors.ink, fontSize: typeSize.cardTitle, fontWeight: typeWeight.extrabold },
  meta: { color: colors.inkSubtle, fontSize: typeSize.hint },
  departure: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 28 },
  line: { minWidth: 31, textAlign: 'center', paddingHorizontal: 5, paddingVertical: 4, overflow: 'hidden', borderRadius: 6, backgroundColor: colors.surfaceMuted, fontWeight: typeWeight.extrabold, fontSize: typeSize.hint },
  destination: { flex: 1, color: colors.inkMuted, fontSize: typeSize.label },
  minutes: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.label },
  open: { justifyContent: 'center', alignItems: 'center', minHeight: 48, paddingHorizontal: 6 },
  openText: { color: colors.accent, fontWeight: typeWeight.extrabold, fontSize: typeSize.label },
});
