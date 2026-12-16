import { useCallback, useEffect, useState } from 'react';
import { formatSekFromOre, type JobDto } from '@checklist/shared';
import { api } from '../api/endpoints.js';
import { ChecklistSectionList } from '../components/ChecklistSectionList.js';
import { NotesPanel } from '../components/NotesPanel.js';
import { PhotoGallery } from '../components/PhotoGallery.js';
import { RefreshBar } from '../components/RefreshBar.js';
import { JobStatusBadge } from '../components/StatusBadge.js';
import { useLocale } from '../context/LocaleContext.js';
import { useAutoRefresh } from '../hooks/useAutoRefresh.js';

export function CustomerView() {
  const { locale, t } = useLocale();
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [detail, setDetail] = useState<JobDto | null>(null);
  const [signOffComment, setSignOffComment] = useState('');
  const [signingOff, setSigningOff] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const listRes = await api.listJobs();
      setJobs(listRes.jobs);
      const targetId =
        selectedJobId && listRes.jobs.some((j) => j.id === selectedJobId)
          ? selectedJobId
          : (listRes.jobs[0]?.id ?? null);
      setSelectedJobId(targetId);

      if (targetId) {
        const detailRes = await api.getJob(targetId);
        setDetail(detailRes.job);
      } else {
        setDetail(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [selectedJobId, t]);

  const { lastRefreshedAt, refreshing, secondsUntilNext, refreshNow } = useAutoRefresh(
    loadData,
    20_000,
    true,
  );

  useEffect(() => {
    void refreshNow();
  }, [locale, refreshNow]);

  const handleSelectJob = async (jobId: string) => {
    setSelectedJobId(jobId);
    try {
      const detailRes = await api.getJob(jobId);
      setDetail(detailRes.job);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleSignOff = async () => {
    if (!detail) return;
    setSigningOff(true);
    setError(null);
    try {
      await api.signOffJob(detail.id, signOffComment.trim() || undefined);
      setSignOffComment('');
      await refreshNow();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSigningOff(false);
    }
  };

  const canSignOff =
    detail !== null &&
    detail.requiresSignoff === true &&
    (detail.status === 'awaiting_signoff' || detail.status === 'in_progress');

  const completedCount = (detail?.items ?? []).filter((i) => i.isCompleted).length;
  const totalCount = (detail?.items ?? []).length;

  return (
    <div className="cl-stack">
      <h2 style={{ margin: 0 }}>{t('customer.liveProgress')}</h2>

      <RefreshBar
        lastRefreshedAt={lastRefreshedAt}
        refreshing={refreshing}
        secondsUntilNext={secondsUntilNext}
        onRefresh={refreshNow}
      />

      {error && <div className="cl-error">{error}</div>}

      {jobs.length === 0 ? (
        <div className="cl-card">
          <p className="cl-muted" style={{ margin: 0 }}>
            {t('common.empty')}
          </p>
        </div>
      ) : (
        <div className="cl-row">
          {jobs.map((job) => (
            <button
              key={job.id}
              type="button"
              className={`cl-btn ${job.id === selectedJobId ? 'cl-btn-primary' : ''}`}
              onClick={() => void handleSelectJob(job.id)}
            >
              <span>{job.scheduledDate}</span>
              <JobStatusBadge status={job.status} />
            </button>
          ))}
        </div>
      )}

      {detail && (
        <div className="cl-card cl-stack">
          <div className="cl-row-between">
            <div className="cl-row">
              <strong>{detail.scheduledDate}</strong>
              <JobStatusBadge status={detail.status} />
              {(detail.estimatedMinutes ?? 0) > 0 && (
                <span className="cl-badge">
                  {t('opsLead.estimatedTime')}: {detail.estimatedMinutes} min
                </span>
              )}
            </div>
            <span className="cl-muted">
              {completedCount}/{totalCount}
            </span>
          </div>

          {detail.priceSnapshot && (
            <div className="cl-list-item cl-row-between">
              <div className="cl-row">
                <span className="cl-badge">
                  {t('pricing.grossTotal')}: {formatSekFromOre(detail.priceSnapshot.grossTotalOre)}
                </span>
                {detail.priceSnapshot.isRutEligible && (
                  <span className="cl-badge">
                    {t('pricing.rutDiscount')}: -{formatSekFromOre(detail.priceSnapshot.rutDiscountOre)}
                  </span>
                )}
              </div>
              <strong className="cl-badge cl-badge-accent">
                {t('pricing.customerPayable')}: {formatSekFromOre(detail.priceSnapshot.customerPayableOre)}
              </strong>
            </div>
          )}

          <ChecklistSectionList items={detail.items ?? []} locale={locale} />

          <NotesPanel notes={detail.notes ?? []} />
          <PhotoGallery photos={detail.photos ?? []} />

          {detail.signedOffAt && (
            <div className="cl-banner-info">
              {t('customer.signedOffAt', {
                time: new Date(detail.signedOffAt).toLocaleString(),
              })}
            </div>
          )}

          {canSignOff && (
            <div className="cl-list-item cl-stack">
              <h3 style={{ margin: 0 }}>{t('customer.signOffTitle')}</h3>
              <p className="cl-muted" style={{ margin: 0 }}>
                {t('customer.signOffConfirm')}
              </p>
              <textarea
                className="cl-textarea"
                placeholder={t('customer.notes')}
                value={signOffComment}
                onChange={(e) => setSignOffComment(e.target.value)}
              />
              <div>
                <button
                  type="button"
                  className="cl-btn cl-btn-primary"
                  disabled={signingOff}
                  onClick={() => void handleSignOff()}
                >
                  {signingOff ? t('common.loading') : t('customer.signOffButton')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
