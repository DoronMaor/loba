import { useCallback, useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/animations/motion-preferences';
import { playHaptic } from '@/components/ui/selection-feedback';

type Focus = 'stops' | 'balanced' | 'map';

export function useTransitSheet() {
  const { height, fontScale } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const duration = useReducedMotion() === false ? 170 : 0;
  const [focus, setFocus] = useState<Focus>('balanced');
  const stops = top + 104;
  const map = Math.max(stops, height - bottom - 168 - Math.max(0, fontScale - 1) * 60);
  const balanced = Math.min((stops + map) / 2, Math.max(stops, height * 0.4));
  const target = { stops, balanced, map }[focus];
  const position = useSharedValue(target);
  useEffect(() => {
    position.value = withTiming(target, { duration });
  }, [duration, position, target]);

  const commit = useCallback((next: Focus) => {
    playHaptic('selection');
    setFocus(next);
  }, []);
  // Only transforms follow the finger. Neither native map nor list is laid out per frame.
  const translation = useAnimatedStyle(() => ({ transform: [{ translateY: position.value }] }));
  return { focus, setFocus, translation, target, bottom, height, position, stops, balanced, map, duration, commit };
}

// The sheet position is shared across details. Gesture instances belong to one detector.
export function useTransitSheetGesture(sheet: ReturnType<typeof useTransitSheet>, enabled: boolean) {
  const { position, target, stops, balanced, map, focus, duration, commit } = sheet;
  const origin = useSharedValue(target);
  return usePanGesture({
    enabled,
    activeOffsetY: [-5, 5],
    onActivate: () => {
      'worklet';
      origin.value = position.value;
    },
    onUpdate: event => {
      'worklet';
      position.value = Math.min(map, Math.max(stops, origin.value + event.translationY));
    },
    onDeactivate: event => {
      'worklet';
      const projected = position.value + event.velocityY * 0.14;
      const next = event.canceled ? focus : projected < (stops + balanced) / 2 ? 'stops'
        : projected > (map + balanced) / 2 ? 'map' : 'balanced';
      position.value = withTiming({ stops, balanced, map }[next], { duration });
      if (next !== focus) scheduleOnRN(commit, next);
    },
  });
}
