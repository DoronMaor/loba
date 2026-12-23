import { validPoint } from '@/lib/geo/geo-point';

it('accepts boundary coordinates in longitude, latitude order', () => {
  for (const point of [[-180, -90], [180, 90], [110, 0]]) expect(validPoint(point)).toBe(true);
});

it('rejects invalid station and pin coordinates without coercion', () => {
  for (const point of [null, [], [0], [0, 0, 0], ['5', 6], [NaN, 3], [Infinity, 3], [181, 0], [0, 91], new Array(2)]) {
    expect(validPoint(point)).toBe(false);
  }
});
