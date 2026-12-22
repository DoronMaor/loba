import { renderHook } from '@testing-library/react-native';
import { distanceMeters, followThreshold, LocationTrack, type MapPoint } from '../src/features/home/location-motion';
import { useMapCameraMotion } from '../src/features/home/use-map-camera-motion';

const base: MapPoint = [34.8, 32.0];
const north = (meters: number): MapPoint => [base[0], base[1] + meters / 111320];

test('retargets from mid-glide and stops at the latest real measurement', () => {
  const t = new LocationTrack(base, 0);
  t.retarget(north(10), 2000, false);
  expect(t.sample(2000)).toEqual(base);
  const mid = t.sample(2550);
  expect(distanceMeters(base, mid)).toBeCloseTo(5);
  t.retarget(north(15), 2550, false);
  expect(distanceMeters(t.sample(2550), mid)).toBeCloseTo(0);
  expect(t.sample(3400)).toEqual(north(15));
  expect(t.sample(8000)).toEqual(north(15));
});
test('stationary noise is ignored but slow progress accumulates', () => {
  const t = new LocationTrack(base, 0);
  t.retarget(north(0.6), 2000, false);
  expect(t.sample(3000)).toEqual(base);
  t.retarget(north(1.3), 4000, false);
  expect(t.sample(5500)).toEqual(north(1.3));
});
test.each([[7000, 8, false], [2000, 3000, false], [2000, 4, true]] as const)('gap, teleport or reduced motion snaps', (ms, meters, reduced) => {
  const t = new LocationTrack(base, 0);
  t.retarget(north(meters), ms, reduced);
  expect(t.sample(ms)).toEqual(north(meters));
  expect(t.moving(ms)).toBe(false);
});
test('follow preserves zoom and bearing; small fixes and panning leave camera alone', async () => {
  const move = jest.fn();
  type Props = { center: MapPoint; mode: 'follow' | 'explore'; key: number };
  const { rerender } = await renderHook(({center, mode, key}: Props) =>
    useMapCameraMotion(center, 16, key, mode, false, false, true, move),
    { initialProps: {center: base, mode: 'follow', key: 0} as Props });
  expect(move).toHaveBeenLastCalledWith({ center: base }, 0);
  await rerender({center: north(2), mode: 'follow', key: 0});
  expect(move).toHaveBeenCalledTimes(1);
  await rerender({center: north(followThreshold(32, 16) + 5), mode: 'follow', key: 0});
  expect(move).toHaveBeenCalledTimes(2);
  await rerender({center: north(120), mode: 'explore', key: 0});
  expect(move).toHaveBeenCalledTimes(2);
  await rerender({center: north(120), mode: 'follow', key: 1});
  expect(move).toHaveBeenLastCalledWith({ center: north(120) }, 0);
});

test('the first real fix switches from the country overview to street zoom, even while tiles are loading', async () => {
  const move = jest.fn();
  type Props = {ready:boolean; live:boolean};
  const {rerender} = await renderHook(({ready,live}:Props) =>
    useMapCameraMotion(live ? base : [35,31], live ? 13 : 6, 0, live ? 'follow' : undefined, false,false,ready,move),
    {initialProps:{ready:false,live:false}});
  await rerender({ready:false,live:true});
  expect(move).not.toHaveBeenCalled();
  await rerender({ready:true,live:true});
  expect(move).toHaveBeenLastCalledWith({center:base,zoom:13},0);
});
