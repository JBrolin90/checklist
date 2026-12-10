import { useMemo } from 'react';
import { Platform, type ViewStyle } from 'react-native';
import { getMobilePlatformTokens, type MobilePlatformTokens } from '@checklist/ui-design';

export function usePlatformTheme(): {
  tokens: MobilePlatformTokens;
  cardStyle: ViewStyle;
} {
  return useMemo(() => {
    const tokens = getMobilePlatformTokens(Platform.OS === 'ios' ? 'ios' : 'android');
    const cardStyle: ViewStyle = {
      backgroundColor: tokens.card.backgroundColor,
      borderColor: tokens.card.borderColor,
      borderWidth: tokens.card.borderWidth,
      borderRadius: tokens.card.borderRadius,
      elevation: tokens.card.elevation,
      shadowColor: tokens.card.shadowColor,
      shadowOpacity: tokens.card.shadowOpacity,
      shadowRadius: tokens.card.shadowRadius,
      shadowOffset: { width: 0, height: tokens.card.shadowOffsetY },
    };
    return { tokens, cardStyle };
  }, []);
}
