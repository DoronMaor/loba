import { scaledWheelRow, timeOptions, wrapRow } from '../../src/features/planning/lib/wheel-geometry';

test.each([24, 60])('wheel shows the adjacent time across both boundaries for %i values', count => {
  const rows = timeOptions(count);
  expect(rows.map(row => row.label)).toEqual([
    String(count - 1), ...Array.from({length: count}, (_, i) => String(i).padStart(2, '0')), '00',
  ]);
  expect(wrapRow(rows[0].value, count)).toBe(count - 1);
  expect(wrapRow(rows.at(-1)!.value, count)).toBe(0);
});

test('wheel rows accommodate large system type', () => {
  expect(scaledWheelRow(2)).toBe(92);
});
