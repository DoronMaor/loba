import type { TextStyle } from 'react-native';
import palette from '../../palette.json';

// All product type sizes, logical weights, semantic variants, and bundled faces.
export const typeSize = {
  micro: 11,
  tiny: 11,
  eyebrow: 11,
  hint: 12,
  label: 13,
  description: 14,
  body: 16,
  cardTitle: 16,
  lead: 18,
  sectionTitle: 19,
  heading: 20,
  headingLarge: 22,
  compactDisplay: 23,
  title: 24,
  displaySmall: 25,
  display: 26,
  displayMedium: 28,
  heroSmall: 30,
  bigTitle: 32,
  hero: 36,
  heroLarge: 40,
} as const;
export const typeWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  heavy: '900',
} as const;

export const typography = {
  // The atlas field-note hierarchy. In Hebrew keep natural tracking and use
  // the installed Plex weights; never compress a long station or destination.
  atlasDecision: { fontSize: typeSize.bigTitle, fontWeight: typeWeight.bold, color: palette.atlasInk },
  atlasSubhead: { fontSize: typeSize.title, fontWeight: typeWeight.bold, color: palette.atlasInk },
  atlasKicker: { fontSize: typeSize.hint, fontWeight: typeWeight.bold, color: palette.atlasMuted },
  atlasBody: { fontSize: typeSize.body, lineHeight: 23, fontWeight: typeWeight.regular, color: palette.atlasMuted },
  atlasFact: { fontSize: typeSize.cardTitle, fontWeight: typeWeight.semibold, color: palette.atlasInk },
  bigTitle: { fontSize: typeSize.bigTitle, fontWeight: typeWeight.extrabold, color: palette.ink },
  title: { fontSize: typeSize.title, fontWeight: typeWeight.extrabold, color: palette.ink },
  sectionTitle: { fontSize: typeSize.sectionTitle, fontWeight: typeWeight.bold, color: palette.ink },
  cardTitle: { fontSize: typeSize.cardTitle, fontWeight: typeWeight.bold, color: palette.ink },
  body: { fontSize: typeSize.body, lineHeight: 22, fontWeight: typeWeight.semibold, color: palette.ink },
  description: { fontSize: typeSize.description, color: palette.inkMuted },
  hint: { fontSize: typeSize.hint, color: palette.inkSubtle },
  eyebrow: { fontSize: typeSize.eyebrow, fontWeight: typeWeight.bold, letterSpacing: 0.7, color: palette.inkSubtle },
  buttonLabel: { fontSize: typeSize.cardTitle, fontWeight: typeWeight.bold, color: palette.surface },
} satisfies Record<string, TextStyle>;

export const fontSources = {
  Inter400: require('../../assets/fonts/Inter400.ttf'),
  Inter500: require('../../assets/fonts/Inter500.ttf'),
  Inter600: require('../../assets/fonts/Inter600.ttf'),
  Inter700: require('../../assets/fonts/Inter700.ttf'),
  Inter800: require('../../assets/fonts/Inter800.ttf'),
  Inter900: require('../../assets/fonts/Inter900.ttf'),
  IBMPlexSansHebrew400: require('../../assets/fonts/IBMPlexSansHebrew400.ttf'),
  IBMPlexSansHebrew500: require('../../assets/fonts/IBMPlexSansHebrew500.ttf'),
  IBMPlexSansHebrew600: require('../../assets/fonts/IBMPlexSansHebrew600.ttf'),
  IBMPlexSansHebrew700: require('../../assets/fonts/IBMPlexSansHebrew700.ttf'),
} as const;

const hebrewCharacter = /[\u0590-\u05ff\ufb1d-\ufb4f]/;
const hebrewRun = new RegExp(`(${hebrewCharacter.source}+(?:[ \\t]+${hebrewCharacter.source}+)*)`, 'g');
export const hasHebrew = (text: string) => hebrewCharacter.test(text);
export const splitHebrewRuns = (text: string) => text.split(hebrewRun);
export function faceFor(hebrew: boolean, weight: TextStyle['fontWeight'] = 'normal'): TextStyle {
  const numeric = weight === 'bold' ? 700 : Number(weight) || 400;
  const mapped = Math.min(hebrew ? 700 : 900, Math.max(400, Math.round(numeric / 100) * 100));
  return { fontFamily: (hebrew ? 'IBMPlexSansHebrew' : 'Inter') + mapped, fontWeight: 'normal' };
}
