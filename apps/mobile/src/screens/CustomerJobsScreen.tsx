import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatSekFromOre, t, type JobDto, type SupportedLocale } from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { GroupedChecklistItems } from '../components/GroupedChecklistItems';
import { NotesSection } from '../components/NotesSection';
import { PhotoGalleryStrip } from '../components/PhotoGalleryStrip';
import { JobStatusBadge, OverdueBadge } from '../components/StatusBadge';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { isJobOverdue } from '../services/types';

const POLL_INTERVAL_MS = 20_000;

export interface CustomerJobsScreenProps {
  api: MobileApiClient;
  locale: SupportedLocale;
}

export function CustomerJobsScreen({ api, locale }: CustomerJobsScreenProps) {
  const insets = useSafeAreaInsets();
  const { tokens, cardStyle } = usePlatformTheme();
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [selectedJob, setSelectedJob] = useState<JobDto | null>(null);
  const [signOffComment, setSignOffComment] = useState('');
  const [lastRefreshed, setLastRefreshed] = useState<string>('--:--');
  const [loading, setLoading] = useState(true);
  const [signingOff, setSigningOff] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await api.listJobs();
      setJobs(res.jobs);
      setLastRefreshed(new Date(res.serverTimestamp || Date.now()).toLocaleTimeString());
      if (selectedJob) {
        const detail = await api.getJobDetail(selectedJob.id);
        setSelectedJob(detail.job);
      }
    } finally {
      setLoading(false);
    }
  }, [api, selectedJob]);

  useEffect(() => {
    void loadData();
    const timer = setInterval(() => void loadData(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [loadData, locale]);

  const openJob = async (jobId: string) => {
    const detail = await api.getJobDetail(jobId);
    setSelectedJob(detail.job);
    setSignOffComment('');
    setLastRefreshed(new Date().toLocaleTimeString());
  };

  const handleSignOff = async () => {
    if (!selectedJob) return;
    setSigningOff(true);
    try {
      const res = await api.signOffJob(selectedJob.id, signOffComment.trim() || undefined);
      setSelectedJob(res.job);
      setSignOffComment('');
      await loadData();
    } finally {
      setSigningOff(false);
    }
  };

  const canSignOff =
    selectedJob !== null &&
    selectedJob.requiresSignoff &&
    !selectedJob.signedOffAt &&
    (selectedJob.status === 'awaiting_signoff' || selectedJob.status === 'in_progress');

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{
        paddingHorizontal: tokens.screenHorizontalPadding,
        paddingTop: spacing[4],
        paddingBottom: Math.max(insets.bottom, spacing[6]),
        gap: tokens.sectionGap,
      }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void loadData()} />}
    >
      <View style={styles.refreshBar}>
        <Text style={styles.timestamp}>
          {t(locale, 'customer.lastRefreshed', { time: lastRefreshed })}
        </Text>
        <Pressable
          onPress={() => void loadData()}
          style={[styles.refreshBtn, { minHeight: tokens.minTouchTarget }]}
        >
          <Text style={styles.refreshText}>{t(locale, 'customer.refreshNow')}</Text>
        </Pressable>
      </View>

      {selectedJob ? (
        <View style={styles.detailStack}>
          <Pressable
            onPress={() => setSelectedJob(null)}
            style={[styles.backLink, { minHeight: tokens.minTouchTarget }]}
          >
            <Text style={styles.refreshText}>← {t(locale, 'common.back')}</Text>
          </Pressable>

          <View style={[styles.card, cardStyle]}>
            <View style={styles.rowBetween}>
              <Text style={styles.jobTitle}>
                {selectedJob.scheduledDate}
                {selectedJob.scheduledStartTime ? ` ${selectedJob.scheduledStartTime}` : ''}
              </Text>
              <View style={styles.badgeRow}>
                <JobStatusBadge status={selectedJob.status} locale={locale} />
                {isJobOverdue(selectedJob) ? <OverdueBadge locale={locale} /> : null}
              </View>
            </View>
            <Text style={styles.meta}>
              {(selectedJob.estimatedMinutes ?? 0) > 0
                ? `${t(locale, 'opsLead.estimatedTime')}: ${selectedJob.estimatedMinutes} min · `
                : ''}
              {t(locale, 'customer.exceptionPhotos')}: {selectedJob.photos?.length ?? 0}
            </Text>
            {selectedJob.priceSnapshot ? (
              <Text style={styles.signedText}>
                {t(locale, 'pricing.customerPayable')}:{' '}
                {formatSekFromOre(selectedJob.priceSnapshot.customerPayableOre)}
                {selectedJob.priceSnapshot.isRutEligible
                  ? ` (${t(locale, 'pricing.rutDiscount')}: -${formatSekFromOre(selectedJob.priceSnapshot.rutDiscountOre)})`
                  : ''}
              </Text>
            ) : null}

            {selectedJob.signedOffAt ? (
              <Text style={styles.signedText}>
                {t(locale, 'customer.signedOffAt', {
                  time: new Date(selectedJob.signedOffAt).toLocaleString(),
                })}
              </Text>
            ) : canSignOff ? (
              <View style={styles.signOffBox}>
                <Text style={styles.signOffHint}>{t(locale, 'customer.signOffConfirm')}</Text>
                <TextInput
                  value={signOffComment}
                  onChangeText={setSignOffComment}
                  placeholder={t(locale, 'customer.notes')}
                  placeholderTextColor={colors.text.muted}
                  multiline
                  style={styles.commentInput}
                />
                <Pressable
                  onPress={() => void handleSignOff()}
                  disabled={signingOff}
                  style={[styles.signOffBtn, { minHeight: tokens.minTouchTarget }]}
                >
                  {signingOff ? (
                    <ActivityIndicator color={colors.text.inverse} />
                  ) : (
                    <Text style={styles.signOffBtnText}>
                      {t(locale, 'customer.signOffButton')}
                    </Text>
                  )}
                </Pressable>
              </View>
            ) : null}
          </View>

          <GroupedChecklistItems
            items={selectedJob.items ?? []}
            locale={locale}
            editable={false}
          />

          <PhotoGalleryStrip api={api} photos={selectedJob.photos ?? []} locale={locale} />
          <NotesSection notes={selectedJob.notes ?? []} locale={locale} editable={false} />
        </View>
      ) : jobs.length === 0 ? (
        <View style={[styles.card, cardStyle]}>
          <Text style={styles.meta}>{t(locale, 'common.empty')}</Text>
        </View>
      ) : (
        jobs.map((job) => (
          <Pressable
            key={job.id}
            onPress={() => void openJob(job.id)}
            style={[styles.card, cardStyle, { minHeight: tokens.checklistRowMinHeight }]}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.jobTitle}>
                {job.scheduledDate}
                {job.scheduledStartTime ? ` ${job.scheduledStartTime}` : ''}
              </Text>
              <View style={styles.badgeRow}>
                <JobStatusBadge status={job.status} locale={locale} />
                {isJobOverdue(job) ? <OverdueBadge locale={locale} /> : null}
              </View>
            </View>
            <Text style={styles.meta}>
              Job #{job.id.slice(0, 8)}
              {job.requiresSignoff && job.status === 'awaiting_signoff'
                ? ` · ${t(locale, 'customer.awaitingSignoff')}`
                : ''}
            </Text>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface.canvas },
  refreshBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timestamp: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  refreshBtn: { justifyContent: 'center', paddingHorizontal: spacing[2] },
  refreshText: { color: colors.text.link, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.sm.fontSize },
  detailStack: { gap: spacing[3] },
  backLink: { justifyContent: 'center', alignSelf: 'flex-start' },
  card: { padding: spacing[4], gap: spacing[2] },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing[2] },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  jobTitle: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  meta: { fontSize: typography.scale.sm.fontSize, color: colors.text.secondary },
  signOffBox: { marginTop: spacing[2], padding: spacing[3], borderRadius: radii.md, backgroundColor: colors.status.awaiting_signoff.bg, borderColor: colors.status.awaiting_signoff.border, borderWidth: 1, gap: spacing[2] },
  signOffHint: { color: colors.status.awaiting_signoff.fg, fontSize: typography.scale.sm.fontSize },
  commentInput: { borderWidth: 1, borderColor: colors.border.default, borderRadius: radii.md, padding: spacing[2], backgroundColor: colors.surface.surface, color: colors.text.primary, fontSize: typography.scale.sm.fontSize },
  signOffBtn: { backgroundColor: colors.accent.primary, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  signOffBtnText: { color: colors.text.inverse, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.md.fontSize },
  signedText: { color: colors.status.completed.fg, fontSize: typography.scale.sm.fontSize, fontWeight: typography.fontWeights.semibold },
});
