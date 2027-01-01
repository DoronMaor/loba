import { createContext, useContext } from 'react';
import type { ViewStyle } from 'react-native';
import palette from '../../palette.json';
import { createTypography } from './typography';

// Neutral surfaces dominate. Green highlights actions, blue and red identify services.
const { darkMode, ...lightPalette } = palette;

function createColors(tokens: typeof lightPalette, dark = false) {
  return {
    ...tokens,
    // Match the solid dot in assets/branding/android-icon-foreground.png.
    accentBright: palette.brandGreen,
    locationHalo: `${palette.brandGreen}26`,
    halo: `${palette.brandGreen}40`,
    white: palette.surface,
    darkElevated: palette.ink,
    selectionSurface: dark ? tokens.ink : palette.dark,
    selectionInk: dark ? palette.dark : palette.surface,
    transit: { bus: tokens.mapBus, train: tokens.mapTrain, lightRail: tokens.mapRail },
  } as const;
}

export const colors = createColors(lightPalette);

export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const spacing = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
} as const;

// Fold Atlas roles are scoped to editorial/decision surfaces. A line color, a
// selected control, a live observation, and a primary action are different jobs.
function createAtlas(tokens: typeof lightPalette, onAction: string) {
  return {
    paper: tokens.atlasPaper, ink: tokens.atlasInk, muted: tokens.atlasMuted,
    rule: tokens.atlasRule, soft: tokens.atlasSoft, action: tokens.atlasAction,
    onAction, warning: tokens.atlasWarning,
    warningSurface: tokens.atlasWarningSurface, warningRule: tokens.atlasWarningRule,
    gutter: spacing.lg, sectionGap: spacing.xl, rowGap: spacing.sm, radius: 12, touch: 48,
  } as const;
}

export const atlas = createAtlas(lightPalette, palette.surface);

export { typography, typeSize, typeWeight } from './typography';

function createButtons(colors: ReturnType<typeof createColors>) {
  return {
    primary: {
      minHeight: 50,
      borderRadius: radii.xl,
      backgroundColor: colors.darkElevated,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
    },
    secondary: {
      minHeight: 44,
      borderRadius: radii.lg,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
    },
    iconCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.glassSurface,
      borderWidth: 1,
      borderColor: colors.glassBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
  } satisfies Record<string, ViewStyle>;
}

const darkPalette = { ...lightPalette, ...darkMode };
const darkColors = createColors(darkPalette, true);
export const buttons = createButtons(colors);

export const themes = {
  light: { colors, atlas, buttons, typography: createTypography(lightPalette) },
  dark: {
    colors: darkColors,
    atlas: createAtlas(darkPalette, palette.dark),
    buttons: createButtons(darkColors),
    typography: createTypography(darkPalette),
  },
};

export type AppColorScheme = keyof typeof themes;
type AppTheme = typeof themes.light;

export const AppColorSchemeContext = createContext<AppColorScheme>('light');

export function useTheme() {
  return themes[useContext(AppColorSchemeContext)];
}

export function themedStyles<T>(createStyles: (theme: AppTheme) => T) {
  const styles = { light: createStyles(themes.light), dark: createStyles(themes.dark) };
  return function useStyles() {
    return styles[useContext(AppColorSchemeContext)];
  };
}
