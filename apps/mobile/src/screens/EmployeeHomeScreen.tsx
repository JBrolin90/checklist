import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, type JobDto, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { JobStatusBadge, OverdueBadge } from '../components/StatusBadge';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { purgeExpiredSyncedPhotos } from '../services/photo-sandbox';
import { isJobOverdue } from '../services/types';

export interface EmployeeHomeScreenProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  onSelectJob: (job: JobDto) => void;
}

export function EmployeeHomeScreen({ api, locale, onSelectJob }: EmployeeHomeScreenProps) {
  const insets = useSafeAreaInsets();
  const { tokens, cardStyle } = usePlatformTheme();
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unsyncedCount, setUnsyncedCount] = useState(0);

  const loadJobs = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [res, photoStats] = await Promise.all([
        api.getMyJobsToday(),
        purgeExpiredSyncedPhotos().catch(() => ({ totalTracked: 0, pendingUnsyncedCount: 0, purgedCount: 0 })),
      ]);
      setJobs(res.jobs);
      setUnsyncedCount(photoStats.pendingUnsyncedCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'error.networkError'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, locale]);

  useEffect(() => {
    void loadJobs(false);
  }, [loadJobs]);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{
        paddingHorizontal: tokens.screenHorizontalPadding,
        paddingTop: spacing[4],
        paddingBottom: Math.max(insets.bottom, spacing[6]),
        gap: tokens.sectionGap,
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void loadJobs(true)} />
      }
    >
      {unsyncedCount > 0 ? (
        <View style={styles.warnBanner}>
          <Text style={styles.warnText}>
            {t(locale, 'employee.photoPendingWarning')} ({unsyncedCount})
          </Text>
        </View>
      ) : null}

      <View style={styles.headerRow}>
        <Text style={[styles.sectionTitle, { fontFamily: tokens.fontFamily }]}>
          {t(locale, 'employee.todayJobs')}
        </Text>
        <Pressable
          onPress={() => void loadJobs(true)}
          style={[styles.refreshBtn, { minHeight: tokens.minTouchTarget }]}
        >
          <Text style={styles.refreshText}>{t(locale, 'customer.refreshNow')}</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {loading ? (
        <ActivityIndicator color={colors.accent.primary} style={styles.loader} />
      ) : jobs.length === 0 ? (
        <View style={[styles.emptyCard, cardStyle]}>
          <Text style={styles.emptyText}>{t(locale, 'employee.noJobsToday')}</Text>
        </View>
      ) : (
        jobs.map((job) => {
          const total = job.items?.length ?? 0;
          const done = job.items?.filter((i) => i.isCompleted).length ?? 0;
          const overdue = isJobOverdue(job);
          return (
            <Pressable
              key={job.id}
              onPress={() => onSelectJob(job)}
              style={[styles.jobCard, cardStyle, { minHeight: tokens.checklistRowMinHeight }]}
            >
              <View style={styles.jobHeader}>
                <Text style={[styles.jobDate, { fontFamily: tokens.fontFamily }]}>
                  {job.scheduledDate}
                  {job.scheduledStartTime ? ` ${job.scheduledStartTime}` : ''}
                </Text>
                <View style={styles.badges}>
                  <JobStatusBadge status={job.status} locale={locale} />
                  {overdue ? <OverdueBadge locale={locale} /> : null}
                </View>
              </View>
              <Text style={styles.jobMeta}>
                Job #{job.id.slice(0, 8)} · {done}/{total}
                {(job.estimatedMinutes ?? 0) > 0 ? ` · ${job.estimatedMinutes} min` : ''}
              </Text>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  warnBanner: {
    backgroundColor: colors.status.warning.bg,
    borderColor: colors.status.warning.border,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing[3],
  },
  warnText: { color: colors.status.warning.fg, fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: typography.scale.lg.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  refreshBtn: { justifyContent: 'center', paddingHorizontal: spacing[3] },
  refreshText: { color: colors.text.link, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.sm.fontSize },
  errorText: { color: colors.status.danger.fg, fontSize: typography.scale.sm.fontSize },
  loader: { marginTop: spacing[6] },
  emptyCard: { padding: spacing[5], alignItems: 'center' },
  emptyText: { color: colors.text.muted, fontSize: typography.scale.md.fontSize },
  jobCard: { padding: spacing[4], gap: spacing[2] },
  jobHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing[2] },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  jobDate: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  jobMeta: { fontSize: typography.scale.sm.fontSize, color: colors.text.secondary },
});
