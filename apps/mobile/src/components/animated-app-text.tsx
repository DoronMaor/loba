import type { ComponentProps } from 'react';
import type { TextProps } from 'react-native';
import Animated from 'react-native-reanimated';
import { useAppText } from './app-text';

// Transitions stay on the original Animated.Text; typography uses its ordinary
// static text style, never serializing shared values into a JS text wrapper.
type Props = Pick<ComponentProps<typeof Animated.Text>, 'entering' | 'exiting'> & TextProps;
export function AnimatedAppText({ children, style, ...props }: Props) {
  return <Animated.Text {...props} {...useAppText(children, style)} />;
}
