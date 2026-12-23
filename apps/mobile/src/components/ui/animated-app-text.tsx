import type { ComponentProps } from 'react';
import { typography } from '@/theme/typography';
import Animated from 'react-native-reanimated';
import { useAppText, type AppTextProps } from './app-text';

// Transitions stay on the original Animated.Text; typography uses its ordinary
// static text style, never serializing shared values into a JS text wrapper.
type Props = Pick<ComponentProps<typeof Animated.Text>, 'entering' | 'exiting'> & AppTextProps;
export function AnimatedAppText({ children, style, variant, ...props }: Props) {
  return <Animated.Text {...props} {...useAppText(children, variant ? [typography[variant], style] : style)} />;
}
