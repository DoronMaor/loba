import { useMemo } from 'react';
import { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useReducedMotion } from './motion-preferences';

export function useMorph() {
  const reducedMotion = useReducedMotion();
  return useMemo(() => (reducedMotion
    ? { layout: undefined, entering: undefined, exiting: undefined }
    : {
        layout: LinearTransition.duration(220),
        entering: FadeInDown.duration(180),
        exiting: FadeOut.duration(130),
      }), [reducedMotion]);
}
