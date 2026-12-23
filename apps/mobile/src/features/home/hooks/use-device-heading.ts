import { watchHeadingAsync, type LocationSubscription } from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

export function useDeviceHeading(enabled: boolean) {
  const [heading, setHeading] = useState<number>();
  useFocusEffect(useCallback(() => {
    setHeading(undefined);
    if (!enabled) return;

    let active = true;
    let subscription: LocationSubscription | undefined;
    const clearHeading = () => {
      if (!active) return;
      setHeading(undefined);
    };
    async function start() {
      const watch = await watchHeadingAsync(({ trueHeading, magHeading }) => {
        if (!active) return;
        const raw = trueHeading >= 0 ? trueHeading : magHeading;
        setHeading(Number.isFinite(raw) && raw >= 0 ? raw : undefined);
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
