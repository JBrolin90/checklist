import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  formatSekFromOre,
  t,
  type ChecklistTemplateDto,
  type CustomerDto,
  type EmployeeRecordDto,
  type JobDto,
  type JobTypeDto,
  type SiteDispatchHintDto,
  type SiteDto,
  type SiteScheduleDto,
  type SupportedLocale,
  type UserDto,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { CustomerChecklistCard } from '../components/CustomerChecklistCard';
import { InviteUserCard } from '../components/InviteUserCard';
import { OpsCustomersTab } from '../components/OpsCustomersTab';
import { OpsEmployeesTab } from '../components/OpsEmployeesTab';
import { OpsJobChecklistModal } from '../components/OpsJobChecklistModal';
import { OpsJobDispatchCard } from '../components/OpsJobDispatchCard';
import { OpsLibraryTab } from '../components/OpsLibraryTab';
import { OpsNotificationsTab } from '../components/OpsNotificationsTab';
import { JobStatusBadge, OverdueBadge } from '../components/StatusBadge';
import { UsersRolesListCard } from '../components/UsersRolesListCard';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { isJobOverdue, localIsoDate, type ApiNotification } from '../services/types';

const POLL_INTERVAL_MS = 20_000;
type OpsTab = 'jobs' | 'customers' | 'premises' | 'employees' | 'library' | 'users' | 'notifications';

export interface OpsLeadScreenProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  currentUserId: string;
  allowSysAdmin?: boolean;
  onRolesUpdated?: () => void;
}

export function OpsLeadScreen({
  api,
  locale,
  currentUserId,
  allowSysAdmin = false,
  onRolesUpdated,
}: OpsLeadScreenProps) {
  const insets = useSafeAreaInsets();
  const { tokens, cardStyle } = usePlatformTheme();
  const [tab, setTab] = useState<OpsTab>('jobs');
  const [selectedSiteId, setSelectedSiteId] = useState<string | undefined>(undefined);
  const [monitorScope, setMonitorScope] = useState<'active' | 'date'>('active');
  const [monitorDate, setMonitorDate] = useState(() => localIsoDate());
  const [inspectJobId, setInspectJobId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecordDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [schedules, setSchedules] = useState<SiteScheduleDto[]>([]);
  const [dispatchHints, setDispatchHints] = useState<SiteDispatchHintDto[]>([]);
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [lastRefreshed, setLastRefreshed] = useState('--:--');
  const [refreshing, setRefreshing] = useState(false);

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    try {
      const jobsQuery = monitorScope === 'active' ? { scope: 'active' as const } : { date: monitorDate };
      const [jobsRes, usersRes, empRes, custRes, siteRes, tplRes, jtRes, schRes, hintRes, notifRes] =
        await Promise.all([
          api.listJobs(jobsQuery),
          api.listUsers(),
          api.ops.listEmployeeRecords(),
          api.listCustomers(),
          api.ops.listSites(),
          api.ops.listTemplates(),
          api.ops.listJobTypes(),
          api.ops.listSiteSchedules(),
          api.ops.listSiteDispatchHints(),
          api.listNotifications(),
        ]);
      setJobs(jobsRes.jobs);
      setUsers(usersRes.users);
      setEmployees(empRes.employees);
      setCustomers(custRes.customers);
      setSites(siteRes.sites);
      setTemplates(tplRes.templates);
      setJobTypes(jtRes.jobTypes);
      setSchedules(schRes.schedules);
      setDispatchHints(hintRes.hints);
      setNotifications(notifRes.notifications);
      setLastRefreshed(new Date(jobsRes.serverTimestamp || Date.now()).toLocaleTimeString());
    } finally {
      setRefreshing(false);
    }
  }, [api, monitorScope, monitorDate]);

  useEffect(() => {
    void loadOverview();
    const timer = setInterval(() => void loadOverview(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [loadOverview, locale]);

  const siteById = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);
  const jtById = useMemo(() => new Map(jobTypes.map((j) => [j.id, j])), [jobTypes]);
  const unreadCount = notifications.filter((n) => !n.readAt && !n.isRead).length;
  const inspectedJob = jobs.find((j) => j.id === inspectJobId) ?? null;

  const tabs: Array<{ id: OpsTab; label: string }> = [
    { id: 'jobs', label: t(locale, 'nav.jobs') },
    { id: 'customers', label: t(locale, 'nav.customers') },
    { id: 'premises', label: t(locale, 'nav.premises') },
    { id: 'employees', label: t(locale, 'nav.employees') },
    { id: 'library', label: t(locale, 'nav.library') },
    { id: 'users', label: t(locale, 'nav.users') },
    {
      id: 'notifications',
      label: unreadCount > 0 ? `${t(locale, 'opsLead.inactivityWarnings')} (${unreadCount})` : t(locale, 'opsLead.inactivityWarnings'),
    },
  ];

  const handleOpenPremise = (siteId: string) => {
    setSelectedSiteId(siteId);
    setTab('premises');
  };

  const handleDeleteJob = async (jobId: string) => {
    await api.deleteJob(jobId);
    setConfirmDeleteId(null);
    await loadOverview();
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingHorizontal: tokens.screenHorizontalPadding, paddingTop: spacing[3], paddingBottom: Math.max(insets.bottom, spacing[6]), gap: tokens.sectionGap }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadOverview()} />}
    >
      <View style={styles.rowBetween}>
        <Text style={styles.timestamp}>{t(locale, 'customer.lastRefreshed', { time: lastRefreshed })}</Text>
        <Pressable onPress={() => void loadOverview()} style={[styles.refreshBtn, { minHeight: tokens.minTouchTarget }]}>
          <Text style={styles.linkText}>{t(locale, 'customer.refreshNow')}</Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {tabs.map((entry) => {
          const active = tab === entry.id;
          return (
            <Pressable key={entry.id} onPress={() => setTab(entry.id)} style={[styles.tabChip, active && styles.tabChipActive, { minHeight: tokens.minTouchTarget }]}>
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{entry.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {tab === 'jobs' ? (
        <>
          <View style={[styles.card, cardStyle]}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{t(locale, 'opsLead.liveMonitor')}</Text>
              <View style={styles.scopeRow}>
                <Pressable onPress={() => setMonitorScope('active')} style={[styles.scopeChip, monitorScope === 'active' && styles.tabChipActive]}>
                  <Text style={[styles.scopeText, monitorScope === 'active' && styles.tabTextActive]}>{t(locale, 'jobs.scopeActiveToday')}</Text>
                </Pressable>
                <Pressable onPress={() => setMonitorScope('date')} style={[styles.scopeChip, monitorScope === 'date' && styles.tabChipActive]}>
                  <Text style={[styles.scopeText, monitorScope === 'date' && styles.tabTextActive]}>{t(locale, 'jobs.scopeByDate')}</Text>
                </Pressable>
              </View>
            </View>
            {monitorScope === 'date' ? <TextInput value={monitorDate} onChangeText={setMonitorDate} placeholder="YYYY-MM-DD" style={styles.dateInput} /> : null}
            {jobs.length === 0 ? (
              <Text style={styles.muted}>{t(locale, monitorScope === 'active' ? 'jobs.noActiveJobs' : 'jobs.noScheduledJobs')}</Text>
            ) : (
              jobs.map((job) => {
                const sName = siteById.get(job.siteId)?.name ?? job.siteId.slice(0, 8);
                const jt = jtById.get(job.jobTypeId);
                return (
                  <View key={job.id} style={styles.jobItem}>
                    <Pressable onPress={() => setInspectJobId(job.id)} style={styles.jobMain}>
                      <Text style={styles.jobLabel}>
                        {job.scheduledDate}{job.scheduledStartTime ? ` ${job.scheduledStartTime}` : ''} · {sName}
                        {jt ? ` · ${jt.translatedName ?? jt.name}` : ''}
                      </Text>
                      <View style={styles.badgeRow}>
                        <JobStatusBadge status={job.status} locale={locale} />
                        {isJobOverdue(job) ? <OverdueBadge locale={locale} /> : null}
                        {(job.estimatedMinutes ?? 0) > 0 ? <Text style={styles.muted}>{job.estimatedMinutes}m</Text> : null}
                        {job.priceSnapshot ? <Text style={styles.muted}>{formatSekFromOre(job.priceSnapshot.customerPayableOre)}</Text> : null}
                      </View>
                    </Pressable>
                    {job.status === 'scheduled' ? (
                      confirmDeleteId === job.id ? (
                        <View style={styles.scopeRow}>
                          <Pressable onPress={() => void handleDeleteJob(job.id)} style={styles.dangerBtn}>
                            <Text style={styles.dangerBtnText}>{t(locale, 'common.confirm')}</Text>
                          </Pressable>
                          <Pressable onPress={() => setConfirmDeleteId(null)} style={styles.scopeChip}>
                            <Text style={styles.scopeText}>{t(locale, 'common.cancel')}</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable onPress={() => setConfirmDeleteId(job.id)} style={styles.scopeChip}>
                          <Text style={styles.deleteText}>{t(locale, 'common.delete')}</Text>
                        </Pressable>
                      )
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
          <OpsJobDispatchCard api={api} locale={locale} jobs={jobs} sites={sites} customers={customers} jobTypes={jobTypes} employeeRecords={employees} users={users} schedules={schedules} dispatchHints={dispatchHints} onCreated={() => void loadOverview()} />
        </>
      ) : tab === 'customers' ? (
        <OpsCustomersTab api={api} locale={locale} customers={customers} sites={sites} jobTypes={jobTypes} onUpdated={() => void loadOverview()} onOpenPremise={handleOpenPremise} />
      ) : tab === 'premises' ? (
        <CustomerChecklistCard api={api} locale={locale} customers={customers} sites={sites} templates={templates} schedules={schedules} initialSiteId={selectedSiteId} onUpdated={() => void loadOverview()} />
      ) : tab === 'employees' ? (
        <OpsEmployeesTab api={api} locale={locale} employees={employees} users={users} onUpdated={() => void loadOverview()} />
      ) : tab === 'library' ? (
        <OpsLibraryTab api={api} locale={locale} templates={templates} jobTypes={jobTypes} />
      ) : tab === 'users' ? (
        <>
          <InviteUserCard api={api} locale={locale} customers={customers} employeeRecords={employees} users={users} allowSysAdmin={allowSysAdmin} onInvited={() => void loadOverview()} />
          <UsersRolesListCard api={api} locale={locale} users={users} customers={customers} employeeRecords={employees} currentUserId={currentUserId} allowSysAdmin={allowSysAdmin} onUpdated={() => { void loadOverview(); onRolesUpdated?.(); }} />
        </>
      ) : (
        <OpsNotificationsTab api={api} locale={locale} notifications={notifications} onUpdated={() => void loadOverview()} />
      )}

      <OpsJobChecklistModal
        jobId={inspectJobId}
        siteName={inspectedJob ? (siteById.get(inspectedJob.siteId)?.name ?? '') : ''}
        jobTypeName={inspectedJob ? (jtById.get(inspectedJob.jobTypeId)?.translatedName ?? jtById.get(inspectedJob.jobTypeId)?.name ?? '') : ''}
        api={api}
        locale={locale}
        onClose={() => setInspectJobId(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing[2] },
  timestamp: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  refreshBtn: { justifyContent: 'center', paddingHorizontal: spacing[2] },
  linkText: { color: colors.text.link, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.sm.fontSize },
  tabRow: { flexDirection: 'row', gap: spacing[2], paddingVertical: 2 },
  tabChip: { borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surface, borderRadius: radii.full, paddingHorizontal: spacing[3], justifyContent: 'center', alignItems: 'center' },
  tabChipActive: { borderColor: colors.accent.primary, backgroundColor: colors.accent.primarySoft },
  tabText: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary },
  tabTextActive: { color: colors.accent.primary },
  card: { padding: spacing[4], gap: spacing[3] },
  cardTitle: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  scopeRow: { flexDirection: 'row', gap: spacing[1] },
  scopeChip: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.full, paddingHorizontal: spacing[2], paddingVertical: 4, backgroundColor: colors.surface.surfaceSubtle },
  scopeText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  dateInput: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[3], paddingVertical: spacing[1], backgroundColor: colors.surface.surface, color: colors.text.primary },
  muted: { color: colors.text.muted, fontSize: typography.scale.xs.fontSize },
  jobItem: { borderTopWidth: 1, borderTopColor: colors.border.subtle, paddingTop: spacing[2], gap: spacing[1], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  jobMain: { flex: 1, gap: 4 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[1] },
  jobLabel: { color: colors.text.primary, fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold },
  dangerBtn: { backgroundColor: colors.status.danger.solid, borderRadius: radii.full, paddingHorizontal: spacing[2], paddingVertical: 4 },
  dangerBtnText: { fontSize: typography.scale.xs.fontSize, color: colors.text.inverse, fontWeight: typography.fontWeights.semibold },
  deleteText: { fontSize: typography.scale.xs.fontSize, color: colors.status.danger.fg, fontWeight: typography.fontWeights.semibold },
});
