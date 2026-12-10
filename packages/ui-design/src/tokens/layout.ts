/**
 * Layout, 4px spacing scale, border radii, field-friendly touch targets,
 * elevation tokens, and responsive web breakpoints.
 */

export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export type SpacingKey = keyof typeof spacing;

export const radii = {
  none: 0,
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  full: 9999,
} as const;

export type RadiusKey = keyof typeof radii;

/**
 * Minimum interactive target dimensions (in logical px/pt/dp)
 * so field staff wearing gloves or on the move can tap reliably.
 */
export const touchTargets = {
  webMin: 44,
  iosMin: 44,
  androidMin: 48,
  checklistRowMinHeight: 56,
} as const;

export interface ElevationToken {
  readonly webShadow: string;
  readonly androidElevation: number;
  readonly iosShadowOpacity: number;
  readonly iosShadowRadius: number;
  readonly iosShadowOffsetY: number;
}

export const elevation: Readonly<Record<'none' | 'sm' | 'md' | 'lg', ElevationToken>> = {
  none: {
    webShadow: 'none',
    androidElevation: 0,
    iosShadowOpacity: 0,
    iosShadowRadius: 0,
    iosShadowOffsetY: 0,
  },
  sm: {
    webShadow: '0 1px 2px 0 rgba(15, 23, 42, 0.06)',
    androidElevation: 1,
    iosShadowOpacity: 0.05,
    iosShadowRadius: 3,
    iosShadowOffsetY: 1,
  },
  md: {
    webShadow: '0 4px 12px -2px rgba(15, 23, 42, 0.08), 0 2px 4px -2px rgba(15, 23, 42, 0.04)',
    androidElevation: 3,
    iosShadowOpacity: 0.08,
    iosShadowRadius: 8,
    iosShadowOffsetY: 3,
  },
  lg: {
    webShadow: '0 12px 24px -4px rgba(15, 23, 42, 0.12), 0 4px 8px -4px rgba(15, 23, 42, 0.06)',
    androidElevation: 6,
    iosShadowOpacity: 0.12,
    iosShadowRadius: 16,
    iosShadowOffsetY: 6,
  },
} as const;

export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const;

export const containerWidths = {
  narrow: 560,
  standard: 960,
  wide: 1200,
} as const;

export const layout = {
  spacing,
  radii,
  touchTargets,
  elevation,
  breakpoints,
  containerWidths,
} as const;

export type LayoutTokens = typeof layout;
