import {
  Accuracy, getForegroundPermissionsAsync, getLastKnownPositionAsync,
  requestForegroundPermissionsAsync, watchPositionAsync,
  type LocationSubscription, type LocationObject,
} from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';

export function useDeviceLocation(enabled: boolean) {
  const [location, setLocation] = useState<[number, number]>();
  const requested = useRef(false);
  const pending = useRef<ReturnType<typeof requestForegroundPermissionsAsync> | undefined>(undefined);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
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
      function publish({ coords: { longitude, latitude } }: LocationObject) {
        if (epoch !== token || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
        setLocation(prev => prev?.[0] === longitude && prev[1] === latitude ? prev : [longitude, latitude]);
      }
      try {
        let permission = await getForegroundPermissionsAsync();
        if (epoch !== token) return;
        if (!permission.granted) {
          if (!pending.current && permission.canAskAgain && !requested.current) {
            requested.current = true;
            pending.current = requestForegroundPermissionsAsync().finally(() => { pending.current = undefined; });
          }
          if (pending.current) permission = await pending.current;
        }
        if (epoch !== token) return;
        if (!permission.granted) { setLocation(undefined); return; }

        // A stale, missing or failed cache must never block the live subscription.
        void getLastKnownPositionAsync({ maxAge: 60_000 }).then(fix => {
          if (fix && !live) publish(fix);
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
      else stop();
    });
    if (AppState.currentState == null || AppState.currentState === 'active') void start();
    return () => { state.remove(); stop(); };
  }, [enabled]));

  return location;
}
