import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  t,
  type JobChecklistItemDto,
  type JobDto,
  type JobSseEvent,
  type SupportedLocale,
} from '@checklist/shared';
import { colors, radii, spacing, typography } from '@checklist/ui-design';
import { GroupedChecklistItems } from '../components/GroupedChecklistItems';
import { NotesSection } from '../components/NotesSection';
import { PhotoCaptureModal } from '../components/PhotoCaptureModal';
import { JobStatusBadge } from '../components/StatusBadge';
import { usePlatformTheme } from '../hooks/usePlatformTheme';
import type { MobileApiClient } from '../services/api-client';
import {
  getUnsyncedPhotos,
  markPhotoSynced,
  savePhotoToSandbox,
  type PhotoManifestEntry,
} from '../services/photo-sandbox';
import { subscribeJobEvents, type SseConnectionState } from '../services/sse-client';

export interface EmployeeJobScreenProps {
  api: MobileApiClient;
  locale: SupportedLocale;
  initialJob: JobDto;
  currentUserId: string;
}

export function EmployeeJobScreen({
  api,
  locale,
  initialJob,
  currentUserId,
}: EmployeeJobScreenProps) {
  const insets = useSafeAreaInsets();
  const { tokens, cardStyle } = usePlatformTheme();
  const [job, setJob] = useState<JobDto>(initialJob);
  const [sseState, setSseState] = useState<SseConnectionState>('connecting');
  const [noteTarget, setNoteTarget] = useState<JobChecklistItemDto | null>(null);
  const [photoTarget, setPhotoTarget] = useState<JobChecklistItemDto | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [unsynced, setUnsynced] = useState<PhotoManifestEntry[]>([]);
  const [busyTime, setBusyTime] = useState(false);

  const refreshJob = useCallback(async () => {
    const [detail, pending] = await Promise.all([
      api.getJobDetail(initialJob.id),
      getUnsyncedPhotos(initialJob.id).catch(() => []),
    ]);
    setJob(detail.job);
    setUnsynced(pending);
  }, [api, initialJob.id]);

  useEffect(() => {
    void refreshJob();
  }, [refreshJob, locale]);

  useEffect(() => {
    const handleEvent = (ev: JobSseEvent) => {
      if (ev.type === 'heartbeat') return;
      if (ev.type === 'item_toggled') {
        setJob((prev) => ({
          ...prev,
          items: prev.items?.map((i) => (i.id === ev.item.id ? { ...i, ...ev.item } : i)),
        }));
      } else if (ev.type === 'job_status_changed') {
        setJob((prev) => ({ ...prev, status: ev.status }));
      } else if (ev.type === 'note_added' || ev.type === 'photo_added' || ev.type === 'time_entry_updated') {
        void refreshJob();
      }
    };

    return subscribeJobEvents({
      baseUrl: api.getBaseUrl(),
      jobId: initialJob.id,
      getAccessToken: () => api.getAccessToken(),
      onEvent: handleEvent,
      onStateChange: setSseState,
    });
  }, [api, initialJob.id, refreshJob]);

  const activeTimeEntry = job.timeEntries?.find(
    (entry) => entry.employeeUserId === currentUserId && entry.stoppedAt === null,
  );

  const handleTimeAction = async (action: 'start' | 'stop') => {
    setBusyTime(true);
    try {
      await api.recordTimeAction(job.id, action, { source: 'manual_mobile' });
      await refreshJob();
    } finally {
      setBusyTime(false);
    }
  };

  const handleToggleItem = async (item: JobChecklistItemDto) => {
    const nextCompleted = !item.isCompleted;
    setJob((prev) => ({
      ...prev,
      items: prev.items?.map((i) => (i.id === item.id ? { ...i, isCompleted: nextCompleted } : i)),
    }));
    await api.toggleChecklistItem(job.id, item.id, nextCompleted);
  };

  const handlePhotoCaptured = async (sourceUri: string) => {
    setUploadingPhoto(true);
    try {
      const entry = await savePhotoToSandbox(sourceUri, job.id, photoTarget?.id ?? null);
      try {
        await api.uploadJobPhoto(job.id, entry.localUri, entry.jobChecklistItemId);
        await markPhotoSynced(entry.photoId);
      } catch {
        // Remains unsynced in sandbox; warning banner will alert employee
      }
      await refreshJob();
    } finally {
      setUploadingPhoto(false);
      setPhotoTarget(null);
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
    >
      {unsynced.length > 0 ? (
        <View style={styles.warnBanner}>
          <Text style={styles.warnText}>
            {t(locale, 'employee.photoPendingWarning')} ({unsynced.length})
          </Text>
        </View>
      ) : null}

      <View style={[styles.summaryCard, cardStyle]}>
        <View style={styles.rowBetween}>
          <JobStatusBadge status={job.status} locale={locale} />
          <Text style={styles.liveText}>
            {sseState === 'connected'
              ? t(locale, 'employee.peerLiveConnected')
              : t(locale, 'employee.peerReconnecting')}
          </Text>
        </View>
        <View style={styles.timeActions}>
          <Pressable
            onPress={() => void handleTimeAction(activeTimeEntry ? 'stop' : 'start')}
            disabled={busyTime}
            style={[
              styles.timeBtn,
              activeTimeEntry ? styles.stopBtn : styles.startBtn,
              { minHeight: tokens.minTouchTarget },
            ]}
          >
            {busyTime ? (
              <ActivityIndicator color={colors.text.inverse} />
            ) : (
              <Text style={styles.timeBtnText}>
                {activeTimeEntry ? t(locale, 'employee.stopJob') : t(locale, 'employee.startJob')}
              </Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => {
              setPhotoTarget(null);
              setCameraOpen(true);
            }}
            style={[styles.photoBtn, { minHeight: tokens.minTouchTarget }]}
          >
            <Text style={styles.photoBtnText}>
              {uploadingPhoto ? t(locale, 'employee.photoUploading') : t(locale, 'employee.addPhoto')}
            </Text>
          </Pressable>
        </View>
        <Text style={styles.immutableHint}>
          {(job.estimatedMinutes ?? 0) > 0
            ? `${t(locale, 'opsLead.estimatedTime')}: ${job.estimatedMinutes} min · `
            : ''}
          {t(locale, 'customer.exceptionPhotos')}: {job.photos?.length ?? 0} · {t(locale, 'employee.photoImmutableHint')}
        </Text>
      </View>

      <GroupedChecklistItems
        items={job.items ?? []}
        locale={locale}
        editable
        onToggle={(target) => void handleToggleItem(target)}
        onAddNote={(target) => setNoteTarget(target)}
        onAddPhoto={(target) => {
          setPhotoTarget(target);
          setCameraOpen(true);
        }}
      />

      <NotesSection
        notes={job.notes ?? []}
        locale={locale}
        editable
        targetItemLabel={noteTarget?.translatedText ?? noteTarget?.sourceText ?? null}
        onClearTargetItem={() => setNoteTarget(null)}
        onSubmitNote={async (text) => {
          await api.addJobNote(job.id, {
            jobChecklistItemId: noteTarget?.id ?? null,
            sourceLanguage: locale,
            originalText: text,
          });
          setNoteTarget(null);
          await refreshJob();
        }}
      />

      <PhotoCaptureModal
        visible={cameraOpen}
        locale={locale}
        onClose={() => setCameraOpen(false)}
        onCaptured={handlePhotoCaptured}
      />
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
  summaryCard: { padding: spacing[4], gap: spacing[3] },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  liveText: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  timeActions: { flexDirection: 'row', gap: spacing[2] },
  timeBtn: { flex: 1, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  startBtn: { backgroundColor: colors.accent.primary },
  stopBtn: { backgroundColor: colors.status.warning.solid },
  timeBtnText: { color: colors.text.inverse, fontWeight: typography.fontWeights.bold, fontSize: typography.scale.sm.fontSize },
  photoBtn: {
    flex: 1,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.accent.primary,
    backgroundColor: colors.accent.primaryMuted,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing[2],
  },
  photoBtnText: { color: colors.accent.primary, fontWeight: typography.fontWeights.semibold, fontSize: typography.scale.xs.fontSize },
  immutableHint: { fontSize: typography.scale.xs.fontSize, color: colors.text.muted },
  list: { gap: spacing[2] },
});
