import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useReducedMotion } from '@/animations/motion-preferences';
import { FeedbackPressable } from '@/components/feedback-pressable';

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
  const hasTiming = timing !== undefined;
  const reveal = useRef(new Animated.Value(enabled ? 1 : 0)).current;
  const [bodyHeight, setBodyHeight] = useState(104);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!hasTiming) return;
    const toValue = enabled ? 1 : 0;
    if (reducedMotion !== false) {
      reveal.setValue(toValue);
      return;
    }
    const animation = Animated.timing(reveal, {
      toValue,
      duration: enabled ? 220 : 165,
      easing: enabled ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      useNativeDriver: false,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [enabled, hasTiming, reducedMotion, reveal]);

  const label = `Private ride ${direction} transit`;
  return (
    <View style={styles.group}>
      <View style={styles.chipRow}>
        {children}
        <FeedbackPressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: enabled }} onPress={() => onToggle(!enabled)} style={[styles.row, enabled && styles.rowActive]}>
        <View style={[styles.icon, enabled && styles.iconActive]}>
          <Svg width={15} height={15} viewBox="0 0 24 24">
            <Path d="m4 11 2-5h12l2 5m-16 0h16v7H4zm2 7v2m12-2v2M7 14h1m8 0h1" fill="none" stroke={enabled ? '#d0ebd8' : '#537060'} strokeWidth={1.55} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
        <Text style={[styles.label, enabled && styles.labelActive]}>Private ride</Text>
        </FeedbackPressable>
      </View>
      {timing && (
        <Animated.View
          pointerEvents={enabled ? 'auto' : 'none'}
          accessibilityElementsHidden={!enabled}
          importantForAccessibility={enabled ? 'auto' : 'no-hide-descendants'}
          style={[styles.reveal, { height: reveal.interpolate({ inputRange: [0, 1], outputRange: [0, bodyHeight] }), opacity: reveal }]}
        >
          <View style={styles.revealBody} onLayout={(event) => setBodyHeight(event.nativeEvent.layout.height)}>
            <TimeSlider {...timing} visible={enabled} />
          </View>
        </Animated.View>
      )}
    </View>
  );
}

function TimeSlider({ minutes, onChange, visible }: { minutes: number; onChange: (minutes: number) => void; visible: boolean }) {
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
        tabIndex={visible ? 0 : -1}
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  row: { alignSelf: 'flex-start', minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderRadius: 18, borderWidth: 1, borderColor: '#e4e9e3', backgroundColor: '#f1f3ef' },
  rowActive: { backgroundColor: '#23312a', borderColor: '#2e4035' },
  icon: { alignItems: 'center', justifyContent: 'center' },
  iconActive: { opacity: 0.95 },
  label: { fontSize: 12, fontWeight: '700', color: '#334239' },
  labelActive: { color: '#eef6ee' },
  reveal: { overflow: 'hidden', width: '100%', maxWidth: 330 },
  revealBody: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 7 },
  sliderArea: { paddingHorizontal: 12, paddingTop: 9, paddingBottom: 10, borderRadius: 14, backgroundColor: '#23312a', borderWidth: 1, borderColor: '#34473b' },
  sliderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  caption: { color: '#c2d0c5', fontSize: 13, fontWeight: '600' },
  value: { color: '#d2f4d9', fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  touchTrack: { height: 44, paddingHorizontal: trackInset, justifyContent: 'center' },
  track: { height: 4, backgroundColor: '#47574b', borderRadius: 4 },
  fill: { height: 4, backgroundColor: '#97cba5', borderRadius: 4 },
  knob: { position: 'absolute', top: -8, marginLeft: -10, width: 20, height: 20, borderRadius: 10, backgroundColor: '#e5f6e8', borderWidth: 2, borderColor: '#a3d1af' },
});
