import { renderHook } from '@testing-library/react-native';
import { type MapPoint } from '../../src/features/home/lib/location-motion';
import { useMapCameraMotion } from '../../src/features/home/hooks/use-map-camera-motion';

const base: MapPoint = [34.8, 32.0];
const north = (meters: number): MapPoint => [base[0], base[1] + meters / 111320];

test.each([false, true])('Home eases only explicit recenter taps (reduced motion %s)', async reduced => {
  const move = jest.fn();
  const { rerender } = await renderHook(({key, center}) =>
    useMapCameraMotion(center, 16, key, 'follow', true, reduced, true, move),
    { initialProps: {key: 0, center: base} });
  expect(move).toHaveBeenLastCalledWith({center: base}, 0);
  await rerender({key: 1, center: base});
  expect(move).toHaveBeenLastCalledWith({center: base, zoom: 16}, reduced ? 0 : 320);
  await rerender({key: 1, center: north(3)});
  expect(move).toHaveBeenLastCalledWith({center: north(3)}, 0);
});

test('follow preserves zoom and bearing; small fixes follow immediately and panning leaves camera alone', async () => {
  const move = jest.fn();
  type Props = { center: MapPoint; mode: 'follow' | 'explore'; key: number };
  const { rerender } = await renderHook(({center, mode, key}: Props) =>
    useMapCameraMotion(center, 16, key, mode, false, false, true, move),
    { initialProps: {center: base, mode: 'follow', key: 0} as Props });
  expect(move).toHaveBeenLastCalledWith({ center: base }, 0);
  await rerender({center: north(2), mode: 'follow', key: 0});
  expect(move).toHaveBeenLastCalledWith({center:north(2)},0);
  await rerender({center: north(3), mode: 'follow', key: 0});
  expect(move).toHaveBeenCalledTimes(3);
  await rerender({center: north(120), mode: 'explore', key: 0});
  expect(move).toHaveBeenCalledTimes(3);
  await rerender({center: north(120), mode: 'follow', key: 1});
  expect(move).toHaveBeenLastCalledWith({ center: north(120), zoom: 16 }, 0);
});

test('the first real fix switches from the country overview to street zoom, even while tiles are loading', async () => {
  const move = jest.fn();
  type Props = {ready:boolean; live:boolean};
  const {rerender} = await renderHook(({ready,live}:Props) =>
    useMapCameraMotion(live ? base : [35,31], live ? 15 : 6, 0, live ? 'follow' : undefined, false,false,ready,move),
    {initialProps:{ready:false,live:false}});
  await rerender({ready:false,live:true});
  expect(move).not.toHaveBeenCalled();
  await rerender({ready:true,live:true});
  expect(move).toHaveBeenLastCalledWith({center:base,zoom:15},0);
});
