import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import * as gps from 'expo-location';
import { useDeviceLocation } from '@/features/home/use-device-location';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('expo-location', () => ({
  Accuracy: {High: 4}, getForegroundPermissionsAsync: jest.fn(), getLastKnownPositionAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(), watchPositionAsync: jest.fn(),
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
  const {result,unmount} = await renderHook(() => useDeviceLocation(true));
  expect(callbacks).toHaveLength(1);
  await act(() => callbacks[0](point(34,32)));
  await act(() => callbacks[0](point(34.0001,32.0002)));
  await act(() => cache(point(35,31)));
  expect(result.current).toEqual([34.0001,32.0002]);
  await act(() => onState('background'));
  expect(removes[0]).toHaveBeenCalledTimes(1);
  await act(() => callbacks[0](point(33,31)));
  expect(result.current).toEqual([34.0001,32.0002]);
  await act(() => onState('active'));
  expect(callbacks).toHaveLength(2);
  await act(() => callbacks[1](point(34.0003,32.0004)));
  expect(result.current).toEqual([34.0003,32.0004]);
  await unmount();
  expect(removes[1]).toHaveBeenCalledTimes(1);
});

test('a failed cache does not prevent watching, and permission denial never starts a watch', async () => {
  jest.mocked(gps.getLastKnownPositionAsync).mockRejectedValueOnce(new Error('cache unavailable'));
  const hook = await renderHook(() => useDeviceLocation(true));
  expect(callbacks).toHaveLength(1);
  await hook.unmount();
  jest.mocked(gps.getForegroundPermissionsAsync).mockResolvedValue(granted(false));
  const denied = await renderHook(() => useDeviceLocation(true));
  expect(denied.result.current).toBeUndefined();
  expect(callbacks).toHaveLength(1);
  expect(gps.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  await denied.unmount();
});

test('removes a watch which finishes starting after blur', async () => {
  let resolve!: (watch: gps.LocationSubscription) => void;
  jest.mocked(gps.watchPositionAsync).mockReturnValueOnce(new Promise(r => {resolve=r}));
  const hook = await renderHook(() => useDeviceLocation(true));
  await hook.unmount();
  const remove = jest.fn();
  await act(() => resolve({ remove }));
  expect(remove).toHaveBeenCalledTimes(1);
});
