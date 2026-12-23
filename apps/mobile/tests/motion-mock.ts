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
export const Easing = { in: (easing: unknown) => easing, out: (easing: unknown) => easing, back: jest.fn(), cubic: jest.fn() };
export const FadeIn = transition();
export const FadeInUp = transition();
export const FadeOut = transition();
export const SlideInDown = transition();
export const LinearTransition = transition();
export const useSharedValue = (value: number) => ({ value });
export const useAnimatedStyle = (style: () => object) => style();
export const withTiming = (value: number) => value;

export const ReduceMotion = { System: 'system', Always: 'always', Never: 'never' };
