import type { ViewStyle } from 'react-native';

import palette from '../../palette.json';

// Neutral surfaces dominate. Green highlights actions, blue and red identify services.
export const colors = {
  ...palette,
  // Match the solid dot in assets/branding/android-icon-foreground.png.
  accentBright: palette.brandGreen,
  locationHalo: `${palette.brandGreen}26`,
  halo: `${palette.brandGreen}40`,
  white: palette.surface,
  darkElevated: palette.ink,
} as const;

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
export const atlas = {
  paper: palette.atlasPaper, ink: palette.atlasInk, muted: palette.atlasMuted,
  rule: palette.atlasRule, soft: palette.atlasSoft, action: palette.atlasAction,
  onAction: palette.surface, warning: palette.atlasWarning,
  warningSurface: palette.atlasWarningSurface, warningRule: palette.atlasWarningRule,
  gutter: spacing.lg, sectionGap: spacing.xl, rowGap: spacing.sm, radius: 12, touch: 48,
} as const;

export { typography, typeSize, typeWeight } from './typography';

export const buttons = {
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
