import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  formatSekFromOre,
  t,
  type JobDto,
  type SupportedLocale,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import { isJobOverdue } from '../services/types';
import { GroupedChecklistItems } from './GroupedChecklistItems';
import { NotesSection } from './NotesSection';
import { PhotoGalleryStrip } from './PhotoGalleryStrip';
import { JobStatusBadge, OverdueBadge } from './StatusBadge';

export interface OpsJobChecklistModalProps {
  jobId: string | null;
  siteName: string;
  jobTypeName: string;
  api: MobileApiClient;
  locale: SupportedLocale;
  onClose: () => void;
}

export function OpsJobChecklistModal({
  jobId,
  siteName,
  jobTypeName,
  api,
  locale,
  onClose,
}: OpsJobChecklistModalProps) {
  const { tokens } = usePlatformTheme();
  const [job, setJob] = useState<JobDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) {
      setJob(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    void api
      .getJobDetail(jobId)
      .then((res) => {
        if (active) setJob(res.job);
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
  }, [api, jobId, locale]);

  const completedCount = (job?.items ?? []).filter((i) => i.isCompleted).length;
  const totalCount = (job?.items ?? []).length;
  const crewNames = (job?.assignments ?? [])
    .map((a) => a.employeeDisplayName ?? a.employeeUserId.slice(0, 8))
    .join(', ');

  return (
    <Modal visible={jobId !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text numberOfLines={1} style={styles.title}>
                {t(locale, 'jobs.checklistModalTitle')}
              </Text>
              <Text numberOfLines={1} style={styles.subtitle}>
                {siteName}
                {jobTypeName ? ` · ${jobTypeName}` : ''}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { minHeight: tokens.minTouchTarget }]}
            >
              <Text style={styles.closeText}>{t(locale, 'common.close')}</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            {loading ? <ActivityIndicator color={colors.accent.primary} /> : null}
            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            {job ? (
              <>
                <View style={styles.summaryBox}>
                  <View style={styles.rowWrap}>
                    <Text style={styles.dateText}>
                      {job.scheduledDate}
                      {job.scheduledStartTime ? ` ${job.scheduledStartTime}` : ''}
                    </Text>
                    <JobStatusBadge status={job.status} locale={locale} />
                    {isJobOverdue(job) ? <OverdueBadge locale={locale} /> : null}
                  </View>
                  <Text style={styles.metaText}>
                    {completedCount}/{totalCount}
                    {(job.estimatedMinutes ?? 0) > 0
                      ? ` · ${t(locale, 'opsLead.estimatedTime')}: ${job.estimatedMinutes} min`
                      : ''}
                    {job.priceSnapshot
                      ? ` · ${formatSekFromOre(job.priceSnapshot.customerPayableOre)}`
                      : ''}
                  </Text>
                  {crewNames ? (
                    <Text style={styles.metaText}>
                      {t(locale, 'jobs.assignedCrew')}: {crewNames}
                    </Text>
                  ) : null}
                </View>

                {totalCount === 0 ? (
                  <Text style={styles.metaText}>{t(locale, 'jobs.emptyChecklist')}</Text>
                ) : (
                  <GroupedChecklistItems items={job.items ?? []} locale={locale} editable={false} />
                )}

                <PhotoGalleryStrip api={api} photos={job.photos ?? []} locale={locale} />
                <NotesSection notes={job.notes ?? []} locale={locale} editable={false} />
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.surface.overlay, justifyContent: 'center', padding: spacing[3] },
  card: { maxHeight: '90%', backgroundColor: colors.surface.surface, borderRadius: radii.lg, overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
    gap: spacing[2],
  },
  headerText: { flex: 1, gap: 2 },
  title: { fontSize: typography.scale.lg.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  subtitle: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  closeBtn: { justifyContent: 'center', paddingHorizontal: spacing[3], borderRadius: radii.md, borderWidth: 1, borderColor: colors.border.default },
  closeText: { fontSize: typography.scale.xs.fontSize, fontWeight: typography.fontWeights.semibold, color: colors.text.primary },
  body: { padding: spacing[4], gap: spacing[3] },
  summaryBox: { backgroundColor: colors.surface.surfaceSubtle, borderRadius: radii.md, padding: spacing[3], gap: spacing[1] },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[2] },
  dateText: { fontSize: typography.scale.md.fontSize, fontWeight: typography.fontWeights.bold, color: colors.text.primary },
  metaText: { fontSize: typography.scale.xs.fontSize, color: colors.text.secondary },
  errorText: { fontSize: typography.scale.sm.fontSize, color: colors.status.danger.fg },
});
