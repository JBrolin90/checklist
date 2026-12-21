import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  t,
  userHasRole,
  type CustomerDto,
  type EmployeeRecordDto,
  type SupportedLocale,
  type UserDto,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { RoleBadge } from './StatusBadge';
import { UserInlineEditor } from './UserInlineEditor';

export interface UsersRolesListCardProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  users: UserDto[];
  customers: CustomerDto[];
  employeeRecords: EmployeeRecordDto[];
  currentUserId: string;
  allowSysAdmin: boolean;
  onUpdated: () => void;
}

export function UsersRolesListCard({
  api,
  locale,
  users,
  customers,
  employeeRecords,
  currentUserId,
  allowSysAdmin,
  onUpdated,
}: UsersRolesListCardProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [editingUserId, setEditingUserId] = useState<string | null>(null);

  const custById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const empById = useMemo(() => new Map(employeeRecords.map((e) => [e.id, e])), [employeeRecords]);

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
          const linkedCust = u.customerId ? custById.get(u.customerId)?.name : null;
          const linkedEmp = u.employeeId ? empById.get(u.employeeId)?.displayName : null;
          const statusLabel = !u.isActive
            ? t(locale, 'status.inactive')
            : u.activatedAt
              ? t(locale, 'invite.activated')
              : t(locale, 'invite.pendingActivation');

          return (
            <View key={u.id} style={styles.userRow}>
              <View style={styles.userHeader}>
                <View style={styles.identityBlock}>
                  <Text style={styles.userName}>{u.displayName}</Text>
                  <Text style={styles.username}>
                    {u.username} · {statusLabel}
                  </Text>
                  {linkedCust || linkedEmp ? (
                    <Text style={styles.connectedText}>
                      {[linkedEmp ? `${t(locale, 'role.employee')}: ${linkedEmp}` : '', linkedCust ? `${t(locale, 'role.customer')}: ${linkedCust}` : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  ) : null}
                </View>
                {canEdit && !isEditing ? (
                  <Pressable
                    onPress={() => setEditingUserId(u.id)}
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
                <UserInlineEditor
                  api={api}
                  locale={locale}
                  user={u}
                  allUsers={users}
                  customers={customers}
                  employeeRecords={employeeRecords}
                  allowSysAdmin={allowSysAdmin}
                  isSelf={u.id === currentUserId}
                  onDone={() => {
                    setEditingUserId(null);
                    onUpdated();
                  }}
                  onCancel={() => setEditingUserId(null)}
                />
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
  identityBlock: { flex: 1, gap: 2 },
  userName: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  username: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  connectedText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  editBtn: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    justifyContent: 'center',
  },
  editBtnText: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
});
