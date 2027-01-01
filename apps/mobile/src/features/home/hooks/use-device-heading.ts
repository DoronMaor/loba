import { watchHeadingAsync, type LocationSubscription } from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

const HEADING_ALPHA = 0.25;
const LOW_ACCURACY_ALPHA = 0.12;
const HEADING_DEADBAND_DEGREES = 0.75;

function normalizeHeading(degrees: number) {
  return ((degrees % 360) + 360) % 360;
}

function signedHeadingDelta(from: number, to: number) {
  return ((to - from + 540) % 360) - 180;
}

function smoothingAlpha(accuracy: number | undefined) {
  if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy <= 1) {
    return LOW_ACCURACY_ALPHA;
  }
  return HEADING_ALPHA;
}

export function useDeviceHeading(enabled: boolean) {
  const [heading, setHeading] = useState<number>();
  useFocusEffect(useCallback(() => {
    setHeading(undefined);
    if (!enabled) return;

    let active = true;
    let subscription: LocationSubscription | undefined;
    let smoothed: number | undefined;
    let published: number | undefined;
    const clearHeading = () => {
      if (!active) return;
      smoothed = undefined;
      published = undefined;
      setHeading(undefined);
    };
    async function start() {
      const watch = await watchHeadingAsync(({ trueHeading, magHeading, accuracy }) => {
        if (!active) return;
        const raw = trueHeading >= 0 ? trueHeading : magHeading;
        if (!Number.isFinite(raw) || raw < 0) {
          clearHeading();
          return;
        }
        const next = normalizeHeading(raw);
        if (smoothed !== undefined && typeof accuracy === 'number' && accuracy === 0) {
          return;
        }
        smoothed = smoothed === undefined
          ? next
          : normalizeHeading(smoothed + signedHeadingDelta(smoothed, next) * smoothingAlpha(accuracy));
        if (published === undefined || Math.abs(signedHeadingDelta(published, smoothed)) >= HEADING_DEADBAND_DEGREES) {
          published = smoothed;
          setHeading(smoothed);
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
