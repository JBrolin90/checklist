import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SUPPORTED_LOCALES, t, type SupportedLocale, type UserRole } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import { RoleBadge } from './StatusBadge';

export interface NativeHeaderProps {
  title: string;
  locale: SupportedLocale;
  role?: UserRole;
  roles?: readonly UserRole[];
  onRolePress?: (role: UserRole) => void;
  onProfilePress?: () => void;
  onBack?: () => void;
  onLocaleChange: (next: SupportedLocale) => void;
  onSignOut?: () => void;
}

export function NativeHeader({
  title,
  locale,
  role,
  roles,
  onRolePress,
  onProfilePress,
  onBack,
  onLocaleChange,
  onSignOut,
}: NativeHeaderProps) {
  const insets = useSafeAreaInsets();
  const { tokens } = usePlatformTheme();
  const isCentered = tokens.headerTitleAlign === 'center';
  const displayRoles = roles && roles.length > 0 ? roles : role ? [role] : [];
  const renderRolePills = () =>
    displayRoles.length > 0 ? (
      <View style={styles.rolesRow}>
        {displayRoles.map((r) =>
          onRolePress && displayRoles.length > 1 ? (
            <Pressable
              key={r}
              onPress={() => onRolePress(r)}
              accessibilityRole="button"
            >
              <RoleBadge role={r} locale={locale} />
            </Pressable>
          ) : (
            <RoleBadge key={r} role={r} locale={locale} />
          ),
        )}
      </View>
    ) : null;

  const cycleLocale = () => {
    const idx = SUPPORTED_LOCALES.indexOf(locale);
    const next = SUPPORTED_LOCALES[(idx + 1) % SUPPORTED_LOCALES.length] ?? 'en';
    onLocaleChange(next);
  };

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingTop: Math.max(insets.top, spacing[2]),
          borderBottomWidth: tokens.hairlineWidth,
        },
      ]}
    >
      <View
        style={[
          styles.row,
          {
            minHeight: tokens.headerHeight,
            paddingHorizontal: tokens.screenHorizontalPadding,
          },
        ]}
      >
        <View style={styles.leftSlot}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              style={[styles.iconButton, { minHeight: tokens.minTouchTarget, minWidth: tokens.minTouchTarget }]}
            >
              <Text style={styles.backText}>← {t(locale, 'common.back')}</Text>
            </Pressable>
          ) : null}
          {!isCentered ? (
            <View style={styles.titleBlock}>
              <Text numberOfLines={1} style={[styles.title, { fontFamily: tokens.fontFamily }]}>
                {title}
              </Text>
              {renderRolePills()}
            </View>
          ) : null}
        </View>

        {isCentered ? (
          <View style={styles.centerSlot}>
            <Text numberOfLines={1} style={[styles.title, { fontFamily: tokens.fontFamily }]}>
              {title}
            </Text>
            {renderRolePills()}
          </View>
        ) : null}

        <View style={styles.rightSlot}>
          {onProfilePress ? (
            <Pressable
              onPress={onProfilePress}
              accessibilityRole="button"
              accessibilityLabel={t(locale, 'profile.myDetails')}
              style={[styles.profilePill, { minHeight: tokens.minTouchTarget }]}
            >
              <Text style={styles.langText}>{t(locale, 'profile.myDetails')}</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={cycleLocale}
            accessibilityRole="button"
            accessibilityLabel={t(locale, 'nav.language')}
            style={[styles.langPill, { minHeight: tokens.minTouchTarget }]}
          >
            <Text style={styles.langText}>{locale.toUpperCase()}</Text>
          </Pressable>
          {onSignOut ? (
            <Pressable
              onPress={onSignOut}
              accessibilityRole="button"
              style={[styles.signOutBtn, { minHeight: tokens.minTouchTarget }]}
            >
              <Text style={styles.signOutText}>{t(locale, 'auth.signOut')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: colors.surface.surface,
    borderBottomColor: colors.border.subtle,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing[2],
    gap: spacing[2],
  },
  leftSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: spacing[2],
  },
  centerSlot: {
    flex: 2,
    alignItems: 'center',
    gap: 2,
  },
  rightSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  rolesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1],
  },
  title: {
    fontSize: typography.scale.lg.fontSize,
    fontWeight: typography.fontWeights.bold,
    color: colors.text.primary,
  },
  iconButton: {
    justifyContent: 'center',
    paddingHorizontal: spacing[1],
  },
  backText: {
    color: colors.accent.primary,
    fontSize: typography.scale.sm.fontSize,
    fontWeight: typography.fontWeights.semibold,
  },
  langPill: {
    backgroundColor: colors.surface.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.full,
    paddingHorizontal: spacing[3],
    justifyContent: 'center',
  },
  profilePill: {
    backgroundColor: colors.accent.primaryMuted,
    borderWidth: 1,
    borderColor: colors.accent.primarySoft,
    borderRadius: radii.full,
    paddingHorizontal: spacing[2],
    justifyContent: 'center',
  },
  langText: {
    color: colors.text.primary,
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.bold,
  },
  signOutBtn: {
    justifyContent: 'center',
    paddingHorizontal: spacing[2],
  },
  signOutText: {
    color: colors.text.muted,
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.semibold,
  },
});
