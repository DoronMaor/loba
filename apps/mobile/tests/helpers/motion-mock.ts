import { Text, View } from 'react-native';

function transition() {
  const builder = {
    duration: () => builder,
    easing: () => builder,
    withInitialValues: () => builder,
  };
  return builder;
}

export default { Text, View };
export const Easing = { in: (easing: unknown) => easing, out: (easing: unknown) => easing, inOut: (easing: unknown) => easing, cubic: jest.fn() };
export const FadeIn = transition();
export const FadeInUp = transition();
export const FadeInDown = transition();
export const FadeOut = transition();
export const FadeOutDown = transition();
export const LinearTransition = transition();
export const useSharedValue = (value: number) => ({ value });
export const useAnimatedStyle = (style: () => object) => style();
export const withTiming = (value: number) => value;
export const withSpring = (value: number) => value;
export const withSequence = (...values: number[]) => values[values.length - 1];
export const withRepeat = (value: number) => value;
export const cancelAnimation = () => {};

export const ReduceMotion = { System: 'system', Always: 'always', Never: 'never' };
