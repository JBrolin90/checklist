import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  t,
  userHasRole,
  type CustomerDto,
  type SupportedLocale,
  type UserDto,
  type UserRole,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { RoleSelector } from './RoleSelector';
import { RoleBadge } from './StatusBadge';

export interface UsersRolesListCardProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  users: UserDto[];
  customers: CustomerDto[];
  allowSysAdmin: boolean;
  onUpdated: () => void;
}

/**
 * Displays team members with all assigned role badges and allows inline multi-role editing.
 */
export function UsersRolesListCard({
  api,
  locale,
  users,
  customers,
  allowSysAdmin,
  onUpdated,
}: UsersRolesListCardProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editRoles, setEditRoles] = useState<UserRole[]>([]);
  const [editCustomerId, setEditCustomerId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startEditing = (u: UserDto) => {
    const current = u.roles?.length ? u.roles : [u.role];
    setEditingUserId(u.id);
    setEditRoles(current);
    setEditCustomerId(u.customerId ?? customers[0]?.id ?? '');
    setError(null);
  };

  const handleSave = async (u: UserDto) => {
    if (editRoles.length === 0) {
      setError(t(locale, 'users.selectAtLeastOneRole'));
      return;
    }
    const needsCustomer = editRoles.includes('customer');
    const targetCustomerId = editCustomerId || u.customerId || customers[0]?.id || '';
    if (needsCustomer && !targetCustomerId) {
      setError(t(locale, 'common.empty'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.updateUserRoles(u.id, {
        roles: editRoles,
        customerId: needsCustomer ? targetCustomerId : null,
      });
      setEditingUserId(null);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, cardStyle]}>
      <Text style={styles.cardTitle}>{t(locale, 'users.roles')}</Text>
      {users.length === 0 ? (
        <Text style={styles.muted}>{t(locale, 'common.empty')}</Text>
      ) : (
        users.map((u) => {
          const uRoles = u.roles?.length ? u.roles : [u.role];
          const isEditing = editingUserId === u.id;
          const canEdit = allowSysAdmin || !userHasRole(u, 'sys_admin');
          const activeCustomerId = editCustomerId || u.customerId || customers[0]?.id || '';

          return (
            <View key={u.id} style={styles.userRow}>
              <View style={styles.userHeader}>
                <View style={styles.identityBlock}>
                  <Text style={styles.userName}>{u.displayName}</Text>
                  <Text style={styles.username}>
                    @{u.username}
                    {!u.isActive ? ` (${t(locale, 'status.inactive')})` : ''}
                  </Text>
                </View>
                {canEdit && !isEditing ? (
                  <Pressable
                    onPress={() => startEditing(u)}
                    style={[styles.editBtn, { minHeight: tokens.minTouchTarget }]}
                  >
                    <Text style={styles.editBtnText}>{t(locale, 'users.editRoles')}</Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.badgesRow}>
                {uRoles.map((r) => (
                  <RoleBadge key={r} role={r} locale={locale} />
                ))}
              </View>

              {isEditing ? (
                <View style={styles.editorBox}>
                  <RoleSelector
                    locale={locale}
                    selectedRoles={editRoles}
                    onChange={setEditRoles}
                    allowSysAdmin={allowSysAdmin}
                    disabled={saving}
                  />
                  {editRoles.includes('customer') && customers.length > 0 ? (
                    <View style={styles.customerGrid}>
                      {customers.map((c) => {
                        const chosen = c.id === activeCustomerId;
                        return (
                          <Pressable
                            key={c.id}
                            onPress={() => setEditCustomerId(c.id)}
                            style={[styles.customerChip, chosen ? styles.customerChipActive : null]}
                          >
                            <Text style={[styles.customerChipText, chosen ? styles.customerChipTextActive : null]}>
                              {c.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                  {error ? <Text style={styles.errorText}>{error}</Text> : null}
                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => void handleSave(u)}
                      disabled={saving || editRoles.length === 0}
                      style={[styles.saveBtn, { minHeight: tokens.minTouchTarget }]}
                    >
                      <Text style={styles.saveBtnText}>{t(locale, 'users.saveRoles')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setEditingUserId(null)}
                      disabled={saving}
                      style={[styles.cancelBtn, { minHeight: tokens.minTouchTarget }]}
                    >
                      <Text style={styles.cancelBtnText}>{t(locale, 'common.cancel')}</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[4], gap: spacing[3] },
  cardTitle: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  muted: { fontSize: typography.scale.sm.fontSize, color: colors.text.muted },
  userRow: { borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: spacing[3], gap: spacing[2] },
  userHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] },
  identityBlock: { flex: 1 },
  userName: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  username: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  editBtn: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    justifyContent: 'center',
  },
  editBtnText: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  editorBox: { backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, padding: spacing[3], gap: spacing[2] },
  customerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  customerChip: {
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.surface.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
  },
  customerChipActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primarySoft },
  customerChipText: { color: colors.text.primary, fontSize: typography.scale.xs.fontSize },
  customerChipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  errorText: { color: colors.status.danger.fg, fontSize: typography.scale.xs.fontSize },
  actionRow: { flexDirection: 'row', gap: spacing[2] },
  saveBtn: { flex: 1, backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  saveBtnText: { color: colors.text.inverse, fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold },
  cancelBtn: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    justifyContent: 'center',
  },
  cancelBtnText: { color: colors.text.primary, fontSize: typography.scale.xs.fontSize },
});
