import { colors, type ColorTokens } from '../tokens/colors.js';
import { elevation, radii, spacing, touchTargets } from '../tokens/layout.js';
import { fontFamilies, typography, type TypographyTokens } from '../tokens/typography.js';

export type MobilePlatform = 'ios' | 'android';

export interface MobileCardSurfaceRules {
  readonly backgroundColor: string;
  readonly borderColor: string;
  readonly borderWidth: number;
  readonly borderRadius: number;
  readonly elevation: number;
  readonly shadowColor: string;
  readonly shadowOpacity: number;
  readonly shadowRadius: number;
  readonly shadowOffsetY: number;
}

export interface MobilePlatformTokens {
  readonly platform: MobilePlatform;
  readonly fontFamily: string;
  readonly headerHeight: number;
  readonly headerTitleAlign: 'center' | 'left';
  readonly tabBarHeight: number;
  readonly minTouchTarget: number;
  readonly checklistRowMinHeight: number;
  readonly screenHorizontalPadding: number;
  readonly sectionGap: number;
  readonly hairlineWidth: number;
  readonly card: MobileCardSurfaceRules;
  readonly colors: ColorTokens;
  readonly typography: TypographyTokens;
  readonly spacing: typeof spacing;
  readonly radii: typeof radii;
}

const IOS_TOKENS: MobilePlatformTokens = {
  platform: 'ios',
  fontFamily: fontFamilies.ios,
  headerHeight: 44,
  headerTitleAlign: 'center',
  tabBarHeight: 49,
  minTouchTarget: touchTargets.iosMin,
  checklistRowMinHeight: touchTargets.checklistRowMinHeight,
  screenHorizontalPadding: spacing[4],
  sectionGap: spacing[4],
  hairlineWidth: 0.5,
  card: {
    backgroundColor: colors.surface.surface,
    borderColor: colors.border.subtle,
    borderWidth: 1,
    borderRadius: radii.lg,
    elevation: 0,
    shadowColor: '#0F172A',
    shadowOpacity: elevation.sm.iosShadowOpacity,
    shadowRadius: elevation.sm.iosShadowRadius,
    shadowOffsetY: elevation.sm.iosShadowOffsetY,
  },
  colors,
  typography,
  spacing,
  radii,
};

const ANDROID_TOKENS: MobilePlatformTokens = {
  platform: 'android',
  fontFamily: fontFamilies.android,
  headerHeight: 56,
  headerTitleAlign: 'left',
  tabBarHeight: 64,
  minTouchTarget: touchTargets.androidMin,
  checklistRowMinHeight: touchTargets.checklistRowMinHeight,
  screenHorizontalPadding: spacing[4],
  sectionGap: spacing[3],
  hairlineWidth: 1,
  card: {
    backgroundColor: colors.surface.surface,
    borderColor: colors.border.subtle,
    borderWidth: 1,
    borderRadius: radii.md,
    elevation: elevation.sm.androidElevation,
    shadowColor: '#0F172A',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffsetY: 0,
  },
  colors,
  typography,
  spacing,
  radii,
};

/**
 * Returns platform-adaptive visual and layout tokens so Expo React Native screens
 * feel authentically native on both iOS (HIG) and Android (Material 3).
 */
export function getMobilePlatformTokens(platform: MobilePlatform): MobilePlatformTokens {
  return platform === 'ios' ? IOS_TOKENS : ANDROID_TOKENS;
}
