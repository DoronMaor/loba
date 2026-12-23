import { Easing, FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useReducedMotion } from './motion-preferences';

const noMorph = { layout: undefined, entering: undefined, exiting: undefined };

function createMorphPreset() {
  return {
    layout: LinearTransition.duration(190).easing(Easing.out(Easing.cubic)),
    entering: FadeIn.duration(150),
    exiting: FadeOut.duration(90),
  };
}

let preset: ReturnType<typeof createMorphPreset> | undefined;

export function useMorph() {
  const reducedMotion = useReducedMotion();
  return reducedMotion !== false ? noMorph : (preset ??= createMorphPreset());
}
