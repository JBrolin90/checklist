import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { t, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import type { HemsConnectionSettingsDto, SyncRunDto } from '../services/types';

export interface SysAdminHemsCardProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  syncRuns: SyncRunDto[];
  busyAction: string | null;
  onSync: (dryRun: boolean) => Promise<void>;
  onError: (msg: string) => void;
}

export function SysAdminHemsCard({
  api,
  locale,
  syncRuns,
  busyAction,
  onSync,
  onError,
}: SysAdminHemsCardProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [configOpen, setConfigOpen] = useState(false);
  const [settings, setSettings] = useState<HemsConnectionSettingsDto | null>(null);
  const [host, setHost] = useState('');
  const [port, setPort] = useState('1433');
  const [database, setDatabase] = useState('HEMS_Econ');
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [trustCert, setTrustCert] = useState(true);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    if (!configOpen || settings) return;
    void api.admin
      .getHemsSettings()
      .then((res) => {
        setSettings(res.settings);
        setHost(res.settings.host);
        setPort(String(res.settings.port || 1433));
        setDatabase(res.settings.database || 'HEMS_Econ');
        setUser(res.settings.user);
        setTrustCert(res.settings.trustServerCertificate);
      })
      .catch((err: unknown) => onError(err instanceof Error ? err.message : t(locale, 'error.unknownError')));
  }, [api, configOpen, locale, onError, settings]);

  const handleTest = async () => {
    setTestMsg(null);
    try {
      const res = await api.admin.testHemsConnection({
        host: host.trim() || undefined,
        port: Number(port) || 1433,
        database: database.trim() || 'HEMS_Econ',
        user: user.trim() || undefined,
        ...(password ? { password } : {}),
        trustServerCertificate: trustCert,
      });
      setTestMsg(
        res.ok
          ? t(locale, 'admin.hemsTestOk', { database: res.database ?? database })
          : res.error ?? t(locale, 'error.unknownError'),
      );
    } catch (err) {
      setTestMsg(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    }
  };

  const handleSave = async () => {
    setSavedMsg(false);
    try {
      const res = await api.admin.updateHemsSettings({
        host: host.trim(),
        port: Number(port) || 1433,
        database: database.trim() || 'HEMS_Econ',
        user: user.trim(),
        ...(password ? { password } : {}),
        trustServerCertificate: trustCert,
      });
      setSettings(res.settings);
      setPassword('');
      setSavedMsg(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    }
  };

  return (
    <View style={[styles.card, cardStyle]}>
      <View style={styles.rowBetween}>
        <Text style={styles.title}>{t(locale, 'admin.hemsConnection')}</Text>
        <Pressable onPress={() => setConfigOpen((v) => !v)} style={styles.smallBtn}>
          <Text style={styles.smallBtnText}>
            {configOpen ? t(locale, 'common.close') : t(locale, 'admin.configureConnection')}
          </Text>
        </Pressable>
      </View>

      <View style={styles.btnRow}>
        <Pressable
          onPress={() => void onSync(true)}
          disabled={busyAction !== null}
          style={[styles.secondaryBtn, { minHeight: tokens.minTouchTarget }]}
        >
          <Text style={styles.secondaryBtnText}>{t(locale, 'admin.syncModeDry')}</Text>
        </Pressable>
        <Pressable
          onPress={() => void onSync(false)}
          disabled={busyAction !== null}
          style={[styles.primaryBtn, { minHeight: tokens.minTouchTarget }]}
        >
          <Text style={styles.primaryBtnText}>{t(locale, 'admin.syncModeLive')}</Text>
        </Pressable>
      </View>

      {configOpen ? (
        <View style={styles.configBox}>
          {settings ? (
            <Text style={styles.muted}>
              {settings.source === 'db'
                ? t(locale, 'admin.hemsSourceDb')
                : settings.source === 'env'
                  ? t(locale, 'admin.hemsSourceEnv')
                  : t(locale, 'admin.hemsSourceNone')}
            </Text>
          ) : null}
          <TextInput style={styles.input} placeholder={t(locale, 'admin.hemsHost')} placeholderTextColor={colors.text.muted} value={host} onChangeText={setHost} autoCapitalize="none" />
          <View style={styles.btnRow}>
            <TextInput style={[styles.input, styles.flex1]} placeholder={t(locale, 'admin.hemsPort')} placeholderTextColor={colors.text.muted} value={port} onChangeText={setPort} keyboardType="number-pad" />
            <TextInput style={[styles.input, styles.flex2]} placeholder={t(locale, 'admin.hemsDatabase')} placeholderTextColor={colors.text.muted} value={database} onChangeText={setDatabase} autoCapitalize="none" />
          </View>
          <TextInput style={styles.input} placeholder={t(locale, 'admin.hemsUser')} placeholderTextColor={colors.text.muted} value={user} onChangeText={setUser} autoCapitalize="none" />
          <TextInput style={styles.input} placeholder={t(locale, 'admin.hemsPasswordKeepHint')} placeholderTextColor={colors.text.muted} value={password} onChangeText={setPassword} secureTextEntry />
          <Pressable onPress={() => setTrustCert((v) => !v)} style={[styles.chip, trustCert && styles.chipActive]}>
            <Text style={[styles.chipText, trustCert && styles.chipTextActive]}>
              {t(locale, 'admin.hemsTrustCert')}: {trustCert ? '✓' : '—'}
            </Text>
          </Pressable>
          {testMsg ? <Text style={styles.infoText}>{testMsg}</Text> : null}
          {savedMsg ? <Text style={styles.okText}>{t(locale, 'site.savedBadge')}</Text> : null}
          <View style={styles.btnRow}>
            <Pressable onPress={() => void handleTest()} style={[styles.secondaryBtn, { minHeight: tokens.minTouchTarget }]}>
              <Text style={styles.secondaryBtnText}>{t(locale, 'admin.hemsTestBtn')}</Text>
            </Pressable>
            <Pressable onPress={() => void handleSave()} style={[styles.primaryBtn, { minHeight: tokens.minTouchTarget }]}>
              <Text style={styles.primaryBtnText}>{t(locale, 'common.save')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Text style={styles.subTitle}>{t(locale, 'admin.syncHistory')}</Text>
      {syncRuns.length === 0 ? (
        <Text style={styles.muted}>{t(locale, 'common.empty')}</Text>
      ) : (
        syncRuns.slice(0, 5).map((run) => {
          const ch = run.summary?.changes;
          const created = ch
            ? ch.jobTypes.created.length + ch.customers.created.length + ch.sites.created.length + ch.employees.created.length
            : 0;
          const updated = ch
            ? ch.jobTypes.updated.length + ch.customers.updated.length + ch.sites.updated.length + ch.employees.updated.length
            : 0;
          return (
            <View key={run.id} style={styles.runRow}>
              <Text style={styles.runTitle}>
                {new Date(run.startedAt).toLocaleString()} · {run.dryRun ? t(locale, 'admin.syncModeDry') : t(locale, 'admin.syncModeLive')} · {run.status}
              </Text>
              {ch ? (
                <Text style={styles.muted}>Δ +{created} / ~{updated}</Text>
              ) : run.errorMessage ? (
                <Text style={styles.errorText}>{run.errorMessage}</Text>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[4], gap: spacing[2] },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] },
  title: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  subTitle: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary, marginTop: spacing[1] },
  muted: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  infoText: { fontSize: typography.scale.xs.fontSize, color: colors.text.primary },
  okText: { fontSize: typography.scale.xs.fontSize, color: colors.status.completed.fg, fontWeight: typography.fontWeights.semibold },
  errorText: { fontSize: typography.scale.xs.fontSize, color: colors.status.danger.fg },
  btnRow: { flexDirection: 'row', gap: spacing[2] },
  flex1: { flex: 1 },
  flex2: { flex: 2 },
  primaryBtn: { flex: 1, backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  primaryBtnText: { color: colors.text.inverse, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.xs.fontSize },
  secondaryBtn: { flex: 1, borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  secondaryBtnText: { color: colors.text.primary, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.xs.fontSize },
  smallBtn: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.full, paddingHorizontal: spacing[2], paddingVertical: 4 },
  smallBtnText: { fontSize: typography.scale.xs.fontSize, color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  configBox: { backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, padding: spacing[3], gap: spacing[2] },
  input: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[2], paddingVertical: spacing[1], color: colors.text.primary, backgroundColor: colors.surface.surface, fontSize: typography.scale.xs.fontSize },
  chip: { borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surface, borderRadius: radii.full, paddingHorizontal: spacing[2], paddingVertical: 4, alignSelf: 'flex-start' },
  chipActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primarySoft },
  chipText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  chipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  runRow: { borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: spacing[2], gap: 2 },
  runTitle: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
});
