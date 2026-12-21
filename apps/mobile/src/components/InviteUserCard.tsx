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
import { suggestUsername } from '../services/types';
import { RoleSelector } from './RoleSelector';

export interface InviteUserCardProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  customers: CustomerDto[];
  employeeRecords: EmployeeRecordDto[];
  users: UserDto[];
  allowSysAdmin: boolean;
  onInvited: () => void;
}

export function InviteUserCard({
  api,
  locale,
  customers,
  employeeRecords,
  users,
  allowSysAdmin,
  onInvited,
}: InviteUserCardProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [givenName, setGivenName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>(['employee']);
  const [customerId, setCustomerId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [custQuery, setCustQuery] = useState('');
  const [empQuery, setEmpQuery] = useState('');
  const [invitedOtp, setInvitedOtp] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const needsCustomer = selectedRoles.includes('customer');
  const wantsEmployee = selectedRoles.includes('employee');
  const linkedEmpIds = useMemo(() => new Set(users.map((u) => u.employeeId).filter(Boolean)), [users]);

  const matchingEmployees = useMemo(() => {
    const q = empQuery.trim().toLowerCase();
    return employeeRecords
      .filter((e) => e.isActive && !linkedEmpIds.has(e.id))
      .filter((e) => !q || `${e.displayName} ${e.email ?? ''}`.toLowerCase().includes(q))
      .slice(0, 8);
  }, [employeeRecords, linkedEmpIds, empQuery]);

  const matchingCustomers = useMemo(() => {
    const q = custQuery.trim().toLowerCase();
    return customers
      .filter((c) => c.status !== 'purged')
      .filter((c) => !q || `${c.name} ${c.email ?? ''}`.toLowerCase().includes(q))
      .slice(0, 8);
  }, [customers, custQuery]);

  const pickEmployee = (emp: EmployeeRecordDto) => {
    setEmployeeId(emp.id);
    setDisplayName(emp.displayName);
    setGivenName(emp.givenName ?? '');
    setFamilyName(emp.familyName ?? '');
    setEmail(emp.email ?? '');
    setPhone(emp.phone ?? '');
    setUsername(suggestUsername(emp.givenName, emp.familyName, emp.displayName));
  };

  const pickCustomer = (cust: CustomerDto) => {
    setCustomerId(cust.id);
    if (!displayName.trim()) {
      setDisplayName(cust.name);
      setGivenName(cust.givenName ?? '');
      setFamilyName(cust.familyName ?? '');
      setEmail(cust.email ?? '');
      setPhone(cust.phone ?? '');
      setUsername(suggestUsername(cust.givenName, cust.familyName, cust.name));
    }
  };

  const handleInvite = async () => {
    if (!username.trim() || !displayName.trim() || selectedRoles.length === 0) return;
    if (needsCustomer && !customerId) {
      setError(t(locale, 'common.empty'));
      return;
    }
    setSubmitting(true);
    setError(null);
    setInvitedOtp(null);
    try {
      const res = await api.inviteUser({
        username: username.trim(),
        displayName: displayName.trim(),
        givenName: givenName.trim() || null,
        familyName: familyName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        roles: selectedRoles,
        customerId: needsCustomer ? customerId : null,
        employeeId: wantsEmployee && employeeId ? employeeId : null,
        preferredLanguage: locale,
      });
      setInvitedOtp(res.otp);
      setUsername('');
      setDisplayName('');
      setGivenName('');
      setFamilyName('');
      setEmail('');
      setPhone('');
      setEmployeeId('');
      setCustomerId('');
      onInvited();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.card, cardStyle]}>
      <Text style={styles.cardTitle}>{t(locale, 'opsLead.inviteUser')}</Text>
      <RoleSelector
        locale={locale}
        selectedRoles={selectedRoles}
        onChange={setSelectedRoles}
        allowSysAdmin={allowSysAdmin}
        disabled={submitting}
      />

      {wantsEmployee && matchingEmployees.length > 0 ? (
        <View style={styles.pickerBlock}>
          <Text style={styles.subLabel}>{t(locale, 'invite.inviteEmployeeBtn')}</Text>
          <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} placeholder={t(locale, 'employee.searchPlaceholder')} placeholderTextColor={colors.text.muted} value={empQuery} onChangeText={setEmpQuery} />
          <View style={styles.chipGrid}>
            {matchingEmployees.map((emp) => (
              <Pressable key={emp.id} onPress={() => pickEmployee(emp)} style={[styles.chip, emp.id === employeeId && styles.chipActive]}>
                <Text style={[styles.chipText, emp.id === employeeId && styles.chipTextActive]}>{emp.displayName}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {needsCustomer ? (
        <View style={styles.pickerBlock}>
          <Text style={styles.subLabel}>{t(locale, 'role.customer')}</Text>
          <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} placeholder={t(locale, 'customer.searchPlaceholder')} placeholderTextColor={colors.text.muted} value={custQuery} onChangeText={setCustQuery} />
          <View style={styles.chipGrid}>
            {matchingCustomers.map((c) => (
              <Pressable key={c.id} onPress={() => pickCustomer(c)} style={[styles.chip, c.id === customerId && styles.chipActive]}>
                <Text style={[styles.chipText, c.id === customerId && styles.chipTextActive]}>{c.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} placeholder={t(locale, 'auth.username')} placeholderTextColor={colors.text.muted} autoCapitalize="none" value={username} onChangeText={setUsername} />
      <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} placeholder={t(locale, 'employee.displayName')} placeholderTextColor={colors.text.muted} value={displayName} onChangeText={setDisplayName} />
      <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} placeholder={t(locale, 'employee.email')} placeholderTextColor={colors.text.muted} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} placeholder={t(locale, 'employee.phone')} placeholderTextColor={colors.text.muted} keyboardType="phone-pad" value={phone} onChangeText={setPhone} />

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {invitedOtp ? (
        <View style={styles.otpBox}>
          <Text style={styles.otpText}>{t(locale, 'opsLead.oralOtpGenerated', { otp: invitedOtp })}</Text>
        </View>
      ) : null}

      <Pressable
        onPress={() => void handleInvite()}
        disabled={submitting || selectedRoles.length === 0 || !username.trim() || !displayName.trim()}
        style={[
          styles.primaryBtn,
          { minHeight: tokens.minTouchTarget },
          (submitting || selectedRoles.length === 0 || !username.trim() || !displayName.trim()) && styles.disabledBtn,
        ]}
      >
        <Text style={styles.primaryBtnText}>{t(locale, 'invite.sendInvite')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[4], gap: spacing[2] },
  cardTitle: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  subLabel: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary },
  pickerBlock: { gap: spacing[1], marginTop: spacing[1] },
  input: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[3], fontSize: typography.scale.sm.fontSize, color: colors.text.primary, backgroundColor: colors.surface.surface },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  chip: { borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, paddingHorizontal: spacing[2], paddingVertical: spacing[1] },
  chipActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primarySoft },
  chipText: { color: colors.text.primary, fontSize: typography.scale.xs.fontSize },
  chipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  errorText: { color: colors.status.danger.fg, fontSize: typography.scale.xs.fontSize },
  otpBox: { backgroundColor: colors.accent.primaryMuted, borderColor: colors.accent.primarySoft, borderWidth: 1, borderRadius: radii.md, padding: spacing[3] },
  otpText: { color: colors.accent.primary, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.sm.fontSize },
  primaryBtn: { marginTop: spacing[1], backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  disabledBtn: { opacity: 0.5 },
  primaryBtnText: { color: colors.text.inverse, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.sm.fontSize },
});
