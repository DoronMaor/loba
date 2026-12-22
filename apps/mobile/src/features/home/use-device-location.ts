import { forgetCamera, readCamera, rememberCamera, type CameraHint } from './initial-camera';
import {
  Accuracy, getCurrentPositionAsync, getForegroundPermissionsAsync, getLastKnownPositionAsync,
  requestForegroundPermissionsAsync, watchPositionAsync,
  type LocationSubscription, type LocationObject,
} from 'expo-location';
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

type Point = [number, number];
const LocationContext = createContext<Point | undefined>(undefined);
export type LocationStatus = 'locating' | 'denied' | 'unavailable';
const StatusContext = createContext({ status: 'locating' as LocationStatus, cameraHint: undefined as CameraHint, retry: () => {} });
export const useLocationStatus = () => useContext(StatusContext);
const cachePolicy = { maxAge: 30_000, requiredAccuracy: 75 };
function usableCachedFix(fix: LocationObject) {
  const age = Date.now() - fix.timestamp;
  return age >= 0 && age <= cachePolicy.maxAge && fix.coords.accuracy != null &&
    fix.coords.accuracy >= 0 && fix.coords.accuracy <= cachePolicy.requiredAccuracy;
}

// Mount on the root Home route even while its first UI is waiting on fonts.
// Home consumes this one owner; mounting Home must not restart GPS.
export function HomeLocationProvider({ enabled, canPrompt, children }: {
  enabled: boolean; canPrompt: boolean; children: ReactNode;
}) {
  const [status, setStatus] = useState<LocationStatus>('locating');
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  const [cameraHint, setCameraHint] = useState<CameraHint>();
  const point = useHomeLocationAcquisition(enabled, canPrompt, setStatus, attempt, setCameraHint);
  return createElement(StatusContext.Provider, {value: {status, retry, cameraHint}},
    createElement(LocationContext.Provider, { value: enabled ? point : undefined }, children));

}

export function useDeviceLocation(enabled: boolean) {
  const point = useContext(LocationContext);
  return enabled ? point : undefined;
}

export function useHomeLocationAcquisition(enabled: boolean, canPrompt: boolean, report?: (status: LocationStatus) => void, attempt = 0, hint?: (value: CameraHint) => void) {
  const [location, setLocation] = useState<[number, number]>();
  const requested = useRef(false);
  const pending = useRef<ReturnType<typeof requestForegroundPermissionsAsync> | undefined>(undefined);

  const [waitingForUi, setWaitingForUi] = useState(false);
  const readyRef = useRef(canPrompt);
  readyRef.current = canPrompt;
  // Loading fonts is not a location dependency for previously granted permission.
  const promptNow = waitingForUi && canPrompt;
  useEffect(() => {
    if (!enabled) { setLocation(undefined); hint?.(undefined); return; }
    let epoch = 0;
    let running = false;
    let sub: LocationSubscription | undefined;

    function stop() {
      ++epoch;
      running = false;
      sub?.remove();
      sub = undefined;
    }

    async function start() {
      if (running) return;
      running = true;
      report?.('locating');
      let allowed = false;
      const token = ++epoch;
      let live = false;
      let newestTimestamp = -Infinity;
      function publish({ timestamp, coords: { longitude, latitude, accuracy } }: LocationObject) {
        if (epoch !== token || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
          Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return false;
        if (Number.isFinite(timestamp)) {
          // A first watch event may itself be a batched/cached platform fix.
          if (timestamp < newestTimestamp || Date.now() - timestamp > cachePolicy.maxAge ||
            timestamp - Date.now() > 5000) return false;
          newestTimestamp = timestamp;
        }
        rememberCamera(longitude, latitude, timestamp, accuracy);
        setLocation(prev => prev?.[0] === longitude && prev[1] === latitude ? prev : [longitude, latitude]);
        return true;
      }
      try {
        let permission = await getForegroundPermissionsAsync();
        if (epoch !== token) return;
        if (!permission.granted) {
          hint?.(null);
          if (permission.status === 'denied') forgetCamera();
          if (permission.canAskAgain && !requested.current && !readyRef.current) {
            setWaitingForUi(true);
            return;
          }
          if (!pending.current && permission.canAskAgain && !requested.current) {
            requested.current = true;
            pending.current = requestForegroundPermissionsAsync().finally(() => { pending.current = undefined; });
          }
          if (pending.current) permission = await pending.current;
        }
        if (epoch !== token) return;
        if (!permission.granted) { forgetCamera(); hint?.(null); report?.('denied'); setLocation(undefined); return; }

        allowed = true;
        // A stale, missing or failed cache must never block the live subscription.
        // Android's high-priority watch may wait for GNSS even when the fused
        // provider can already supply an accurate network position indoors.
        // One foreground-only seed on cache miss, not a second ongoing watch.
        void getLastKnownPositionAsync(cachePolicy).catch(() => null).then(async cached => {
          if (epoch !== token || live) return;
          if (cached && usableCachedFix(cached) && publish(cached)) return;
          if (Platform.OS !== 'android') return;
          const first = await getCurrentPositionAsync({ accuracy: Accuracy.Balanced, mayShowUserSettingsDialog: false });
          if (epoch === token && !live && usableCachedFix(first)) publish(first);
        }).catch(() => {});
        const startingWatch = watchPositionAsync({
          accuracy: Accuracy.High, distanceInterval: 2, timeInterval: 2000,
        }, fix => { if (publish(fix)) live = true; });
        if (hint) hint(readCamera());
        const watch = await startingWatch;
        if (epoch === token) sub = watch;
        else watch.remove();
      } catch {
        if (epoch === token) { running = false; if (!allowed) hint?.(null); report?.('unavailable'); setLocation(undefined); }
      }
    }

    const state = AppState.addEventListener('change', value => {
      if (value === 'active') void start();
      else { stop(); setLocation(undefined); hint?.(undefined); }
    });
    if (AppState.currentState == null || AppState.currentState === 'active') void start();
    return () => { state.remove(); stop(); };
  }, [enabled, promptNow, report, attempt, hint]);

  return location;
}
