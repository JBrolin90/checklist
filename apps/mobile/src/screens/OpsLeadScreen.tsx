import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, type JobDto, type SupportedLocale, type UserDto } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { JobStatusBadge } from '../components/StatusBadge';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import type { ApiNotification } from '../services/types';

const POLL_INTERVAL_MS = 20_000;

export interface OpsLeadScreenProps {
  api: MobileApiClient;
  locale: SupportedLocale;
}

export function OpsLeadScreen({ api, locale }: OpsLeadScreenProps) {
  const insets = useSafeAreaInsets();
  const { tokens, cardStyle } = usePlatformTheme();
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [crew, setCrew] = useState<UserDto[]>([]);
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [lastRefreshed, setLastRefreshed] = useState('--:--');
  const [refreshing, setRefreshing] = useState(false);

  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    try {
      const [jobsRes, usersRes, notifRes] = await Promise.all([
        api.listJobs(),
        api.listUsers(),
        api.listNotifications(),
      ]);
      setJobs(jobsRes.jobs);
      setCrew(usersRes.users.filter((u) => u.role === 'employee' && u.isActive));
      setNotifications(notifRes.notifications.filter((n) => !n.isRead));
      setLastRefreshed(new Date(jobsRes.serverTimestamp || Date.now()).toLocaleTimeString());
    } finally {
      setRefreshing(false);
    }
  }, [api]);

  useEffect(() => {
    void loadOverview();
    const timer = setInterval(() => void loadOverview(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [loadOverview]);

  const handleInvite = async () => {
    setInviteError(null);
    setGeneratedOtp(null);
    try {
      const res = await api.inviteUser({
        username: inviteUsername.trim(),
        displayName: inviteName.trim(),
        role: 'employee',
        preferredLanguage: locale,
      });
      setGeneratedOtp(res.otp);
      setInviteUsername('');
      setInviteName('');
      await loadOverview();
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : t(locale, 'error.validationFailed'));
    }
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{
        paddingHorizontal: tokens.screenHorizontalPadding,
        paddingTop: spacing[4],
        paddingBottom: Math.max(insets.bottom, spacing[6]),
        gap: tokens.sectionGap,
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadOverview()} />}
    >
      <View style={styles.rowBetween}>
        <Text style={styles.timestamp}>
          {t(locale, 'customer.lastRefreshed', { time: lastRefreshed })}
        </Text>
        <Pressable
          onPress={() => void loadOverview()}
          style={[styles.refreshBtn, { minHeight: tokens.minTouchTarget }]}
        >
          <Text style={styles.linkText}>{t(locale, 'customer.refreshNow')}</Text>
        </Pressable>
      </View>

      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, cardStyle]}>
          <Text style={styles.kpiValue}>{jobs.length}</Text>
          <Text style={styles.kpiLabel}>{t(locale, 'nav.jobs')}</Text>
        </View>
        <View style={[styles.kpiCard, cardStyle]}>
          <Text style={styles.kpiValue}>{crew.length}</Text>
          <Text style={styles.kpiLabel}>{t(locale, 'role.employee')}</Text>
        </View>
        <View style={[styles.kpiCard, cardStyle]}>
          <Text style={[styles.kpiValue, notifications.length > 0 && styles.warnValue]}>
            {notifications.length}
          </Text>
          <Text style={styles.kpiLabel}>{t(locale, 'opsLead.inactivityWarnings')}</Text>
        </View>
      </View>

      <View style={[styles.card, cardStyle]}>
        <Text style={styles.cardTitle}>{t(locale, 'opsLead.liveMonitor')}</Text>
        {jobs.length === 0 ? (
          <Text style={styles.muted}>{t(locale, 'common.empty')}</Text>
        ) : (
          jobs.slice(0, 8).map((job) => (
            <View key={job.id} style={styles.jobRow}>
              <Text style={styles.jobLabel}>
                {job.scheduledDate} · #{job.id.slice(0, 8)}
              </Text>
              <JobStatusBadge status={job.status} locale={locale} />
            </View>
          ))
        )}
      </View>

      <View style={[styles.card, cardStyle]}>
        <Text style={styles.cardTitle}>{t(locale, 'opsLead.inviteUser')}</Text>
        <TextInput
          value={inviteUsername}
          onChangeText={setInviteUsername}
          placeholder={t(locale, 'auth.username')}
          autoCapitalize="none"
          style={[styles.input, { minHeight: tokens.minTouchTarget }]}
        />
        <TextInput
          value={inviteName}
          onChangeText={setInviteName}
          placeholder="Display name"
          style={[styles.input, { minHeight: tokens.minTouchTarget }]}
        />
        {inviteError ? <Text style={styles.errorText}>{inviteError}</Text> : null}
        {generatedOtp ? (
          <View style={styles.otpBox}>
            <Text style={styles.otpText}>
              {t(locale, 'opsLead.oralOtpGenerated', { otp: generatedOtp })}
            </Text>
          </View>
        ) : null}
        <Pressable
          onPress={() => void handleInvite()}
          disabled={!inviteUsername.trim() || !inviteName.trim()}
          style={[styles.primaryBtn, { minHeight: tokens.minTouchTarget }]}
        >
          <Text style={styles.primaryBtnText}>{t(locale, 'opsLead.inviteUser')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timestamp: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  refreshBtn: { justifyContent: 'center', paddingHorizontal: spacing[2] },
  linkText: { color: colors.text.link, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.sm.fontSize },
  kpiRow: { flexDirection: 'row', gap: spacing[2] },
  kpiCard: { flex: 1, padding: spacing[3], alignItems: 'center', gap: 2 },
  kpiValue: { fontSize: typography.scale.xl.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  warnValue: { color: colors.status.warning.fg },
  kpiLabel: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted, textAlign: 'center' },
  card: { padding: spacing[4], gap: spacing[3] },
  cardTitle: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  muted: { color: colors.text.muted, fontSize: typography.scale.sm.fontSize },
  jobRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing[1] },
  jobLabel: { color: colors.text.primary, fontSize: typography.scale.sm.fontSize },
  input: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    fontSize: typography.scale.sm.fontSize,
    color: colors.text.primary,
    backgroundColor: colors.surface.surface,
  },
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
  primaryBtnText: { color: colors.text.inverse, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.sm.fontSize },
});
