import type { TextStyle, ViewStyle } from 'react-native';

export const colors = {
  bg: '#f7f6f5',
  bgNeutral: '#f9f9f9',
  surface: '#ffffff',
  surfaceMuted: '#edf0ec',
  surfaceSoft: '#ececec',
  mapBg: '#f2f3f5',
  dark: '#151716',
  darkElevated: '#202020',
  ink: '#202020',
  inkStrong: '#131614',
  inkMuted: '#59655c',
  inkSubtle: '#616561',
  white: '#ffffff',
  green: '#176a41',
  greenAccent: '#118342',
  greenSoft: '#e0eee3',
  greenBright: '#62d574',
  blue: '#3566ae',
  rail: '#ad2847',
  amber: '#925800',
  border: '#e3e5e2',
  borderSoft: '#d7ded7',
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

export const typography = {
  bigTitle: { fontSize: 32, fontWeight: '800', color: colors.ink },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  sectionTitle: { fontSize: 19, fontWeight: '700', color: colors.ink },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, fontWeight: '600', color: colors.ink },
  description: { fontSize: 14, color: colors.inkMuted },
  hint: { fontSize: 12, color: colors.inkSubtle },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7, color: colors.inkSubtle },
  buttonLabel: { fontSize: 16, fontWeight: '700', color: colors.white },
} satisfies Record<string, TextStyle>;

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
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
} satisfies Record<string, ViewStyle>;
