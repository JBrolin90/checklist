import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SUPPORTED_LOCALES, t, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import type { EmployeeProfileStats } from '../services/types';
import { RoleBadge } from './StatusBadge';

export interface UserProfileModalProps {
  visible: boolean;
  api: MobileApiClient;
  locale: SupportedLocale;
  onClose: () => void;
  onLocaleChange: (next: SupportedLocale) => void;
  onSaved: () => void;
}

export function UserProfileModal({
  visible,
  api,
  locale,
  onClose,
  onLocaleChange,
  onSaved,
}: UserProfileModalProps) {
  const { tokens } = usePlatformTheme();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [givenName, setGivenName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLocale>(locale);
  const [roles, setRoles] = useState<Array<'employee' | 'customer' | 'ops_lead' | 'sys_admin'>>([]);
  const [isActive, setIsActive] = useState(true);
  const [employeeRecord, setEmployeeRecord] = useState<EmployeeProfileStats | null>(null);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setLoading(true);
    setError(null);
    setSaved(false);
    void api
      .me()
      .then((res) => {
        if (!active) return;
        const u = res.user;
        setUsername(u.username);
        setDisplayName(u.displayName);
        setGivenName(u.givenName ?? res.employeeRecord?.givenName ?? '');
        setFamilyName(u.familyName ?? res.employeeRecord?.familyName ?? '');
        setEmail(u.email ?? res.employeeRecord?.email ?? '');
        setPhone(u.phone ?? res.employeeRecord?.phone ?? '');
        setPreferredLanguage(u.preferredLanguage ?? locale);
        setRoles(u.roles?.length ? u.roles : [u.role]);
        setIsActive(u.isActive);
        setEmployeeRecord(res.employeeRecord ?? null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, locale, visible]);

  const handleSave = async () => {
    if (!displayName.trim()) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await api.updateMyProfile({
        displayName: displayName.trim(),
        givenName: givenName.trim() || null,
        familyName: familyName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        preferredLanguage,
      });
      onLocaleChange(preferredLanguage);
      onSaved();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>{t(locale, 'profile.title')}</Text>
            <Pressable onPress={onClose} style={[styles.closeBtn, { minHeight: tokens.minTouchTarget }]}>
              <Text style={styles.closeText}>{t(locale, 'common.close')}</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {loading ? <ActivityIndicator color={colors.accent.primary} /> : null}
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            {saved ? <Text style={styles.savedText}>{t(locale, 'site.savedBadge')}</Text> : null}

            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                {t(locale, 'profile.username')}: {username} ·{' '}
                {t(locale, isActive ? 'status.active' : 'status.inactive')}
              </Text>
              <View style={styles.rowWrap}>
                {roles.map((r) => (
                  <RoleBadge key={r} role={r} locale={locale} />
                ))}
              </View>
              {employeeRecord ? (
                <Text style={styles.metaText}>
                  {t(locale, 'profile.employeeStats')}:{' '}
                  {t(locale, 'employee.hoursPerMonthBadge', { hours: employeeRecord.hoursPerMonth.toFixed(1) })} ·{' '}
                  {t(locale, 'employee.lastBadge', {
                    date: employeeRecord.lastJobDate ? employeeRecord.lastJobDate.slice(0, 10) : '—',
                  })}
                </Text>
              ) : null}
            </View>

            <Text style={styles.label}>{t(locale, 'employee.displayName')}</Text>
            <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} value={displayName} onChangeText={setDisplayName} />

            <Text style={styles.label}>{t(locale, 'employee.givenName')}</Text>
            <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} value={givenName} onChangeText={setGivenName} />

            <Text style={styles.label}>{t(locale, 'employee.familyName')}</Text>
            <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} value={familyName} onChangeText={setFamilyName} />

            <Text style={styles.label}>{t(locale, 'employee.email')}</Text>
            <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />

            <Text style={styles.label}>{t(locale, 'employee.phone')}</Text>
            <TextInput style={[styles.input, { minHeight: tokens.minTouchTarget }]} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />

            <Text style={styles.label}>{t(locale, 'invite.preferredLanguage')}</Text>
            <View style={styles.rowWrap}>
              {SUPPORTED_LOCALES.map((loc) => (
                <Pressable
                  key={loc}
                  onPress={() => setPreferredLanguage(loc)}
                  style={[
                    styles.langChip,
                    { minHeight: tokens.minTouchTarget },
                    preferredLanguage === loc && styles.langChipActive,
                  ]}
                >
                  <Text style={[styles.langText, preferredLanguage === loc && styles.langTextActive]}>
                    {loc.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              onPress={() => void handleSave()}
              disabled={saving || loading || !displayName.trim()}
              style={[styles.saveBtn, { minHeight: tokens.minTouchTarget }, (saving || loading) && styles.disabled]}
            >
              <Text style={styles.saveText}>
                {saving ? t(locale, 'common.loading') : t(locale, 'common.save')}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.surface.overlay, justifyContent: 'center', padding: spacing[4] },
  card: { maxHeight: '88%', backgroundColor: colors.surface.surface, borderRadius: radii.lg, overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
  },
  title: { fontSize: typography.scale.lg.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  closeBtn: { justifyContent: 'center', paddingHorizontal: spacing[3], borderRadius: radii.md, borderWidth: 1, borderColor: colors.border.default },
  closeText: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  body: { padding: spacing[4], gap: spacing[2] },
  infoBox: { backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, padding: spacing[3], gap: spacing[2] },
  infoText: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  metaText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  label: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary, marginTop: spacing[1] },
  input: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    color: colors.text.primary,
    backgroundColor: colors.surface.surface,
  },
  langChip: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.full, paddingHorizontal: spacing[4], justifyContent: 'center' },
  langChipActive: { backgroundColor: colors.accent.primary, borderColor: colors.accent.primary },
  langText: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary },
  langTextActive: { color: colors.text.inverse },
  errorText: { fontSize: typography.scale.sm.fontSize, color: colors.status.danger.fg },
  savedText: { fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.status.completed.fg },
  saveBtn: { marginTop: spacing[3], backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  saveText: { color: colors.text.inverse, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.sm.fontSize },
  disabled: { opacity: 0.5 },
});
