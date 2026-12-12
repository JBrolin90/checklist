import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  t,
  type CustomerDto,
  type SupportedLocale,
  type UserRole,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { RoleSelector } from './RoleSelector';

export interface InviteUserCardProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  customers: CustomerDto[];
  allowSysAdmin: boolean;
  onInvited: () => void;
}

/**
 * Mobile Ops Lead / Sys Admin card for inviting multi-role users and generating oral OTPs.
 */
export function InviteUserCard({
  api,
  locale,
  customers,
  allowSysAdmin,
  onInvited,
}: InviteUserCardProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>(['employee']);
  const [customerId, setCustomerId] = useState('');
  const [invitedOtp, setInvitedOtp] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const needsCustomer = selectedRoles.includes('customer');
  const activeCustomerId = customerId || customers[0]?.id || '';

  const handleInvite = async () => {
    if (!username.trim() || !displayName.trim()) return;
    if (selectedRoles.length === 0) {
      setError(t(locale, 'users.selectAtLeastOneRole'));
      return;
    }
    if (needsCustomer && !activeCustomerId) {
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
        roles: selectedRoles,
        customerId: needsCustomer ? activeCustomerId : null,
        preferredLanguage: locale,
      });
      setInvitedOtp(res.otp);
      setUsername('');
      setDisplayName('');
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
      <TextInput
        style={[styles.input, { minHeight: tokens.minTouchTarget }]}
        placeholder={t(locale, 'auth.username')}
        placeholderTextColor={colors.text.muted}
        autoCapitalize="none"
        value={username}
        onChangeText={setUsername}
      />
      <TextInput
        style={[styles.input, { minHeight: tokens.minTouchTarget }]}
        placeholder="Display name (e.g. Anna Berg)"
        placeholderTextColor={colors.text.muted}
        value={displayName}
        onChangeText={setDisplayName}
      />

      <RoleSelector
        locale={locale}
        selectedRoles={selectedRoles}
        onChange={setSelectedRoles}
        allowSysAdmin={allowSysAdmin}
        disabled={submitting}
      />

      {needsCustomer ? (
        <View style={styles.customerBlock}>
          <Text style={styles.subLabel}>{t(locale, 'role.customer')}</Text>
          {customers.length === 0 ? (
            <Text style={styles.muted}>{t(locale, 'common.empty')}</Text>
          ) : (
            <View style={styles.customerGrid}>
              {customers.map((c) => {
                const chosen = c.id === activeCustomerId;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setCustomerId(c.id)}
                    style={[styles.customerChip, chosen ? styles.customerChipActive : null]}
                  >
                    <Text style={[styles.customerChipText, chosen ? styles.customerChipTextActive : null]}>
                      {c.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {invitedOtp ? (
        <View style={styles.otpBox}>
          <Text style={styles.otpText}>{t(locale, 'opsLead.oralOtpGenerated', { otp: invitedOtp })}</Text>
        </View>
      ) : null}

      <Pressable
        onPress={() => void handleInvite()}
        disabled={submitting || selectedRoles.length === 0}
        style={[
          styles.primaryBtn,
          { minHeight: tokens.minTouchTarget },
          selectedRoles.length === 0 ? styles.disabledBtn : null,
        ]}
      >
        <Text style={styles.primaryBtnText}>{t(locale, 'opsLead.inviteUser')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[4], gap: spacing[3] },
  cardTitle: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  subLabel: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary },
  muted: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  input: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    fontSize: typography.scale.sm.fontSize,
    color: colors.text.primary,
    backgroundColor: colors.surface.surface,
  },
  customerBlock: { gap: spacing[1] },
  customerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  customerChip: {
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.surface.surfaceSubtle,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
  },
  customerChipActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primarySoft },
  customerChipText: { color: colors.text.primary, fontSize: typography.scale.xs.fontSize },
  customerChipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  errorText: { color: colors.status.danger.fg, fontSize: typography.scale.xs.fontSize },
  otpBox: {
    backgroundColor: colors.accent.primaryMuted,
    borderColor: colors.accent.primarySoft,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing[3],
  },
  otpText: { color: colors.accent.primary, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.sm.fontSize },
  primaryBtn: { backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  disabledBtn: { opacity: 0.5 },
  primaryBtnText: { color: colors.text.inverse, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.sm.fontSize },
});
