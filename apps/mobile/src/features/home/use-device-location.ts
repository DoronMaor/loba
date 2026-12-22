import {
  Accuracy, getForegroundPermissionsAsync, getLastKnownPositionAsync,
  requestForegroundPermissionsAsync, watchPositionAsync,
  type LocationSubscription, type LocationObject,
} from 'expo-location';
import { createContext, createElement, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

type Point = [number, number];
const LocationContext = createContext<Point | undefined>(undefined);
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
  const point = useHomeLocationAcquisition(enabled, canPrompt);
  return createElement(LocationContext.Provider, { value: enabled ? point : undefined }, children);
}

export function useDeviceLocation(enabled: boolean) {
  const point = useContext(LocationContext);
  return enabled ? point : undefined;
}

export function useHomeLocationAcquisition(enabled: boolean, canPrompt: boolean) {
  const [location, setLocation] = useState<[number, number]>();
  const requested = useRef(false);
  const pending = useRef<ReturnType<typeof requestForegroundPermissionsAsync> | undefined>(undefined);

  const [waitingForUi, setWaitingForUi] = useState(false);
  const readyRef = useRef(canPrompt);
  readyRef.current = canPrompt;
  // Loading fonts is not a location dependency for previously granted permission.
  const promptNow = waitingForUi && canPrompt;
  useEffect(() => {
    if (!enabled) { setLocation(undefined); return; }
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
      const token = ++epoch;
      let live = false;
      let newestTimestamp = -Infinity;
      function publish({ timestamp, coords: { longitude, latitude } }: LocationObject) {
        if (epoch !== token || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
        if (Number.isFinite(timestamp)) {
          if (timestamp < newestTimestamp) return;
          newestTimestamp = timestamp;
        }
        setLocation(prev => prev?.[0] === longitude && prev[1] === latitude ? prev : [longitude, latitude]);
      }
      try {
        let permission = await getForegroundPermissionsAsync();
        if (epoch !== token) return;
        if (!permission.granted) {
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
        if (!permission.granted) { setLocation(undefined); return; }

        // A stale, missing or failed cache must never block the live subscription.
        void getLastKnownPositionAsync(cachePolicy).then(fix => {
          if (fix && !live && usableCachedFix(fix)) publish(fix);
        }).catch(() => {});
        const watch = await watchPositionAsync({
          accuracy: Accuracy.High, distanceInterval: 2, timeInterval: 2000,
        }, fix => { live = true; publish(fix); });
        if (epoch === token) sub = watch;
        else watch.remove();
      } catch {
        if (epoch === token) { running = false; setLocation(undefined); }
      }
    }

    const state = AppState.addEventListener('change', value => {
      if (value === 'active') void start();
      else { stop(); setLocation(undefined); }
    });
    if (AppState.currentState == null || AppState.currentState === 'active') void start();
    return () => { state.remove(); stop(); };
  }, [enabled, promptNow]);

  return location;
}
