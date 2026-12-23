import { Easing, FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useReducedMotion } from './motion-preferences';

export const springConfig = { damping: 24, stiffness: 280, mass: 0.8 } as const;

const noMorph = { layout: undefined, entering: undefined, exiting: undefined };

function createMorphPreset() {
  return {
    layout: LinearTransition.duration(170).easing(Easing.out(Easing.cubic)),
    entering: FadeIn.duration(140),
    exiting: FadeOut.duration(90),
  };
}

let preset: ReturnType<typeof createMorphPreset> | undefined;

export function useMorph() {
  const reducedMotion = useReducedMotion();
  return reducedMotion !== false ? noMorph : (preset ??= createMorphPreset());
}
