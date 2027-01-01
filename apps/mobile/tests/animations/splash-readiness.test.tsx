import React from 'react';
import { act, render } from '@testing-library/react-native';
import { TurboModuleRegistry } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { Splash } from '@/animations/splash/splash';
import { splashTiming } from '@/animations/splash/keyframes';
import { OpenFreeMap } from '@/features/home/components/open-free-map';

let mockReducedMotion: boolean | null = false;
let triggerFinishLoadingMap: (() => void) | undefined;
let triggerFailLoadingMap: (() => void) | undefined;

jest.mock('expo-splash-screen', () => ({ hide: jest.fn() }));
jest.mock('react-native-reanimated', () => {
  const base = require('../helpers/motion-mock');
  return {
    __esModule: true,
    ...base,
    interpolate: (_value: number, _input: number[], output: number[]) => output[0],
    withDelay: (_delay: number, animation: unknown) => animation,
    withTiming: (value: number, config?: { duration?: number }, callback?: (finished: boolean) => void) => {
      if (callback) setTimeout(() => callback(true), config?.duration ?? 0);
      return value;
    },
  };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: () => void) => fn() }));
jest.mock('@/animations/motion-preferences', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('@/components/brand/wordmark', () => {
  const R = require('react');
  return {
    Wordmark: ({ onReady }: { onReady?: () => void }) => {
      R.useEffect(() => { onReady?.(); }, [onReady]);
      return null;
    },
  };
});
jest.mock('@/features/home/lib/open-free-map-config', () => ({
  ...jest.requireActual('@/features/home/lib/open-free-map-config'),
  getThemedMapStyle: async () => ({ version: 8, sources: {}, layers: [] }),
  getNativeThemedMapStyle: async () => JSON.stringify({ version: 8, sources: {}, layers: [] }),
}));
jest.mock('@maplibre/maplibre-react-native', () => {
  const R = require('react');
  const passive = () => null;
  function MapView({ children, onDidFinishLoadingMap, onDidFailLoadingMap }: any) {
    triggerFinishLoadingMap = onDidFinishLoadingMap;
    triggerFailLoadingMap = onDidFailLoadingMap;
    return R.createElement(R.Fragment, null, children);
  }
  return { Map: MapView, Marker: passive, GeoJSONSource: passive, Camera: passive, Layer: passive, Images: passive };
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockReducedMotion = false;
  triggerFinishLoadingMap = undefined;
  triggerFailLoadingMap = undefined;
});

afterEach(() => {
  jest.useRealTimers();
});

test('Splash hides native splash immediately but waits for ready before minimizing', async () => {
  const onFinish = jest.fn();
  const view = await render(<Splash width={390} height={844} top={58} ready={false} onFinish={onFinish} />);

  expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  await act(async () => { jest.advanceTimersByTime(splashTiming.holdMs + splashTiming.morphMs + 100); });
  expect(onFinish).not.toHaveBeenCalled();

  await view.rerender(<Splash width={390} height={844} top={58} ready onFinish={onFinish} />);
  await act(async () => { jest.advanceTimersByTime(splashTiming.holdMs + splashTiming.morphMs); });
  expect(onFinish).toHaveBeenCalledTimes(1);
  await view.unmount();
});

test('Splash with reduced motion still waits for ready before finishing', async () => {
  mockReducedMotion = true;
  const onFinish = jest.fn();
  const view = await render(<Splash width={390} height={844} top={58} ready={false} onFinish={onFinish} />);

  expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  expect(onFinish).not.toHaveBeenCalled();

  await view.rerender(<Splash width={390} height={844} top={58} ready onFinish={onFinish} />);
  expect(onFinish).toHaveBeenCalledTimes(1);
  await view.unmount();
});

test.each(['load', 'fail'] as const)('OpenFreeMap reports onMapReady once on map %s', async outcome => {
  const original = TurboModuleRegistry.get;
  const spy = jest.spyOn(TurboModuleRegistry, 'get').mockImplementation((name: any) =>
    (name === 'MLRNMapViewModule' || name === 'MLRNCameraModule' ? {} : original(name)) as any);
  const onMapReady = jest.fn();
  const view = await render(<OpenFreeMap center={[34.75, 32.07]} zoom={13} onMapReady={onMapReady} />);
  try {
    await act(async () => { await Promise.resolve(); });
    expect(onMapReady).not.toHaveBeenCalled();
    await act(async () => {
      if (outcome === 'load') triggerFinishLoadingMap?.();
      else triggerFailLoadingMap?.();
    });
    expect(onMapReady).toHaveBeenCalledTimes(1);
    await act(async () => { triggerFinishLoadingMap?.(); });
    expect(onMapReady).toHaveBeenCalledTimes(1);
  } finally {
    await view.unmount();
    spy.mockRestore();
  }
});
