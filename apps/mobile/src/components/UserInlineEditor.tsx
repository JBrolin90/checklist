import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  t,
  type CustomerDto,
  type EmployeeRecordDto,
  type SupportedLocale,
  type UserDto,
  type UserRole,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { RoleSelector } from './RoleSelector';

export interface UserInlineEditorProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  user: UserDto;
  allUsers: UserDto[];
  customers: CustomerDto[];
  employeeRecords: EmployeeRecordDto[];
  allowSysAdmin: boolean;
  isSelf: boolean;
  onDone: () => void;
  onCancel: () => void;
}

export function UserInlineEditor({
  api,
  locale,
  user,
  allUsers,
  customers,
  employeeRecords,
  allowSysAdmin,
  isSelf,
  onDone,
  onCancel,
}: UserInlineEditorProps) {
  const { tokens } = usePlatformTheme();
  const [roles, setRoles] = useState<UserRole[]>(user.roles?.length ? user.roles : [user.role]);
  const [customerId, setCustomerId] = useState(user.customerId ?? '');
  const [employeeId, setEmployeeId] = useState(user.employeeId ?? '');
  const [custQuery, setCustQuery] = useState('');
  const [isActive, setIsActive] = useState(user.isActive);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pwSaved, setPwSaved] = useState(false);

  const takenEmpIds = useMemo(
    () => new Set(allUsers.filter((u) => u.id !== user.id && u.employeeId).map((u) => u.employeeId!)),
    [allUsers, user.id],
  );
  const availableEmployees = useMemo(
    () => employeeRecords.filter((e) => !takenEmpIds.has(e.id)),
    [employeeRecords, takenEmpIds],
  );
  const filteredCustomers = useMemo(() => {
    const q = custQuery.trim().toLowerCase();
    return customers
      .filter((c) => c.id === customerId || !q || c.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [customers, customerId, custQuery]);

  const handleSave = async () => {
    if (roles.length === 0) {
      setError(t(locale, 'users.selectAtLeastOneRole'));
      return;
    }
    if (roles.includes('customer') && !customerId) {
      setError(t(locale, 'common.empty'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.updateUserRoles(user.id, {
        roles,
        customerId: roles.includes('customer') ? customerId : null,
      });
      if ((employeeId || null) !== (user.employeeId ?? null) || (roles.includes('customer') ? customerId : null) !== user.customerId) {
        await api.updateUserLinks(user.id, {
          customerId: roles.includes('customer') ? customerId : null,
          employeeId: employeeId || null,
        });
      }
      if (isActive !== user.isActive) {
        await api.updateUser(user.id, { isActive });
      }
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async () => {
    if (newPassword.length < 8) {
      setError(t(locale, 'users.passwordMinHint'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t(locale, 'users.passwordMismatch'));
      return;
    }
    setSaving(true);
    setError(null);
    setPwSaved(false);
    try {
      await api.setUserPassword(user.id, { newPassword });
      setNewPassword('');
      setConfirmPassword('');
      setPwSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.deleteUser(user.id);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.editorBox}>
      <RoleSelector locale={locale} selectedRoles={roles} onChange={setRoles} allowSysAdmin={allowSysAdmin} disabled={saving} />

      <Pressable onPress={() => setIsActive((v) => !v)} disabled={saving || isSelf} style={[styles.chip, isActive && styles.chipActive]}>
        <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
          {t(locale, isActive ? 'status.active' : 'status.inactive')}
        </Text>
      </Pressable>

      {roles.includes('customer') ? (
        <View style={styles.section}>
          <Text style={styles.subLabel}>{t(locale, 'role.customer')}</Text>
          <TextInput style={styles.input} placeholder={t(locale, 'customer.searchPlaceholder')} placeholderTextColor={colors.text.muted} value={custQuery} onChangeText={setCustQuery} />
          <View style={styles.chipRow}>
            {filteredCustomers.map((c) => (
              <Pressable key={c.id} onPress={() => setCustomerId(c.id)} style={[styles.chip, c.id === customerId && styles.chipActive]}>
                <Text style={[styles.chipText, c.id === customerId && styles.chipTextActive]}>{c.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {availableEmployees.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.subLabel}>{t(locale, 'employee.linkedUser')}</Text>
          <View style={styles.chipRow}>
            <Pressable onPress={() => setEmployeeId('')} style={[styles.chip, !employeeId && styles.chipActive]}>
              <Text style={[styles.chipText, !employeeId && styles.chipTextActive]}>{t(locale, 'employee.none')}</Text>
            </Pressable>
            {availableEmployees.slice(0, 8).map((emp) => (
              <Pressable key={emp.id} onPress={() => setEmployeeId(emp.id)} style={[styles.chip, emp.id === employeeId && styles.chipActive]}>
                <Text style={[styles.chipText, emp.id === employeeId && styles.chipTextActive]}>{emp.displayName}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.subLabel}>{t(locale, 'users.passwordSection')}</Text>
        <TextInput style={styles.input} placeholder={t(locale, 'users.newPassword')} placeholderTextColor={colors.text.muted} secureTextEntry value={newPassword} onChangeText={setNewPassword} />
        <TextInput style={styles.input} placeholder={t(locale, 'users.confirmPassword')} placeholderTextColor={colors.text.muted} secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} />
        {pwSaved ? <Text style={styles.okText}>{t(locale, 'users.passwordUpdated')}</Text> : null}
        <Pressable onPress={() => void handlePasswordChange()} disabled={saving || !newPassword} style={[styles.secondaryBtn, { minHeight: tokens.minTouchTarget }]}>
          <Text style={styles.secondaryBtnText}>{t(locale, 'users.changePassword')}</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.actionRow}>
        <Pressable onPress={() => void handleSave()} disabled={saving} style={[styles.saveBtn, { minHeight: tokens.minTouchTarget }]}>
          <Text style={styles.saveBtnText}>{t(locale, 'users.saveRoles')}</Text>
        </Pressable>
        <Pressable onPress={onCancel} disabled={saving} style={[styles.cancelBtn, { minHeight: tokens.minTouchTarget }]}>
          <Text style={styles.cancelBtnText}>{t(locale, 'common.cancel')}</Text>
        </Pressable>
      </View>

      {!isSelf ? (
        confirmDelete ? (
          <View style={styles.actionRow}>
            <Pressable onPress={() => void handleDelete()} disabled={saving} style={[styles.dangerBtn, { minHeight: tokens.minTouchTarget }]}>
              <Text style={styles.saveBtnText}>{t(locale, 'common.confirm')}</Text>
            </Pressable>
            <Pressable onPress={() => setConfirmDelete(false)} disabled={saving} style={[styles.cancelBtn, { minHeight: tokens.minTouchTarget }]}>
              <Text style={styles.cancelBtnText}>{t(locale, 'common.cancel')}</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => setConfirmDelete(true)} style={styles.deleteLink}>
            <Text style={styles.errorText}>{t(locale, 'common.delete')}</Text>
          </Pressable>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  editorBox: { backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, padding: spacing[3], gap: spacing[2] },
  section: { gap: spacing[1] },
  subLabel: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary },
  input: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[2], paddingVertical: spacing[1], color: colors.text.primary, backgroundColor: colors.surface.surface, fontSize: typography.scale.xs.fontSize },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  chip: { borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surface, borderRadius: radii.md, paddingHorizontal: spacing[2], paddingVertical: spacing[1], alignSelf: 'flex-start' },
  chipActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primarySoft },
  chipText: { color: colors.text.primary, fontSize: typography.scale.xs.fontSize },
  chipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  errorText: { color: colors.status.danger.fg, fontSize: typography.scale.xs.fontSize },
  okText: { color: colors.status.completed.fg, fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold },
  actionRow: { flexDirection: 'row', gap: spacing[2] },
  saveBtn: { flex: 1, backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  dangerBtn: { flex: 1, backgroundColor: colors.status.danger.solid, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  saveBtnText: { color: colors.text.inverse, fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold },
  secondaryBtn: { borderWidth: 1, borderColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surface.surface },
  secondaryBtnText: { color: colors.accent.primary, fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold },
  cancelBtn: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[3], justifyContent: 'center' },
  cancelBtnText: { color: colors.text.primary, fontSize: typography.scale.xs.fontSize },
  deleteLink: { alignSelf: 'flex-end', paddingVertical: spacing[1] },
});
