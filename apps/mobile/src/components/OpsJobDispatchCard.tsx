import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  pickClosestScheduleForSite,
  t,
  userHasRole,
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
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { localHmTime, localIsoDate } from '../services/types';

export interface OpsJobDispatchCardProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  jobs: JobDto[];
  sites: SiteDto[];
  customers: CustomerDto[];
  jobTypes: JobTypeDto[];
  employeeRecords: EmployeeRecordDto[];
  users: UserDto[];
  schedules: SiteScheduleDto[];
  dispatchHints: SiteDispatchHintDto[];
  onCreated: () => void;
}

export function OpsJobDispatchCard({
  api,
  locale,
  jobs,
  sites,
  customers,
  jobTypes,
  employeeRecords,
  users,
  schedules,
  dispatchHints,
  onCreated,
}: OpsJobDispatchCardProps) {
  const { tokens, cardStyle } = usePlatformTheme();
  const [siteQuery, setSiteQuery] = useState('');
  const [siteId, setSiteId] = useState('');
  const [jobTypeId, setJobTypeId] = useState('');
  const [date, setDate] = useState(() => localIsoDate());
  const [startTime, setStartTime] = useState('09:00');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdNotice, setCreatedNotice] = useState(false);

  const custById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const hintBySite = useMemo(() => new Map(dispatchHints.map((h) => [h.siteId, h])), [dispatchHints]);
  const activeJobTypes = useMemo(() => jobTypes.filter((j) => j.isActive), [jobTypes]);
  const activeUsers = useMemo(
    () => users.filter((u) => u.isActive && userHasRole(u, 'employee')),
    [users],
  );
  const crewCandidates = useMemo(
    () =>
      employeeRecords
        .filter((e) => e.isActive)
        .slice()
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'sv'))
        .map((emp) => ({
          emp,
          linkedUser: activeUsers.find((u) => u.employeeId === emp.id) ?? null,
        })),
    [employeeRecords, activeUsers],
  );

  const rankedSites = useMemo(() => {
    const today = localIsoDate();
    const nowHm = localHmTime();
    const bySite = new Map<string, SiteScheduleDto[]>();
    for (const r of schedules) {
      if (!r.isActive) continue;
      const list = bySite.get(r.siteId) ?? [];
      list.push(r);
      bySite.set(r.siteId, list);
    }
    const q = siteQuery.trim().toLowerCase();
    return sites
      .filter((s) => s.customerId !== null && s.isActive !== false)
      .map((site) => {
        const custName = (site.customerId ? custById.get(site.customerId)?.name : '') ?? '';
        const closest = pickClosestScheduleForSite(bySite.get(site.id) ?? [], today, nowHm);
        return { site, custName, nextRule: closest?.rule ?? null, nextDate: closest?.nextDate ?? null };
      })
      .filter((opt) => !q || `${opt.site.name} ${opt.site.address ?? ''} ${opt.custName}`.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.nextDate && b.nextDate) return a.nextDate.localeCompare(b.nextDate);
        if (a.nextDate) return -1;
        if (b.nextDate) return 1;
        return a.site.name.localeCompare(b.site.name, 'sv');
      })
      .slice(0, 8);
  }, [sites, schedules, custById, siteQuery]);

  const selectSite = (opt: (typeof rankedSites)[number]) => {
    setSiteId(opt.site.id);
    setCreatedNotice(false);
    setError(null);
    const cust = opt.site.customerId ? custById.get(opt.site.customerId) : undefined;
    const defaultJt = opt.nextRule?.jobTypeId ?? opt.site.defaultJobTypeId ?? cust?.defaultJobTypeId ?? activeJobTypes[0]?.id ?? '';
    if (defaultJt) setJobTypeId(defaultJt);
    if (opt.nextDate) setDate(opt.nextDate);
    if (opt.nextRule?.defaultStartTime) setStartTime(opt.nextRule.defaultStartTime);

    const hint = hintBySite.get(opt.site.id);
    const proposed: string[] = [];
    if (opt.nextRule?.defaultEmployeeId) {
      const m = activeUsers.find((u) => u.employeeId === opt.nextRule?.defaultEmployeeId);
      if (m) proposed.push(m.id);
    } else if (hint?.lastEmployeeUserIds.length) {
      proposed.push(...hint.lastEmployeeUserIds.filter((id) => activeUsers.some((u) => u.id === id)));
    } else if (hint?.lastEmployeeRecordId) {
      const m = activeUsers.find((u) => u.employeeId === hint.lastEmployeeRecordId);
      if (m) proposed.push(m.id);
    }
    setSelectedUserIds(proposed);
  };

  const toggleUser = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const isDuplicate =
    Boolean(siteId && jobTypeId && date && startTime) &&
    jobs.some(
      (j) =>
        j.siteId === siteId &&
        j.jobTypeId === jobTypeId &&
        j.scheduledDate === date &&
        (j.scheduledStartTime ?? null) === startTime &&
        (j.status === 'scheduled' || j.status === 'in_progress' || j.status === 'awaiting_signoff'),
    );

  const handleCreate = async () => {
    if (!siteId || !date || selectedUserIds.length === 0) return;
    setSubmitting(true);
    setError(null);
    setCreatedNotice(false);
    try {
      await api.createJob({
        siteId,
        ...(jobTypeId ? { jobTypeId } : {}),
        scheduledDate: date.trim(),
        scheduledStartTime: /^\d{2}:\d{2}$/.test(startTime.trim()) ? startTime.trim() : null,
        employeeUserIds: selectedUserIds,
      });
      setCreatedNotice(true);
      setSelectedUserIds([]);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.unknownError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.card, cardStyle]}>
      <Text style={styles.title}>{t(locale, 'opsLead.dispatchJob')}</Text>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {createdNotice ? <Text style={styles.savedText}>{t(locale, 'site.savedBadge')}</Text> : null}

      <Text style={styles.label}>{t(locale, 'jobs.site')}</Text>
      <TextInput
        value={siteQuery}
        onChangeText={setSiteQuery}
        placeholder={t(locale, 'premise.searchPlaceholder')}
        placeholderTextColor={colors.text.muted}
        style={[styles.input, { minHeight: tokens.minTouchTarget }]}
      />
      <View style={styles.chips}>
        {rankedSites.map((opt) => {
          const active = opt.site.id === siteId;
          return (
            <Pressable
              key={opt.site.id}
              onPress={() => selectSite(opt)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {opt.custName ? `${opt.custName} · ` : ''}{opt.site.name}
                {opt.nextDate ? ` (${opt.nextDate})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>{t(locale, 'jobs.jobType')}</Text>
      <View style={styles.chips}>
        {activeJobTypes.map((jt) => {
          const active = jt.id === jobTypeId;
          return (
            <Pressable key={jt.id} onPress={() => setJobTypeId(jt.id)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{jt.translatedName ?? jt.name}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.row2}>
        <View style={styles.col}>
          <Text style={styles.label}>{t(locale, 'jobs.date')}</Text>
          <TextInput value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" style={[styles.input, { minHeight: tokens.minTouchTarget }]} />
        </View>
        <View style={styles.col}>
          <Text style={styles.label}>{t(locale, 'jobs.startTime')}</Text>
          <TextInput value={startTime} onChangeText={setStartTime} placeholder="09:00" style={[styles.input, { minHeight: tokens.minTouchTarget }]} />
        </View>
      </View>

      <Text style={styles.label}>{t(locale, 'jobs.assignedCrew')}</Text>
      {crewCandidates.length === 0 ? (
        <Text style={styles.muted}>{t(locale, 'jobs.noActiveEmployees')}</Text>
      ) : (
        <View style={styles.chips}>
          {crewCandidates.map(({ emp, linkedUser }) => {
            const selected = linkedUser ? selectedUserIds.includes(linkedUser.id) : false;
            const pending = linkedUser && !linkedUser.activatedAt;
            return (
              <Pressable
                key={emp.id}
                disabled={!linkedUser}
                onPress={() => linkedUser && toggleUser(linkedUser.id)}
                style={[styles.chip, selected && styles.chipActive, !linkedUser && styles.chipDisabled]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                  {emp.displayName}
                  {!linkedUser ? ` · ${t(locale, 'jobs.noAccountBadge')}` : pending ? ` · ${t(locale, 'jobs.pendingActivationShort')}` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {isDuplicate ? <Text style={styles.warnText}>{t(locale, 'jobs.duplicateWarning')}</Text> : null}

      <Pressable
        onPress={() => void handleCreate()}
        disabled={submitting || !siteId || !date || selectedUserIds.length === 0}
        style={[
          styles.submitBtn,
          { minHeight: tokens.minTouchTarget },
          (submitting || !siteId || !date || selectedUserIds.length === 0) && styles.disabled,
        ]}
      >
        <Text style={styles.submitText}>
          {submitting ? t(locale, 'common.loading') : t(locale, 'opsLead.dispatchJob')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing[4], gap: spacing[2] },
  title: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  label: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.secondary, marginTop: spacing[1] },
  muted: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  errorText: { fontSize: typography.scale.xs.fontSize, color: colors.status.danger.fg },
  warnText: { fontSize: typography.scale.xs.fontSize, color: colors.status.warning.fg, fontWeight: typography.fontWeights.semibold },
  savedText: { fontSize: typography.scale.xs.fontSize, color: colors.status.completed.fg, fontWeight: typography.fontWeights.semibold },
  input: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, paddingHorizontal: spacing[3], color: colors.text.primary, backgroundColor: colors.surface.surface },
  row2: { flexDirection: 'row', gap: spacing[2] },
  col: { flex: 1, gap: spacing[1] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  chip: { paddingHorizontal: spacing[2], paddingVertical: spacing[1], borderRadius: radii.full, borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.surface.surfaceSubtle },
  chipActive: { backgroundColor: colors.accent.primarySoft, borderColor: colors.accent.primary },
  chipDisabled: { opacity: 0.5 },
  chipText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  chipTextActive: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold },
  submitBtn: { marginTop: spacing[2], backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  submitText: { color: colors.text.inverse, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.sm.fontSize },
  disabled: { opacity: 0.5 },
});
