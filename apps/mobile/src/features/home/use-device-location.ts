import {
  getForegroundPermissionsAsync,
  getLastKnownPositionAsync,
  requestForegroundPermissionsAsync,
  watchPositionAsync,
  Accuracy,
  type LocationSubscription,
} from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

export function useDeviceLocation(enabled: boolean) {
  const [location, setLocation] = useState<[number, number]>();
  const requested = useRef(false);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    let active = true;
    let subscription: LocationSubscription | undefined;
    function publish(longitude: number, latitude: number) {
      if (!active) return;
      setLocation((previous) => previous?.[0] === longitude && previous[1] === latitude ? previous : [longitude, latitude]);
    }

    async function start() {
      let permission = await getForegroundPermissionsAsync();
      if (active && !permission.granted && permission.canAskAgain && !requested.current) {
        requested.current = true;
        permission = await requestForegroundPermissionsAsync();
      }
      if (!active) return;
      if (!permission.granted) {
        setLocation(undefined);
        return;
      }
      const lastKnown = await getLastKnownPositionAsync();
      if (!active) return;
      if (lastKnown) publish(lastKnown.coords.longitude, lastKnown.coords.latitude);
      const watch = await watchPositionAsync({ accuracy: Accuracy.Balanced, distanceInterval: 5 }, ({ coords }) => {
        publish(coords.longitude, coords.latitude);
      }, () => { if (active) setLocation(undefined); });
      if (active) subscription = watch;
      else watch.remove();
    }
    void start().catch(() => { if (active) setLocation(undefined); });
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [enabled]));

  return location;
}
