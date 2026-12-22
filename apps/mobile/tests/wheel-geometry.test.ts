import { snapRow, wrapRow } from '../src/features/planning/wheel-geometry';

test.each([24, 60])('looping %i rows keeps the release target on a number', count => {
  expect(wrapRow(snapRow(count - 0.32, 0), count)).toBe(0);
  expect(wrapRow(snapRow(-0.62, 0), count)).toBe(count - 1);
  for (const velocity of [-4000, -1200, -20, 0, 20, 1200, 4000]) {
    const target = snapRow(31.28, velocity);
    expect(Number.isInteger(target)).toBe(true);
    expect(wrapRow(target + count * 300, count)).toBe(wrapRow(target, count));
  }
});

test('slow releases are precise and fast flicks glide in either direction', () => {
  expect(snapRow(4.2, -40)).toBe(4);
  expect(snapRow(4.2, 40)).toBe(4);
  expect(snapRow(4.2, -2500)).toBeGreaterThan(14);
  expect(snapRow(4.2, 2500)).toBeLessThan(-6);
});

test('scaled rows retain one detent per gesture at large system type', () => {
  const {scaledWheelRow} = require('../src/features/planning/wheel-geometry');
  const row = scaledWheelRow(2);
  expect(row).toBe(92);
  expect(Math.abs(snapRow(10, 1000, row) - 10)).toBeLessThan(Math.abs(snapRow(10, 1000) - 10));
});
