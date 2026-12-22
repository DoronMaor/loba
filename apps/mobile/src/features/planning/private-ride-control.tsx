import { typeSize, typeWeight } from '@/theme/typography';
import { colors } from '@/theme';
import { rideChipHeight, rideChipTopInset, rideChipTouchSize } from './ride-chip-metrics';
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useReducedMotion } from '@/animations/motion-preferences';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { confirmSelection } from '@/components/selection-feedback';

const min = 5;
const max = 35;
const step = 5;
const trackInset = 12;

function clamp(minutes: number) {
  return Math.max(min, Math.min(max, minutes));
}

export function PrivateRideControl({ direction, enabled, onToggle, timing, children }: {
  children?: ReactNode;
  direction: 'to' | 'from';
  enabled: boolean;
  onToggle: (value: boolean) => void;
  timing?: { minutes: number; onChange: (minutes: number) => void };
}) {
  const reducedMotion = useReducedMotion();
  const hasTiming = Boolean(timing);
  const bodyHeight = useSharedValue(0);
  const progress = useSharedValue(Number(enabled));
  useLayoutEffect(() => {
    progress.value = reducedMotion !== false || !hasTiming
      ? Number(enabled)
      : withTiming(Number(enabled), { duration: 200, easing: Easing.out(Easing.cubic) });
  }, [enabled, progress, reducedMotion, hasTiming]);
  const reveal = useAnimatedStyle(() => ({
    height: bodyHeight.value ? progress.value * bodyHeight.value : enabled ? 'auto' : 0,
    opacity: progress.value,
  }));

  const label = `Private ride ${direction} transit`;
  return (
    <View style={styles.group}>
      <View style={styles.chipRow}>
        {children}
        <FeedbackPressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: enabled }} onPress={() => {
          confirmSelection();
          onToggle(!enabled);
        }} style={styles.target}>
          <View testID={'private-ride-' + direction + '-surface'} pointerEvents="none" style={[styles.row, enabled && styles.rowActive]}>
            <View style={[styles.icon, enabled && styles.iconActive]}>
              <Svg width={14} height={14} viewBox="0 0 24 24">
                <Path d="m4 11 2-5h12l2 5m-16 0h16v7H4zm2 7v2m12-2v2M7 14h1m8 0h1" fill="none" stroke={enabled ? colors.white : colors.inkMuted} strokeWidth={1.55} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>
            <Text style={[styles.label, enabled && styles.labelActive]}>Private ride</Text>
          </View>
        </FeedbackPressable>
      </View>
      {timing && (
        <Animated.View
          style={[styles.clip, reveal]}
          pointerEvents={enabled ? 'auto' : 'none'}
          accessibilityElementsHidden={!enabled}
          importantForAccessibility={enabled ? 'auto' : 'no-hide-descendants'}
          aria-hidden={!enabled}
        >
          <View style={styles.revealBody} onLayout={({ nativeEvent }) => { bodyHeight.value = nativeEvent.layout.height; }}>
            <TimeSlider {...timing} enabled={enabled} />
          </View>
        </Animated.View>
      )}
    </View>
  );
}

function TimeSlider({ enabled, minutes, onChange }: { enabled: boolean; minutes: number; onChange: (minutes: number) => void }) {
  const width = useRef(0);
  const start = useRef(0);
  const responder = useMemo(() => {
    function choose(x: number) {
      if (width.current <= trackInset * 2) return;
      const fraction = (x - trackInset) / (width.current - trackInset * 2);
      onChange(clamp(min + Math.round(fraction * (max - min) / step) * step));
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => {
        start.current = event.nativeEvent.locationX;
        choose(start.current);
      },
      onPanResponderMove: (_, gesture) => choose(start.current + gesture.dx),
    });
  }, [onChange]);

  const fill: `${number}%` = `${(minutes - min) / (max - min) * 100}%`;
  const keyboard = {
    onKeyDown(event: { key?: string; nativeEvent?: { key: string }; preventDefault: () => void }) {
      const key = event.nativeEvent?.key ?? event.key;
      const next = key === 'Home' ? min : key === 'End' ? max
        : key === 'ArrowLeft' || key === 'ArrowDown' ? minutes - step
        : key === 'ArrowRight' || key === 'ArrowUp' ? minutes + step : undefined;
      if (next === undefined) return;
      event.preventDefault();
      onChange(clamp(next));
    },
  };
  return (
    <View style={styles.sliderArea}>
      <View style={styles.sliderHeader}><Text style={styles.caption}>Time to reach transit</Text><Text style={styles.value}>{minutes} min</Text></View>
      <View
        {...responder.panHandlers}
        {...keyboard}
        accessible
        tabIndex={enabled ? 0 : -1}
        accessibilityRole="adjustable"
        accessibilityLabel="Time to reach transit"
        accessibilityValue={{ min, max, now: minutes, text: `${minutes} minutes` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const action = event.nativeEvent.actionName;
          if (action === 'increment' || action === 'decrement') onChange(clamp(minutes + (action === 'increment' ? step : -step)));
        }}
        onLayout={(event) => { width.current = event.nativeEvent.layout.width; }}
        style={styles.touchTrack}
      >
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.fill, { width: fill }]} />
          <View style={[styles.knob, { left: fill }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 0 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 2 },
  target: { minHeight: rideChipTouchSize, minWidth: rideChipTouchSize, justifyContent: 'flex-start', alignItems: 'center', paddingTop: rideChipTopInset },
  row: { minHeight: rideChipHeight, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8,
    borderRadius: rideChipHeight / 2, borderWidth: 1, borderColor: colors.surfaceMuted, backgroundColor: colors.bg },
  rowActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  icon: { alignItems: 'center', justifyContent: 'center' },
  iconActive: { opacity: 0.95 },
  label: { fontSize: typeSize.eyebrow, fontWeight: typeWeight.bold, color: colors.ink },
  labelActive: { color: colors.white },
  clip: { overflow: 'hidden' },
  revealBody: { flexShrink: 0, width: '100%', maxWidth: 330, paddingTop: 7 },
  sliderArea: { paddingHorizontal: 12, paddingTop: 9, paddingBottom: 10, borderRadius: 14, backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.ink },
  sliderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  caption: { color: colors.borderSoft, fontSize: typeSize.label, fontWeight: typeWeight.semibold },
  value: { color: colors.white, fontSize: typeSize.cardTitle, fontWeight: typeWeight.extrabold, fontVariant: ['tabular-nums'] },
  touchTrack: { height: 44, paddingHorizontal: trackInset, justifyContent: 'center' },
  track: { height: 4, backgroundColor: colors.inkMuted, borderRadius: 4 },
  fill: { height: 4, backgroundColor: colors.accentBright, borderRadius: 4 },
  knob: { position: 'absolute', top: -8, marginLeft: -10, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.white, borderWidth: 2, borderColor: colors.accentBright },
});
