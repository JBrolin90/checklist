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
  formatSekFromOre,
  t,
  userHasRole,
  type ChecklistTemplateDto,
  type CustomerDto,
  type JobDto,
  type SiteDto,
  type SupportedLocale,
  type UserDto,
} from '@checklist/shared';
import { colors, spacing, typography } from '@checklist/ui-design';
import { CustomerChecklistCard } from '../components/CustomerChecklistCard';
import { InviteUserCard } from '../components/InviteUserCard';
import { JobStatusBadge } from '../components/StatusBadge';
import { UsersRolesListCard } from '../components/UsersRolesListCard';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import type { ApiNotification } from '../services/types';

const POLL_INTERVAL_MS = 20_000;

export interface OpsLeadScreenProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  allowSysAdmin?: boolean;
  onRolesUpdated?: () => void;
}

export function OpsLeadScreen({
  api,
  locale,
  allowSysAdmin = false,
  onRolesUpdated,
}: OpsLeadScreenProps) {
  const insets = useSafeAreaInsets();
  const { tokens, cardStyle } = usePlatformTheme();
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [crew, setCrew] = useState<UserDto[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [lastRefreshed, setLastRefreshed] = useState('--:--');
  const [refreshing, setRefreshing] = useState(false);

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    try {
      const [jobsRes, usersRes, custRes, siteRes, tplRes, notifRes] = await Promise.all([
        api.listJobs(),
        api.listUsers(),
        api.listCustomers(),
        api.ops.listSites(),
        api.ops.listTemplates(),
        api.listNotifications(),
      ]);
      setJobs(jobsRes.jobs);
      setUsers(usersRes.users);
      setCrew(usersRes.users.filter((u) => userHasRole(u, 'employee') && u.isActive));
      setCustomers(custRes.customers);
      setSites(siteRes.sites);
      setTemplates(tplRes.templates);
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
                {(job.estimatedMinutes ?? 0) > 0 ? ` · ${job.estimatedMinutes}m` : ''}
                {job.priceSnapshot ? ` · ${formatSekFromOre(job.priceSnapshot.customerPayableOre)}` : ''}
              </Text>
              <JobStatusBadge status={job.status} locale={locale} />
            </View>
          ))
        )}
      </View>

      <CustomerChecklistCard
        api={api}
        locale={locale}
        customers={customers}
        sites={sites}
        templates={templates}
        onUpdated={() => void loadOverview()}
      />

      <InviteUserCard
        api={api}
        locale={locale}
        customers={customers}
        allowSysAdmin={allowSysAdmin}
        onInvited={() => void loadOverview()}
      />

      <UsersRolesListCard
        api={api}
        locale={locale}
        users={users}
        customers={customers}
        allowSysAdmin={allowSysAdmin}
        onUpdated={() => {
          void loadOverview();
          onRolesUpdated?.();
        }}
      />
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
});
