/**
 * BELL2BITE Shared Design Tokens (Platform-Neutral)
 * Consumed by both Mobile (React Native / Expo) and Web (Next.js / Tailwind).
 */

export const colors = {
  // Brand & Surfaces (Vibrant Campus Electric + Translucent Glass)
  brandPrimary: '#FF5A1F', // Electric Tangerine
  brandPrimaryPressed: '#D9440D',
  brandPrimarySoft: '#FFF0E8',
  brandSecondary: '#160B3B', // Deep Midnight Plum-Indigo
  brandSecondarySoft: '#EDE9FE',
  brandAccentLime: '#B6F542', // Electric Pistachio Lime
  brandAccentMango: '#FFB800', // Warm Golden Amber
  brandAccentBerry: '#FF3D7F', // Vivid Coral Berry
  glassDark: 'rgba(255, 255, 255, 0.14)',
  glassLight: 'rgba(255, 255, 255, 0.84)',
  glassBorder: 'rgba(255, 255, 255, 0.24)',

  // Backgrounds & Canvas
  canvas: '#FAF7F2', // Warm Cream
  surface: '#FFFFFF',
  surfaceSubtle: '#F3EFE7',
  surfaceElevated: '#FFFFFF',

  // Ink / Text
  inkPrimary: '#141A24',
  inkSecondary: '#4A5568',
  inkMuted: '#718096',
  inkInverse: '#FFFFFF',

  // Borders & Dividers
  borderSubtle: '#E7E1D6',
  borderStrong: '#CFC6B8',

  // Semantic Status
  success: '#1B8A5A',
  successSoft: '#E6F5EE',
  warning: '#C97A10',
  warningSoft: '#FEF4E2',
  danger: '#C62828',
  dangerSoft: '#FDECEC',
  info: '#1D6FA5',
  infoSoft: '#E7F3FB',
  neutral: '#5A6577',
  neutralSoft: '#EDF0F4',
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const radii = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 9999,
} as const;

export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const },
  h1: { fontSize: 24, lineHeight: 30, fontWeight: '700' as const },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const },
  h3: { fontSize: 17, lineHeight: 23, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  bodyMedium: { fontSize: 15, lineHeight: 22, fontWeight: '500' as const },
  bodySemibold: { fontSize: 15, lineHeight: 22, fontWeight: '600' as const },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  captionMedium: { fontSize: 13, lineHeight: 18, fontWeight: '500' as const },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const },
  micro: { fontSize: 11, lineHeight: 14, fontWeight: '600' as const },
} as const;

export const shadows = {
  card: {
    shadowColor: '#141A24',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  floating: {
    shadowColor: '#141A24',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 5,
  },
} as const;

export type ToneVariant = 'success' | 'warning' | 'danger' | 'info' | 'brand' | 'neutral';

export interface TonePalette {
  bg: string;
  fg: string;
  border: string;
}

export const tonePalettes: Record<ToneVariant, TonePalette> = {
  success: { bg: colors.successSoft, fg: colors.success, border: '#B9E4CF' },
  warning: { bg: colors.warningSoft, fg: colors.warning, border: '#F6D9A5' },
  danger: { bg: colors.dangerSoft, fg: colors.danger, border: '#F5BFC0' },
  info: { bg: colors.infoSoft, fg: colors.info, border: '#BAE0F5' },
  brand: { bg: colors.brandPrimarySoft, fg: colors.brandPrimary, border: '#F7C9B2' },
  neutral: { bg: colors.neutralSoft, fg: colors.neutral, border: colors.borderSubtle },
};

export const motion = {
  fastMs: 160,
  normalMs: 240,
  slowMs: 360,
  springDamping: 18,
  springStiffness: 180,
} as const;

export const designTokens = {
  colors,
  spacing,
  radii,
  typography,
  shadows,
  tonePalettes,
  motion,
} as const;
