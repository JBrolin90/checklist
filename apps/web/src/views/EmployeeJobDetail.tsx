import { useCallback, useState } from 'react';
import type { JobDto, JobSseEvent, SupportedLocale } from '@checklist/shared';
import { api } from '../api/endpoints.js';
import { NotesPanel } from '../components/NotesPanel.js';
import { PhotoGallery } from '../components/PhotoGallery.js';
import { JobStatusBadge } from '../components/StatusBadge.js';
import { useAuth } from '../context/AuthContext.js';
import { useLocale } from '../context/LocaleContext.js';
import { useJobSse } from '../hooks/useJobSse.js';

export interface EmployeeJobDetailProps {
  job: JobDto;
  onJobUpdated: (next: JobDto) => void;
}

export function EmployeeJobDetail({ job, onJobUpdated }: EmployeeJobDetailProps) {
  const { user } = useAuth();
  const { locale, t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reloadDetail = useCallback(async () => {
    const res = await api.getJob(job.id);
    onJobUpdated(res.job);
  }, [job.id, onJobUpdated]);

  const handleSseEvent = useCallback(
    (event: JobSseEvent) => {
      if (event.type === 'heartbeat') return;
      if (event.type === 'item_toggled') {
        onJobUpdated({
          ...job,
          items: (job.items ?? []).map((item) =>
            item.id === event.item.id
              ? {
                  ...item,
                  isCompleted: event.item.isCompleted,
                  completedByUserId: event.item.completedByUserId,
                  completedAt: event.item.completedAt,
                  version: event.item.version,
                }
              : item,
          ),
        });
        return;
      }
      if (event.type === 'photo_added') {
        const exists = (job.photos ?? []).some((p) => p.id === event.photo.id);
        if (!exists) {
          onJobUpdated({ ...job, photos: [...(job.photos ?? []), event.photo] });
        }
        return;
      }
      void reloadDetail();
    },
    [job, onJobUpdated, reloadDetail],
  );

  const sseStatus = useJobSse(job.id, handleSseEvent);

  const activeTimeEntry = (job.timeEntries ?? []).find(
    (entry) => entry.employeeUserId === user?.id && entry.stoppedAt === null,
  );

  const handleTimeAction = async (action: 'start' | 'stop') => {
    setBusy(true);
    setError(null);
    try {
      await api.recordTime(job.id, action);
      await reloadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleItem = async (itemId: string, nextCompleted: boolean) => {
    setError(null);
    try {
      const res = await api.toggleItem(job.id, itemId, nextCompleted);
      onJobUpdated({
        ...job,
        status: job.status === 'scheduled' ? 'in_progress' : job.status,
        items: (job.items ?? []).map((it) =>
          it.id === itemId ? { ...it, ...res.item, translatedText: it.translatedText, translated: it.translated } : it,
        ),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleAddNote = async (text: string, sourceLanguage: SupportedLocale) => {
    const res = await api.addNote(job.id, { originalText: text, sourceLanguage });
    onJobUpdated({ ...job, notes: [...(job.notes ?? []), res.note] });
  };

  const handleUploadPhoto = async (blob: Blob) => {
    const res = await api.uploadPhoto(job.id, blob);
    onJobUpdated({ ...job, photos: [...(job.photos ?? []), res.photo] });
  };

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between">
        <div className="cl-row">
          <JobStatusBadge status={job.status} />
          <span className="cl-muted">
            {sseStatus === 'connected'
              ? t('employee.peerLiveConnected')
              : t('employee.peerReconnecting')}
          </span>
        </div>

        <div className="cl-row">
          {!activeTimeEntry ? (
            <button
              type="button"
              className="cl-btn cl-btn-primary"
              disabled={busy}
              onClick={() => void handleTimeAction('start')}
            >
              {t('employee.startJob')}
            </button>
          ) : (
            <button
              type="button"
              className="cl-btn cl-btn-danger"
              disabled={busy}
              onClick={() => void handleTimeAction('stop')}
            >
              {t('employee.stopJob')}
            </button>
          )}
        </div>
      </div>

      {error && <div className="cl-error">{error}</div>}

      <div className="cl-stack">
        {(job.items ?? []).map((item) => (
          <label key={item.id} className="cl-check-row">
            <input
              type="checkbox"
              checked={item.isCompleted}
              onChange={(e) => void handleToggleItem(item.id, e.target.checked)}
            />
            <div className="cl-stack" style={{ gap: 'var(--cl-space-1)', flex: 1 }}>
              <span
                style={{
                  textDecoration: item.isCompleted ? 'line-through' : 'none',
                  color: item.isCompleted
                    ? 'var(--cl-color-text-muted)'
                    : 'var(--cl-color-text-primary)',
                }}
              >
                {item.translatedText ?? item.sourceText}
              </span>
              {item.translated === false && item.sourceLanguage !== locale && (
                <span className="cl-muted">{t('customer.untranslatedIndicator')}</span>
              )}
            </div>
          </label>
        ))}
      </div>

      <NotesPanel notes={job.notes ?? []} canAdd onAddNote={handleAddNote} />
      <PhotoGallery photos={job.photos ?? []} canUpload onUpload={handleUploadPhoto} />
    </div>
  );
}
