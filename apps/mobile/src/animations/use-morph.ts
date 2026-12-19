import { useMemo } from 'react';
import { Easing, FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useReducedMotion } from './motion-preferences';

export function useMorph() {
  const reducedMotion = useReducedMotion();
  return useMemo(() => (reducedMotion !== false
    ? { layout: undefined, entering: undefined, exiting: undefined }
    : {
        layout: LinearTransition.duration(190).easing(Easing.out(Easing.cubic)),
        entering: FadeIn.duration(150),
        exiting: FadeOut.duration(90),
      }), [reducedMotion]);
}
