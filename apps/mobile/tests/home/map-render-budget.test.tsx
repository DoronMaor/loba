import { act, render, renderHook } from '@testing-library/react-native';
import { focusManager } from '@tanstack/react-query';
import { TurboModuleRegistry } from 'react-native';
import { HomeMap } from '@/features/home/components/home-map';
import { useMapSuspended } from '@/features/home/hooks/use-map-suspended';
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
jest.mock('@/features/home/lib/open-free-map-config', () => ({
  ...jest.requireActual('@/features/home/lib/open-free-map-config'),
  getThemedMapStyle: async () => 'test-style',
  getNativeThemedMapStyle: async () => 'test-style',
}));
jest.mock('@/animations/motion-preferences', () => ({useReducedMotion: () => false}));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));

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

test('native map preserves surface identity, uses native frame pacing and suppresses covered events', async () => {
  const point: [number, number] = [34.8, 32.1];
  const explore = jest.fn();
  const ui = (covered: boolean) => <HomeMap center={point} onExplore={explore} paused={covered}/>;
  const view = await render(ui(false));
  const e = {nativeEvent:{center:point, zoom:13, userInteraction:true}} as Parameters<NonNullable<typeof mockProps.onRegionWillChange>>[0];
  await act(() => mockProps.onDidFinishLoadingMap?.({} as never));
  expect(mockProps.androidView).toBe('texture');
  expect(mockProps.preferredFramesPerSecond).toBeUndefined();
  await act(() => mockProps.onRegionWillChange?.(e));
  expect(mockProps.preferredFramesPerSecond).toBeUndefined();
  await act(() => mockProps.onRegionDidChange?.(e));
  expect(mockProps.preferredFramesPerSecond).toBeUndefined();
  await view.rerender(ui(true));
  explore.mockClear(); mockJump.mockClear();
  expect(mockProps.pointerEvents).toBe('none');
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
  expect(mockProps.preferredFramesPerSecond).toBeUndefined();
  expect(mockProps.androidView).toBe('texture');
  expect(mockMounts).toBe(1);
  await act(() => focusManager.setFocused(false));
  expect(mockProps.pointerEvents).toBe('none');
  await view.unmount();
  await render(<HomeMap fullScreenSurface center={point}/>);
  expect(mockProps.androidView).toBe('surface');
});

test('covering and uncovering suspends and resumes map interaction', async () => {
  const h=await renderHook(({covered}:{covered:boolean}) => useMapSuspended(covered),{initialProps:{covered:false}});
  expect(h.result.current).toBe(false);
  await h.rerender({covered:true});
  expect(h.result.current).toBe(true);
  await h.rerender({covered:false});
  expect(h.result.current).toBe(false);
});
