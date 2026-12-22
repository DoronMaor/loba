import { atlasCopy } from '@/theme/interface-locale';
import type { WheelProps } from './wheel-geometry';

export function wheelCount(label: WheelProps['label']) {
  return label === 'Hours' ? 24 : 60;
}

export function wheelDigits(value: number) {
  'worklet';
  return value < 10 ? '0' + value : String(value);
}

const actions = [{ name: 'increment' }, { name: 'decrement' }];

export function wheelAccessibility(label: WheelProps['label'], value: number) {
  return {
    accessible: true,
    accessibilityRole: 'adjustable' as const,
    accessibilityLabel: label === 'Hours' ? atlasCopy('Hours', 'שעות') : atlasCopy('Minutes', 'דקות'),
    accessibilityValue: { min: 0, max: wheelCount(label) - 1, now: value, text: wheelDigits(value) },
    accessibilityActions: actions,
  };
}

// Unrecognized assistive actions must not silently decrement the selected time.
export function adjustmentDelta(action: string) {
  return action === 'increment' ? 1 : action === 'decrement' ? -1 : 0;
}
