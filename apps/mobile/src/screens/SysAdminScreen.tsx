import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  t,
  type CustomerDto,
  type EmployeeRecordDto,
  type SupportedLocale,
  type UserDto,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { InviteUserCard } from '../components/InviteUserCard';
import { SysAdminHemsCard } from '../components/SysAdminHemsCard';
import { SysAdminSettingsCard } from '../components/SysAdminSettingsCard';
import { UsersRolesListCard } from '../components/UsersRolesListCard';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import type {
  AdminOverviewResponse,
  HealthResponse,
  RetentionRunSummary,
  SyncRunDto,
} from '../services/types';

export interface SysAdminScreenProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  currentUserId: string;
  onRolesUpdated?: () => void;
}

export function SysAdminScreen({
  api,
  locale,
  currentUserId,
  onRolesUpdated,
}: SysAdminScreenProps) {
  const insets = useSafeAreaInsets();
  const { tokens, cardStyle } = usePlatformTheme();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [ready, setReady] = useState<HealthResponse | null>(null);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecordDto[]>([]);
  const [syncRuns, setSyncRuns] = useState<SyncRunDto[]>([]);
  const [retentionResult, setRetentionResult] = useState<RetentionRunSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const [h, r, ov, u, c, e, sr] = await Promise.all([
        api.admin.health().catch(() => ({ status: 'not_ready' as const })),
        api.admin.ready().catch(() => ({ status: 'not_ready' as const })),
        api.admin.overview(),
        api.listUsers(),
        api.listCustomers(),
        api.ops.listEmployeeRecords(),
        api.admin.listSyncRuns(),
      ]);
      setHealth(h);
      setReady(r);
      setOverview(ov);
      setUsers(u.users);
      setCustomers(c.customers);
      setEmployees(e.employees);
      setSyncRuns(sr.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setRefreshing(false);
    }
  }, [api, locale]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSync = async (dryRun: boolean) => {
    setBusyAction(dryRun ? 'sync-dry' : 'sync-live');
    setError(null);
    try {
      await api.admin.triggerHemsSync(dryRun);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetention = async (dryRun: boolean) => {
    setBusyAction(dryRun ? 'ret-dry' : 'ret-live');
    setError(null);
    try {
      const res = await api.admin.runRetention(dryRun);
      setRetentionResult(res.summary);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setBusyAction(null);
    }
  };

  const stats = [
    { label: 'Health', value: health?.status ?? '...' },
    { label: t(locale, 'admin.readyStatus'), value: ready?.status ?? '...' },
    { label: t(locale, 'nav.users'), value: overview ? `${overview.counts.activeUsers}/${overview.counts.users}` : '...' },
    { label: t(locale, 'nav.customers'), value: overview ? `${overview.counts.customers}/${overview.counts.connectedCustomers}` : '...' },
    { label: t(locale, 'nav.employees'), value: overview ? `${overview.counts.employees}/${overview.counts.connectedEmployees}` : '...' },
    { label: t(locale, 'nav.templates'), value: overview ? String(overview.counts.templates) : '...' },
  ];

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingHorizontal: tokens.screenHorizontalPadding, paddingTop: spacing[4], paddingBottom: Math.max(insets.bottom, spacing[6]), gap: tokens.sectionGap }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadAll()} />}
    >
      <View style={styles.rowBetween}>
        <Text style={styles.heading}>{t(locale, 'nav.admin')}</Text>
        <Pressable onPress={() => void loadAll()} style={[styles.refreshBtn, { minHeight: tokens.minTouchTarget }]}>
          <Text style={styles.linkText}>{t(locale, 'customer.refreshNow')}</Text>
        </Pressable>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <View style={[styles.card, cardStyle]}>
        <Text style={styles.cardTitle}>{t(locale, 'admin.systemHealth')}</Text>
        <View style={styles.statGrid}>
          {stats.map((st) => (
            <View key={st.label} style={styles.statCell}>
              <Text style={styles.statLabel}>{st.label}</Text>
              <Text style={styles.statValue}>{st.value}</Text>
            </View>
          ))}
        </View>
      </View>

      <SysAdminHemsCard api={api} locale={locale} syncRuns={syncRuns} busyAction={busyAction} onSync={handleSync} onError={setError} />

      <SysAdminSettingsCard api={api} locale={locale} busyAction={busyAction} retentionResult={retentionResult} onRunRetention={handleRetention} onError={setError} />

      <InviteUserCard api={api} locale={locale} customers={customers} employeeRecords={employees} users={users} allowSysAdmin onInvited={() => void loadAll()} />

      <UsersRolesListCard api={api} locale={locale} users={users} customers={customers} employeeRecords={employees} currentUserId={currentUserId} allowSysAdmin onUpdated={() => { void loadAll(); onRolesUpdated?.(); }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: typography.scale.lg.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  refreshBtn: { justifyContent: 'center', paddingHorizontal: spacing[2] },
  linkText: { color: colors.text.link, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.sm.fontSize },
  errorBox: { backgroundColor: colors.status.danger.bg, borderColor: colors.status.danger.border, borderWidth: 1, borderRadius: radii.md, padding: spacing[3] },
  errorText: { color: colors.status.danger.fg, fontSize: typography.scale.sm.fontSize },
  card: { padding: spacing[4], gap: spacing[3] },
  cardTitle: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  statCell: { width: '48%', backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, padding: spacing[3], gap: 2 },
  statLabel: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  statValue: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
});
