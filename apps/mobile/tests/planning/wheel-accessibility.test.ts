import { adjustmentDelta, wheelAccessibility, wheelCount, wheelDigits } from '../../src/features/planning/lib/wheel-accessibility';

test.each([['Hours', 24], ['Minutes', 60]] as const)('%s announces the same range and digits as the wheel', (label, count) => {
  expect(wheelCount(label)).toBe(count);
  for (const value of [0, 9, count - 1]) {
    const props = wheelAccessibility(label, value);
    expect(props.accessibilityValue).toEqual({ min: 0, max: count - 1, now: value, text: String(value).padStart(2, '0') });
    expect(wheelDigits(value)).toBe(props.accessibilityValue.text);
  }
});

test('only the advertised assistive actions can change the time', () => {
  const props = wheelAccessibility('Hours', 13);
  expect(props.accessibilityActions.map(({ name }) => adjustmentDelta(name))).toEqual([1, -1]);
  expect(adjustmentDelta('activate')).toBe(0);
});
