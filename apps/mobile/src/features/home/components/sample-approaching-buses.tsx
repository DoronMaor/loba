import { typeSize, typeWeight } from '@/theme/typography';
import { themedStyles } from '@/theme/index';
import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Svg, { Polyline } from 'react-native-svg';

import { transitApi, type ApproachingBus } from '@/services/transit/transit';
import { useReducedMotion } from '@/animations/motion-preferences';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';

const RouteLines = memo(function RouteLines({ routes }: { routes: { id: string; color: string; points: string }[] }) {
  return (
    <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      {routes.map((route) => (
        <Polyline
          key={route.id}
          points={route.points}
          fill="none"
          stroke={route.color}
          strokeWidth={0.65}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
});

export function SampleApproachingBuses({ stationId, selectedBusId, onSelect }: {
  stationId: string;
  selectedBusId?: string;
  onSelect: (bus: ApproachingBus) => void;
}) {
  const styles = useStyles();
  const [seconds, setSeconds] = useState(0);
  const reducedMotion = useReducedMotion();
  const buses = transitApi.getStationApproachingBuses(stationId, seconds);
  const routes = useMemo(
    () => transitApi.getStationApproachingBuses(stationId, 0).map((bus) => ({
      id: bus.id,
      color: bus.color,
      points: bus.route.map(({ x, y }) => `${x},${y}`).join(' '),
    })),
    [stationId],
  );

  useEffect(() => {
    if (reducedMotion !== false || !buses.length) return;
    const timer = setInterval(() => setSeconds((elapsed) => elapsed + 1), 1000);
    return () => clearInterval(timer);
  }, [buses.length, reducedMotion]);

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <RouteLines routes={routes} />
      {buses.map((bus) => (
        <FeedbackPressable
          key={bus.id}
          accessibilityRole="button"
          accessibilityState={{ selected: selectedBusId === bus.id }}
          hitSlop={10}
          onPress={() => onSelect(bus)}
          accessibilityLabel={`Simulated bus ${bus.id} approaching the selected stop`}
          style={[styles.marker, { left: `${bus.position.x}%`, top: `${bus.position.y}%`, backgroundColor: bus.color }, selectedBusId === bus.id && styles.selected]}
        >
          <Text style={styles.line}>{bus.id}</Text>
        </FeedbackPressable>
      ))}
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  marker: {
    position: 'absolute', width: 32, height: 24, marginLeft: -16, marginTop: -12,
    alignItems: 'center', justifyContent: 'center', borderRadius: 7, borderWidth: 1.5, borderColor: colors.surface,
  },
  line: { color: colors.white, fontSize: typeSize.eyebrow, fontWeight: typeWeight.extrabold },
  selected: { borderColor: colors.dark, borderWidth: 2 },
}));
