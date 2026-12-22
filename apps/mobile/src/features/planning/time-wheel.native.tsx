import { atlasCopy as t } from '@/components/fold-atlas';
import { useInputTypeface } from '@/components/app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { memo, useMemo, useRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue,
  withTiming, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors } from '@/theme';
import { snapRow, wheelRowHeight, wrapRow, type WheelProps } from './wheel-geometry';

const NumberText = Animated.createAnimatedComponent(TextInput);
const slots = [-2, -1, 0, 1, 2];

// Recycle five numbers around the center. Motion and label changes stay on the UI thread.
function WheelSlot({ slot, initial, count, position, rowHeight }: {
  rowHeight:number; slot: number; initial: number; count: number; position: SharedValue<number>;
}) {
  const inputFace = useInputTypeface("", styles.number);
  const props = useAnimatedProps(() => {
    const n = wrapRow(Math.round(position.value) + slot, count);
    const text = n < 10 ? '0' + n : String(n);
    return { text, defaultValue: text };
  });
  const style = useAnimatedStyle(() => {
    const distance = Math.round(position.value) + slot - position.value;
    const focus = Math.max(0, 1 - Math.abs(distance));
    return {
      opacity: 0.64 + 0.36 * focus,
      transform: [{ translateY: distance * rowHeight }, { scale: 0.76 + 0.24 * focus }],
    };
  });
  return (
    <NumberText accessible={false} editable={false} caretHidden
      defaultValue={String(wrapRow(initial + slot, count)).padStart(2, '0')}
      animatedProps={props} style={[styles.number, {top:rowHeight,height:rowHeight}, inputFace, style]} />
  );
}

export const TimeWheel = memo(function TimeWheel({ label, value, onChange, rowHeight = wheelRowHeight }: WheelProps) {
  const count = label === 'Hours' ? 24 : 60;
  const initial = useRef(value).current;
  const position = useSharedValue(value);
  const origin = useSharedValue(value);

  const gesture = useMemo(() => {
    function settle(row: number) {
      'worklet';
      const target = Math.round(row);
      const distance = Math.abs(target - position.value);
      const duration = Math.min(700, 100 + 155 * Math.sqrt(distance));
      position.value = withTiming(target, { duration, easing: Easing.out(Easing.cubic) });
      scheduleOnRN(onChange, wrapRow(target, count));
    }

    const pan = Gesture.Pan().minDistance(2).maxPointers(1)
      .onStart(() => {
        cancelAnimation(position);
        origin.value = position.value;
      })
      .onUpdate(event => {
        position.value = origin.value - event.translationY / rowHeight;
      })
      .onEnd((event, success) => {
        settle(snapRow(position.value, success ? event.velocityY : 0, rowHeight));
      });
    const tap = Gesture.Tap().onEnd((event, success) => {
      if (success) settle(Math.round(position.value) + Math.floor(event.y / rowHeight) - 1);
    });
    return Gesture.Exclusive(pan, tap);
  }, [position, origin, count, onChange, rowHeight]);

  return (
    <GestureDetector gesture={gesture}>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={label==='Hours' ? t('Hours','שעות') : t('Minutes','דקות')}
        accessibilityValue={{ min: 0, max: count - 1, now: value, text: String(value).padStart(2, '0') }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const next = wrapRow(value + (nativeEvent.actionName === 'increment' ? 1 : -1), count);
          position.value = next;
          onChange(next);
        }}
        style={[styles.wheel, {height:rowHeight * 3}]}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
          {slots.map(slot => <WheelSlot rowHeight={rowHeight} key={slot} slot={slot} initial={initial} count={count} position={position} />)}
        </View>
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  wheel: { width: 86, height: wheelRowHeight * 3, overflow: 'hidden' },
  number: {
    position: 'absolute', top: wheelRowHeight, height: wheelRowHeight, width: '100%', padding: 0,
    textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false,
    color: colors.ink, fontSize: typeSize.displayMedium, fontWeight: typeWeight.bold, fontVariant: ['tabular-nums'],
  },
});
