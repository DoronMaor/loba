import { watchHeadingAsync, type LocationSubscription } from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';

export function useDeviceHeading(enabled: boolean) {
  const [heading, setHeading] = useState<number>();
  const lastUpdate = useRef(0);
  const lastDegrees = useRef<number | undefined>(undefined);

  useFocusEffect(useCallback(() => {
    lastDegrees.current = undefined;
    setHeading(undefined);
    if (!enabled || Platform.OS === 'web') return;

    let active = true;
    let subscription: LocationSubscription | undefined;
    const clearHeading = () => {
      if (!active) return;
      lastDegrees.current = undefined;
      setHeading(undefined);
    };
    async function start() {
      const watch = await watchHeadingAsync(({ trueHeading, magHeading }) => {
        if (!active) return;
        const raw = trueHeading >= 0 ? trueHeading : magHeading;
        const degrees = Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : undefined;
        if (degrees === undefined) {
          if (lastDegrees.current !== undefined) clearHeading();
          return;
        }
        const now = Date.now();
        const prev = lastDegrees.current;
        const diff = prev === undefined ? 180 : Math.abs(((degrees - prev + 540) % 360) - 180);
        if (diff >= 3 && now - lastUpdate.current >= 174) {
          lastUpdate.current = now;
          lastDegrees.current = degrees;
          setHeading(degrees);
        }
      }, clearHeading);
      if (active) subscription = watch;
      else watch.remove();
    }
    void start().catch(clearHeading);

    return () => {
      active = false;
      subscription?.remove();
    };
  }, [enabled]));

  return heading;
}
