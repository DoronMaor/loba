import { SearchLocationContext } from '@/features/home/hooks/search-location';
import { useContext, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import * as gps from 'expo-location';
import { useDeviceHeading } from '@/features/home/hooks/use-device-heading';
import { HomeLocationProvider, useHomeLocationAcquisition } from '@/features/home/hooks/use-device-location';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('expo-location', () => ({
  Accuracy: {High: 4, Balanced: 3}, getCurrentPositionAsync: jest.fn(), getForegroundPermissionsAsync: jest.fn(), getLastKnownPositionAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(), watchPositionAsync: jest.fn(), watchHeadingAsync: jest.fn(),
}));

const point = (longitude: number, latitude: number) => ({coords:{longitude,latitude}} as gps.LocationObject);
const granted = (yes: boolean) => ({granted:yes, canAskAgain:false} as gps.LocationPermissionResponse);
let onState: (s: AppStateStatus) => void;
let callbacks: gps.LocationCallback[];
let removes: jest.Mock[];
beforeEach(() => {
  jest.clearAllMocks();
  callbacks = []; removes = [];
  Object.defineProperty(AppState, 'currentState', { configurable:true, writable:true, value:'active' });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, cb) => {
    onState = cb as typeof onState;
    return { remove:jest.fn() };
  });
  jest.mocked(gps.getForegroundPermissionsAsync).mockResolvedValue(granted(true));
  jest.mocked(gps.getLastKnownPositionAsync).mockResolvedValue(null);
  jest.mocked(gps.watchPositionAsync).mockImplementation(async (_options, cb) => {
    callbacks.push(cb); const remove=jest.fn(); removes.push(remove); return {remove};
  });
});
afterEach(() => jest.restoreAllMocks());

test('movement keeps updating with a slow cache; stale callbacks never overwrite live fixes', async () => {
  let cache!: (fix:gps.LocationObject) => void;
  jest.mocked(gps.getLastKnownPositionAsync).mockReturnValueOnce(new Promise(resolve => {cache=resolve}));
  const {result,unmount} = await renderHook(() => useHomeLocationAcquisition(true, true));
  expect(callbacks).toHaveLength(1);
  expect(jest.mocked(gps.watchPositionAsync).mock.calls[0][0]).toMatchObject({
    accuracy: gps.Accuracy.High, distanceInterval: 0, timeInterval: 0,
    mayShowUserSettingsDialog: false,
  });
  await act(() => callbacks[0](point(34,32)));
  await act(() => callbacks[0](point(34.0001,32.0002)));
  await act(() => cache(point(35,31)));
  expect(result.current).toEqual([34.0001,32.0002]);
  await act(() => onState('background'));
  expect(removes[0]).toHaveBeenCalledTimes(1);
  await act(() => callbacks[0](point(33,31)));
  // No old foreground fix is presented as current while reacquiring on return.
  expect(result.current).toBeUndefined();
  await act(() => onState('active'));
  expect(callbacks).toHaveLength(2);
  await act(() => callbacks[1](point(34.0003,32.0004)));
  expect(result.current).toEqual([34.0003,32.0004]);
  await unmount();
  expect(removes[1]).toHaveBeenCalledTimes(1);
});

test('a failed cache does not prevent watching, and permission denial never starts a watch', async () => {
  jest.mocked(gps.getLastKnownPositionAsync).mockRejectedValueOnce(new Error('cache unavailable'));
  const hook = await renderHook(() => useHomeLocationAcquisition(true, true));
  expect(callbacks).toHaveLength(1);
  await hook.unmount();
  jest.mocked(gps.getForegroundPermissionsAsync).mockResolvedValue(granted(false));
  const denied = await renderHook(() => useHomeLocationAcquisition(true, true));
  expect(denied.result.current).toBeUndefined();
  expect(callbacks).toHaveLength(1);
  expect(gps.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  await denied.unmount();
});

test('removes a watch which finishes starting after blur', async () => {
  let resolve!: (watch: gps.LocationSubscription) => void;
  jest.mocked(gps.watchPositionAsync).mockReturnValueOnce(new Promise(r => {resolve=r}));
  const hook = await renderHook(() => useHomeLocationAcquisition(true, true));
  await hook.unmount();
  const remove = jest.fn();
  await act(() => resolve({ remove }));
  expect(remove).toHaveBeenCalledTimes(1);
});

const cached = (age: number, accuracy: number) => ({
  ...point(34.5, 31.9), timestamp: Date.now() - age,
  coords: {...point(34.5, 31.9).coords, accuracy},
});

test('warm launch: publish a recent accurate point before UI is ready without restarting the live watch', async () => {
  jest.mocked(gps.getLastKnownPositionAsync).mockResolvedValue(cached(5000, 16));
  const view = await renderHook(({ready}: {ready: boolean}) => useHomeLocationAcquisition(true, ready),
    {initialProps:{ready:false}});
  expect(view.result.current).toEqual([34.5,31.9]);
  await view.rerender({ready:true});
  expect(callbacks).toHaveLength(1);
  await act(() => callbacks[0](point(34.51,31.91)));
  expect(view.result.current).toEqual([34.51,31.91]);
  await view.unmount();
});
test.each([[65_000, 5], [2000, 2000]])('reject unusable cached fix (%d ms, %d m)', async (age, accuracy) => {
  jest.mocked(gps.getLastKnownPositionAsync).mockResolvedValue(cached(age, accuracy));
  const view = await renderHook(() => useHomeLocationAcquisition(true, false));
  expect(view.result.current).toBeUndefined();
  expect(callbacks).toHaveLength(1);
  await view.unmount();
});
test('first run waits for UI before prompting, and other routes do not acquire', async () => {
  jest.mocked(gps.getForegroundPermissionsAsync).mockResolvedValue({...granted(false),canAskAgain:true});
  jest.mocked(gps.requestForegroundPermissionsAsync).mockResolvedValue(granted(true));
  const view = await renderHook(({home,ready}: {home:boolean;ready:boolean}) => useHomeLocationAcquisition(home,ready),
    {initialProps:{home:false,ready:false}});
  expect(gps.getForegroundPermissionsAsync).not.toHaveBeenCalled();
  await view.rerender({home:true,ready:false});
  expect(gps.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(callbacks).toHaveLength(0);
  await view.rerender({home:true,ready:true});
  expect(gps.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(callbacks).toHaveLength(1);
  await view.rerender({home:false,ready:true});
  expect(removes[0]).toHaveBeenCalledTimes(1);
  await view.unmount();
});

test('a stale initial event from the native watch never becomes the first map center', async () => {
  const view = await renderHook(() => useHomeLocationAcquisition(true, false));
  await act(() => callbacks[0](cached(120_000, 12)));
  expect(view.result.current).toBeUndefined();
  await act(() => callbacks[0](cached(100, 12)));
  expect(view.result.current).toEqual([34.5, 31.9]);
  await view.unmount();
});

test('Android cache miss races a recent accurate balanced seed; slow or coarse seeds cannot overwrite GPS', async () => {
  const os = Platform.OS;
  Object.defineProperty(Platform, 'OS', { configurable:true, value:'android' });
  try {
    jest.mocked(gps.getCurrentPositionAsync).mockResolvedValueOnce(cached(1000, 50));
    const view = await renderHook(() => useHomeLocationAcquisition(true, false));
    expect(view.result.current).toEqual([34.5,31.9]);
    expect(callbacks).toHaveLength(1);
    await act(() => callbacks[0](point(35,32)));
    expect(view.result.current).toEqual([35,32]);
    await view.unmount();
    jest.mocked(gps.getCurrentPositionAsync).mockResolvedValueOnce(cached(1000, 500));
    const coarse = await renderHook(() => useHomeLocationAcquisition(true, false));
    expect(coarse.result.current).toBeUndefined();
    await coarse.unmount();
    let resolve!: (fix:gps.LocationObject) => void;
    jest.mocked(gps.getCurrentPositionAsync).mockReturnValueOnce(new Promise(r => {resolve=r}));
    const late = await renderHook(() => useHomeLocationAcquisition(true, true));
    await act(() => callbacks[2](point(35,32)));
    await act(() => resolve(cached(10, 5)));
    expect(late.result.current).toEqual([35,32]);
    await late.unmount();
  } finally {Object.defineProperty(Platform, 'OS', {configurable:true,value:os});}
});

test('only a granted foreground session reads a camera hint, and revocation clears the saved coordinate', async () => {
  const store = require('@/features/home/data/camera-storage').cameraStorage;
  const read = jest.spyOn(store,'read').mockReturnValue(JSON.stringify([34.9,31.1,Date.now()]));
  const clear = jest.spyOn(store,'clear').mockImplementation(() => {});
  const hint = jest.fn();
  const view = await renderHook(() => useHomeLocationAcquisition(true,false,undefined,0,hint));
  expect(hint).toHaveBeenLastCalledWith([34.9,31.1]);
  expect(view.result.current).toBeUndefined();
  await act(() => onState('background'));
  jest.mocked(gps.getForegroundPermissionsAsync).mockResolvedValue(granted(false));
  await act(() => onState('active'));
  expect(read).toHaveBeenCalledTimes(1);
  expect(clear).toHaveBeenCalled();
  expect(hint).toHaveBeenLastCalledWith(null);
  await view.unmount();
});

test('quiet Home saves GPS; recenter and active ride promote without replaying cache', async () => {
  jest.useFakeTimers();
  try {
    const intent = {current:{ride:false,pulse:()=>{}}};
    const hook = await renderHook(() => useHomeLocationAcquisition(true,true,undefined,0,undefined,intent));
    const scheduled = jest.spyOn(global, 'setTimeout');
    for (let i = 0; i < 10; i++) {
      await act(() => callbacks[0](cached(0,6)));
      await act(() => jest.advanceTimersByTime(2000));
    }
    // Ten stationary reports share the original two-minute idle deadline.
    expect(scheduled.mock.calls.filter(([,delay]) => Number(delay) >= 100_000 && Number(delay) <= 120_000)).toHaveLength(1);
    scheduled.mockRestore();
    await act(() => jest.advanceTimersByTime(100_001));
    expect(jest.mocked(gps.watchPositionAsync).mock.calls.at(-1)![0].accuracy).toBe(gps.Accuracy.Balanced);
    expect(removes[0]).toHaveBeenCalledTimes(1);
    await act(() => { intent.current.ride = true; intent.current.pulse(); });
    expect(jest.mocked(gps.watchPositionAsync).mock.calls.at(-1)![0].accuracy).toBe(gps.Accuracy.High);
    await act(() => callbacks[2](cached(0,6)));
    await act(() => jest.advanceTimersByTime(180_000));
    expect(callbacks).toHaveLength(3);
    expect(gps.getLastKnownPositionAsync).toHaveBeenCalledTimes(1);
    await hook.unmount();
  } finally { jest.useRealTimers(); }
});

test('background and recenter during an idle watch install never attach stale fixes', async () => {
  jest.useFakeTimers();
  try {
    const intent = {current:{ride:false,pulse:()=>{}}};
    const hook = await renderHook(() => useHomeLocationAcquisition(true,true,undefined,0,undefined,intent));
    let finish!: (sub:gps.LocationSubscription)=>void;
    let obsolete!:gps.LocationCallback;
    jest.mocked(gps.watchPositionAsync).mockImplementationOnce((_options,callback) => {
      obsolete=callback; return new Promise(resolve=>{finish=resolve});
    });
    await act(()=>callbacks[0](cached(0,7)));
    await act(()=>jest.advanceTimersByTime(120_001));
    await act(()=>intent.current.pulse());
    await act(()=>onState('background'));
    await act(()=>onState('active'));
    const remove=jest.fn();
    await act(()=>finish({remove}));
    expect(remove).toHaveBeenCalledTimes(1);
    await act(()=>obsolete(point(35,31)));
    expect(hook.result.current).not.toEqual([35,31]);
    expect(gps.watchPositionAsync).toHaveBeenCalledTimes(3);
    expect(jest.mocked(gps.watchPositionAsync).mock.calls.at(-1)![0].accuracy).toBe(gps.Accuracy.High);
    await hook.unmount();
  } finally {jest.useRealTimers();}
});

test('Android approximate permission accepts coarse fixes without chasing precision, rereads grant on resume', async () => {
  const originalOS = Platform.OS;
  Object.defineProperty(Platform, 'OS', {configurable:true,value:'android'});
  try {
    const report=jest.fn(), hint=jest.fn();
    const intent={current:{ride:true,pulse:()=>{}}};
    jest.mocked(gps.getForegroundPermissionsAsync).mockResolvedValueOnce({...granted(true),android:{accuracy:'coarse'}});
    const view=await renderHook(()=>useHomeLocationAcquisition(true,true,report,0,hint,intent));
    expect(report).toHaveBeenCalledWith('approximate');
    expect(gps.getLastKnownPositionAsync).not.toHaveBeenCalled();
    expect(gps.getCurrentPositionAsync).not.toHaveBeenCalled();
    expect(gps.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(jest.mocked(gps.watchPositionAsync).mock.calls[0][0].accuracy).toBe(gps.Accuracy.Balanced);
    await act(()=>callbacks[0](cached(0,2200)));
    await act(()=>intent.current.pulse());
    expect(view.result.current).toEqual([34.5,31.9]);
    expect(callbacks).toHaveLength(1);
    await act(()=>onState('background'));
    await act(()=>onState('active'));
    expect(jest.mocked(gps.watchPositionAsync).mock.calls[1][0].accuracy).toBe(gps.Accuracy.High);
    await view.unmount();
  } finally {Object.defineProperty(Platform,'OS',{configurable:true,value:originalOS});}
});

test('heading smooths across north, filters jitter and stops on unmount', async () => {
  const remove = jest.fn();
  jest.mocked(gps.watchHeadingAsync).mockResolvedValue({remove});
  const hook = await renderHook(() => useDeviceHeading(true));
  const heading = jest.mocked(gps.watchHeadingAsync).mock.calls[0][0];
  await act(() => heading({trueHeading: 0, magHeading: 24, accuracy: 3}));
  expect(hook.result.current).toBe(0);
  for (const jitter of [0.2, 1.7, 359.1]) {
    await act(() => heading({trueHeading: jitter, magHeading: 24, accuracy: 3}));
    expect(hook.result.current).toBe(0);
  }
  await act(() => heading({trueHeading: 357.5, magHeading: 24, accuracy: 3}));
  expect(hook.result.current).toBe(0);
  // Sustained movement crosses the deadband without jumping to the raw reading.
  await act(() => heading({trueHeading: 357.5, magHeading: 24, accuracy: 3}));
  expect(hook.result.current).toBeCloseTo(358.975, 2);
  await act(() => heading({trueHeading: 90, magHeading: 24, accuracy: 0}));
  expect(hook.result.current).toBeCloseTo(358.975, 2);
  await hook.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});

test('search uses a coarse foreground fix, expires and does not request permission', async () => {
  jest.useFakeTimers();
  try {
    const wrapper = ({children}: {children: ReactNode}) =>
      <HomeLocationProvider enabled canPrompt={false}>{children}</HomeLocationProvider>;
    const {result} = await renderHook(() => useContext(SearchLocationContext), {wrapper});
    const publish = (x: number) => callbacks[0]({...point(x, 32.0001), timestamp: Date.now()});
    await act(async () => publish(35.0001));
    expect(result.current).toMatchObject({lon:35,lat:32});
    const first = result.current;
    await act(async () => publish(35.0002));
    expect(result.current).toBe(first);
    await act(async () => { jest.advanceTimersByTime(120001); });
    expect(result.current).toBeUndefined();
    await act(async () => publish(35.001));
    await act(async () => onState('background'));
    expect(result.current).toBeUndefined();
    expect(gps.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  } finally { jest.useRealTimers(); }
});
