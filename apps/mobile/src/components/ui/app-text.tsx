import { Children, createContext, memo, useContext, type ReactNode } from 'react';
import { StyleSheet, Text as NativeText, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme';
import { faceFor, hasHebrew, splitHebrewRuns, type typography, typeWeight } from '@/theme/typography';

export const FontAvailability = createContext(true);
const ParentWeight = createContext<TextStyle['fontWeight']>(typeWeight.regular);

// Text inputs must remain a single native editing surface: keep IME composition,
// cursor position and bidi ordering; Plex also includes Latin glyphs for mixed input.
function resolveFlatStyle(style?: StyleProp<TextStyle>): TextStyle | undefined {
  if (!style) return undefined;
  if (typeof style === 'object' && !Array.isArray(style)) return style as TextStyle;
  return StyleSheet.flatten(style);
}

export function useInputTypeface(value: string, style?: StyleProp<TextStyle>) {
  const available = useContext(FontAvailability);
  return available ? faceFor(hasHebrew(value), resolveFlatStyle(style)?.fontWeight) : undefined;
}

// Keep the source string and its logical order intact. Only introduce nested
// native text runs where a label actually mixes scripts; the OS performs bidi.
export function useAppText(children: ReactNode, style?: StyleProp<TextStyle>) {
  const available = useContext(FontAvailability);
  const inherited = useContext(ParentWeight);
  const flat = resolveFlatStyle(style);
  const weight = flat?.fontWeight ?? inherited;
  const plain = typeof children === 'string' ? children : '';
  const plainHasHebrew = plain !== '' && hasHebrew(plain);
  const wholeHebrew = plainHasHebrew && !/[a-z]/i.test(plain);
  const apply = available && !flat?.fontFamily;
  const runs = (child: ReactNode) => {
    if (!apply || wholeHebrew || typeof child !== 'string' || (child === plain ? !plainHasHebrew : !hasHebrew(child))) return child;
    return splitHebrewRuns(child).map((part,i) =>
      hasHebrew(part) ? <NativeText key={i} style={faceFor(true, weight)}>{part}</NativeText> : part);
  };
  const content = typeof children === 'string' ? (plainHasHebrew && !wholeHebrew && apply ? runs(plain) : plain) : Children.map(children, runs);
  return {
    style: apply ? [style, faceFor(wholeHebrew, weight)] : style,
    children: weight === inherited ? content : <ParentWeight.Provider value={weight}>{content}</ParentWeight.Provider>,
  };
}

export type AppTextProps = TextProps & { variant?: keyof typeof typography };

export const AppText = memo(function AppText({ children, style, variant, ...props }: AppTextProps) {
  const { typography } = useTheme();
  return <NativeText {...props} {...useAppText(children, variant ? [typography[variant], style] : style)} />;
});
