import { Children, createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, Text as NativeText, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { faceFor, hasHebrew, typography, typeWeight } from '@/theme/typography';

export const FontAvailability = createContext(true);
const ParentWeight = createContext<TextStyle['fontWeight']>(typeWeight.regular);

// Text inputs must remain a single native editing surface: keep IME composition,
// cursor position and bidi ordering; Plex also includes Latin glyphs for mixed input.
export function useInputTypeface(value: string, style?: StyleProp<TextStyle>) {
  const available = useContext(FontAvailability);
  return available ? faceFor(hasHebrew(value), StyleSheet.flatten(style)?.fontWeight) : undefined;
}

// Keep the source string and its logical order intact. Only introduce nested
// native text runs where a label actually mixes scripts; the OS performs bidi.
export function useAppText(children: ReactNode, style?: StyleProp<TextStyle>) {
  const available = useContext(FontAvailability);
  const inherited = useContext(ParentWeight);
  const flat = StyleSheet.flatten(style);
  const weight = flat?.fontWeight ?? inherited;
  const plain = typeof children === 'string' ? children : '';
  const wholeHebrew = hasHebrew(plain) && !/[a-z]/i.test(plain);
  const apply = available && !flat?.fontFamily;
  const runs = (child: ReactNode) => {
    if (!apply || wholeHebrew || typeof child !== 'string' || !hasHebrew(child)) return child;
    return child.split(/([\u0590-\u05ff\ufb1d-\ufb4f]+(?:[ \t]+[\u0590-\u05ff\ufb1d-\ufb4f]+)*)/g).map((part,i) =>
      hasHebrew(part) ? <NativeText key={i} style={faceFor(true, weight)}>{part}</NativeText> : part);
  };
  const content = typeof children === 'string' ? runs(children) : Children.map(children, runs);
  return {
    style: apply ? [style, faceFor(wholeHebrew, weight)] : style,
    children: weight === inherited ? content : <ParentWeight.Provider value={weight}>{content}</ParentWeight.Provider>,
  };
}

export type AppTextProps = TextProps & { variant?: keyof typeof typography };

export function AppText({ children, style, variant, ...props }: AppTextProps) {
  return <NativeText {...props} {...useAppText(children, variant ? [typography[variant], style] : style)} />;
}
