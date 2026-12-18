import { watchHeadingAsync, type LocationSubscription } from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

export function useDeviceHeading(enabled: boolean) {
  const [heading, setHeading] = useState<number>();

  useFocusEffect(useCallback(() => {
    setHeading(undefined);
    if (!enabled || Platform.OS === 'web') return;

    let active = true;
    let subscription: LocationSubscription | undefined;
    const clearHeading = () => { if (active) setHeading(undefined); };
    async function start() {
      const watch = await watchHeadingAsync(({ trueHeading, magHeading }) => {
        const degrees = trueHeading >= 0 ? trueHeading : magHeading;
        if (active) setHeading(Number.isFinite(degrees) && degrees >= 0 ? degrees : undefined);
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
