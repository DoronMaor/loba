import { getForegroundPermissionsAsync, requestForegroundPermissionsAsync, watchPositionAsync, Accuracy, type LocationSubscription } from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

export function useDeviceLocation(enabled: boolean) {
  const [location, setLocation] = useState<[number, number]>();
  const requested = useRef(false);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    let active = true;
    let subscription: LocationSubscription | undefined;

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
      const watch = await watchPositionAsync({ accuracy: Accuracy.High, distanceInterval: 5 }, ({ coords }) => {
        if (active) setLocation([coords.longitude, coords.latitude]);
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
