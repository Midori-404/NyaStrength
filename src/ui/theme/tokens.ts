/**
 * NyaStrength design tokens. Dark-first; one accent colour.
 * Components must reference these tokens, never raw values.
 */
import type { TextStyle } from 'react-native';

export const colors = {
  bg: '#0B0B0D',
  surface: '#151518',
  surface2: '#1E1E23',
  border: '#2A2A31',
  text: '#F4F4F5',
  textSecondary: '#A1A1AA',
  /** Dimmest text; still ≥ 4.5:1 on every background (see contrast.test.ts). */
  textTertiary: '#8A8A94',
  accent: '#C8F04A',
  onAccent: '#0B0B0D',
  /** Accent at ~12% for completed-set rows and selected chips. */
  accentMuted: 'rgba(200, 240, 74, 0.12)',
  danger: '#FF5A5F',
  dangerMuted: 'rgba(255, 90, 95, 0.12)',
  warning: '#FFB020',
  /** Reserved exclusively for personal-record badges. */
  prGold: '#F2C14E',
  overlay: 'rgba(0, 0, 0, 0.6)',
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

/** Minimum touch target (dp) and set-row height. */
export const touch = {
  min: 48,
  setRow: 52,
} as const;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

type Variant = Pick<TextStyle, 'fontSize' | 'lineHeight' | 'fontFamily' | 'letterSpacing'>;

export const typography = {
  caption: { fontSize: 12, lineHeight: 16, fontFamily: fonts.medium },
  bodySmall: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular },
  body: { fontSize: 16, lineHeight: 22, fontFamily: fonts.regular },
  label: { fontSize: 14, lineHeight: 20, fontFamily: fonts.semibold },
  title: { fontSize: 18, lineHeight: 24, fontFamily: fonts.semibold },
  heading: { fontSize: 22, lineHeight: 28, fontFamily: fonts.bold, letterSpacing: -0.2 },
  display: { fontSize: 28, lineHeight: 34, fontFamily: fonts.bold, letterSpacing: -0.4 },
  stat: { fontSize: 40, lineHeight: 46, fontFamily: fonts.bold, letterSpacing: -0.8 },
  timer: { fontSize: 56, lineHeight: 62, fontFamily: fonts.bold, letterSpacing: -1 },
} as const satisfies Record<string, Variant>;

export type TypographyVariant = keyof typeof typography;

export const motion = {
  fast: 150,
  normal: 200,
} as const;

export const theme = { colors, spacing, radius, touch, fonts, typography, motion } as const;
export type Theme = typeof theme;
