/**
 * Cross-platform typography scale and native system font stacks.
 * Uses native OS typefaces (SF Pro on iOS, Roboto on Android, system-ui on Web)
 * for zero font-loading latency and authentic platform feel.
 */

export type FontSizeKey = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
export type FontWeightKey = 'regular' | 'medium' | 'semibold' | 'bold';

export interface TypeScaleEntry {
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly letterSpacing: number;
}

export const fontFamilies = {
  web: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Helvetica Neue', system-ui, sans-serif",
  ios: 'System',
  android: 'Roboto',
  mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
} as const;

export const fontWeights: Readonly<Record<FontWeightKey, '400' | '500' | '600' | '700'>> = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const typeScale: Readonly<Record<FontSizeKey, TypeScaleEntry>> = {
  xs: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
  },
  sm: {
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  md: {
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0,
  },
  lg: {
    fontSize: 18,
    lineHeight: 26,
    letterSpacing: -0.1,
  },
  xl: {
    fontSize: 22,
    lineHeight: 30,
    letterSpacing: -0.2,
  },
  '2xl': {
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.4,
  },
} as const;

export const typography = {
  fontFamilies,
  fontWeights,
  scale: typeScale,
} as const;

export type TypographyTokens = typeof typography;
