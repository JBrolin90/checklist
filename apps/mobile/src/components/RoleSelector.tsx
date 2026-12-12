import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, type SupportedLocale, type TranslationKey, type UserRole } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';

const BASE_ROLES: readonly UserRole[] = ['employee', 'customer', 'ops_lead'];
const ALL_ROLES: readonly UserRole[] = ['employee', 'customer', 'ops_lead', 'sys_admin'];

const ROLE_LABEL_KEYS: Record<UserRole, TranslationKey> = {
  employee: 'role.employee',
  customer: 'role.customer',
  ops_lead: 'role.ops_lead',
  sys_admin: 'role.sys_admin',
};

export interface RoleSelectorProps {
  locale: SupportedLocale;
  selectedRoles: readonly UserRole[];
  onChange: (nextRoles: UserRole[]) => void;
  allowSysAdmin?: boolean;
  disabled?: boolean;
}

/**
 * Multi-select role chip widget for Android and iOS user invitation and editing forms.
 */
export function RoleSelector({
  locale,
  selectedRoles,
  onChange,
  allowSysAdmin = false,
  disabled = false,
}: RoleSelectorProps) {
  const { tokens } = usePlatformTheme();
  const availableRoles = allowSysAdmin ? ALL_ROLES : BASE_ROLES;

  const toggleRole = (role: UserRole) => {
    if (disabled) return;
    const isSelected = selectedRoles.includes(role);
    const next = isSelected
      ? selectedRoles.filter((item) => item !== role)
      : [...selectedRoles, role];
    onChange(next);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{t(locale, 'users.selectRoles')}</Text>
      <View style={styles.grid}>
        {availableRoles.map((role) => {
          const checked = selectedRoles.includes(role);
          return (
            <Pressable
              key={role}
              disabled={disabled}
              onPress={() => toggleRole(role)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked, disabled }}
              style={[
                styles.chip,
                { minHeight: tokens.minTouchTarget },
                checked ? styles.chipActive : null,
                disabled ? styles.chipDisabled : null,
              ]}
            >
              <Text style={[styles.chipText, checked ? styles.chipTextActive : null]}>
                {checked ? '✓ ' : ''}
                {t(locale, ROLE_LABEL_KEYS[role])}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {selectedRoles.length === 0 ? (
        <Text style={styles.warning}>{t(locale, 'users.selectAtLeastOneRole')}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing[1] },
  label: {
    color: colors.text.secondary,
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.semibold,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.surface.surfaceSubtle,
    borderRadius: radii.full,
    paddingHorizontal: spacing[3],
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipActive: {
    borderColor: colors.accent.primary,
    backgroundColor: colors.accent.primarySoft,
  },
  chipDisabled: { opacity: 0.6 },
  chipText: {
    color: colors.text.primary,
    fontSize: typography.scale.xs.fontSize,
    fontWeight: typography.fontWeights.semibold,
  },
  chipTextActive: { color: colors.accent.primary },
  warning: {
    color: colors.status.danger.fg,
    fontSize: typography.scale.xs.fontSize,
  },
});
