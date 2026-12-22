import { act, render, renderHook } from '@testing-library/react-native';
import { focusManager } from '@tanstack/react-query';
import { TurboModuleRegistry } from 'react-native';
import { HomeMap } from '@/features/home/home-map';
import { MAP_FPS, useMapRenderBudget } from '@/features/home/use-map-render-budget';
import type { Map as NativeMap } from '@maplibre/maplibre-react-native';
import type { ComponentProps } from 'react';

let mockProps: ComponentProps<typeof NativeMap>;
let mockMounts = 0;
const mockJump = jest.fn();
jest.mock('@maplibre/maplibre-react-native', () => ({
  Map: (p: ComponentProps<typeof NativeMap>) => {
    mockProps = p;
    require('react').useEffect(() => { mockMounts++; }, []);
    return require('react').createElement(require('react-native').View, {}, p.children);
  },
  Camera: ({ref}: {ref: unknown}) => {
    require('react').useImperativeHandle(ref, () => ({jumpTo: mockJump, easeTo: jest.fn()}), []);
    return null;
  },
  Marker: () => null,
}));
jest.mock('@/features/home/open-free-map-config', () => ({
  ...jest.requireActual('@/features/home/open-free-map-config'),
  getThemedMapStyle: async () => 'test-style',
  getNativeThemedMapStyle: async () => 'test-style',
}));
jest.mock('@/animations/motion-preferences', () => ({useReducedMotion: () => false}));
jest.mock('react-native-reanimated', () => require('./motion-mock'));

beforeEach(() => {
  const original = TurboModuleRegistry.get;
  jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name =>
    name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? ({} as never) : original(name));
  focusManager.setFocused(true);
  mockMounts = 0;
});
afterEach(() => {
  jest.restoreAllMocks();
  focusManager.setFocused(undefined);
  jest.useRealTimers();
});

test('native map preserves surface identity, caps motion and suppresses covered events', async () => {
  const point: [number, number] = [34.8, 32.1];
  const explore = jest.fn();
  const ui = (covered: boolean) => <HomeMap center={point} onExplore={explore} paused={covered}/>;
  const view = await render(ui(false));
  const e = {nativeEvent:{center:point, zoom:13, userInteraction:true}} as Parameters<NonNullable<typeof mockProps.onRegionWillChange>>[0];
  await act(() => mockProps.onDidFinishLoadingMap?.({} as never));
  expect(mockProps.androidView).toBe('texture');
  expect(mockProps.preferredFramesPerSecond).toBe(30);
  await act(() => mockProps.onRegionWillChange?.(e));
  expect(mockProps.preferredFramesPerSecond).toBe(60);
  await act(() => mockProps.onRegionDidChange?.(e));
  expect(mockProps.preferredFramesPerSecond).toBe(30);
  await view.rerender(ui(true));
  explore.mockClear(); mockJump.mockClear();
  expect(mockProps.preferredFramesPerSecond).toBe(15);
  expect(mockProps.dragPan).toBe(false);
  await act(() => {
    for (let i = 0; i < 100; i++) {
      mockProps.onRegionWillChange?.(e);
      mockProps.onRegionDidChange?.(e);
    }
  });
  expect(explore).toHaveBeenCalledTimes(0);
  expect(mockJump).toHaveBeenCalledTimes(0);
  await view.rerender(ui(false));
  expect(mockProps.preferredFramesPerSecond).toBe(30);
  expect(mockProps.androidView).toBe('texture');
  expect(mockMounts).toBe(1);
  await act(() => focusManager.setFocused(false));
  expect(mockProps.preferredFramesPerSecond).toBe(15);
  await view.unmount();
  await render(<HomeMap fullScreenSurface center={point}/>);
  expect(mockProps.androidView).toBe('surface');
});

test('GPS-marker motion boosts until the longest animation ends; concealment cancels boosts', async () => {
  jest.useFakeTimers();
  const h = await renderHook(({covered}: {covered:boolean}) => useMapRenderBudget(covered), {initialProps:{covered:false}});
  await act(() => { h.result.current.boostMotion(1200); h.result.current.boostMotion(150); });
  expect(h.result.current.fps).toBe(MAP_FPS.motion);
  await act(() => jest.advanceTimersByTime(1199));
  expect(h.result.current.fps).toBe(MAP_FPS.motion);
  await act(() => jest.advanceTimersByTime(1));
  expect(h.result.current.fps).toBe(MAP_FPS.idle);
  await act(() => h.result.current.boostMotion(1000));
  await h.rerender({covered:true});
  expect(h.result.current.fps).toBe(MAP_FPS.covered);
  await act(() => h.result.current.boostMotion(2000));
  await h.rerender({covered:false});
  expect(h.result.current.fps).toBe(MAP_FPS.idle);
});
