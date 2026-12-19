import { useCallback, useEffect, useState } from 'react';
import { formatSekFromOre, type JobDto, type UserDto } from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { ChecklistSectionList } from '../../components/ChecklistSectionList.js';
import { NotesPanel } from '../../components/NotesPanel.js';
import { PhotoGallery } from '../../components/PhotoGallery.js';
import { JobStatusBadge, OverdueBadge } from '../../components/StatusBadge.js';
import { TranslationProgressBanner } from '../../components/TranslationProgressBanner.js';
import { useLocale } from '../../context/LocaleContext.js';
import { isJobOverdue } from './jobs-dispatch-helpers.js';

export interface JobChecklistModalProps {
  jobId: string;
  siteName?: string;
  customerName?: string;
  jobTypeName?: string;
  usersById: Map<string, UserDto>;
  onClose: () => void;
}

export function JobChecklistModal({
  jobId,
  siteName,
  customerName,
  jobTypeName,
  usersById,
  onClose,
}: JobChecklistModalProps) {
  const { locale, t } = useLocale();
  const [detail, setDetail] = useState<JobDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getJob(jobId);
      setDetail(res.job);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setLoading(false);
    }
  }, [jobId, locale, t]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const items = detail?.items ?? [];
  const completedCount = items.filter((i) => i.isCompleted).length;
  const crewNames = (detail?.assignments ?? [])
    .map((a) => usersById.get(a.employeeUserId)?.displayName ?? a.employeeUserId.slice(0, 8))
    .join(', ');

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 820, width: '100%', maxHeight: '92vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0 }}>{t('jobs.checklistModalTitle')}</h2>
            {detail && <JobStatusBadge status={detail.status} />}
            {detail && isJobOverdue(detail) && <OverdueBadge />}
            {detail && (
              <span className="cl-badge">
                {completedCount}/{items.length}
              </span>
            )}
          </div>
          <div className="cl-row" style={{ gap: 6 }}>
            <button type="button" className="cl-btn cl-btn-sm" disabled={loading} onClick={() => void loadDetail()}>
              {t('customer.refreshNow')}
            </button>
            <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
              {t('common.close')}
            </button>
          </div>
        </div>

        {error && <div className="cl-error">{error}</div>}
        {loading && !detail && <TranslationProgressBanner label={t('common.loading')} />}

        {detail && (
          <>
            <div className="cl-list-item cl-stack" style={{ gap: 6 }}>
              <div className="cl-row" style={{ gap: 10, flexWrap: 'wrap' }}>
                <strong>
                  {detail.scheduledDate}
                  {detail.scheduledStartTime ? ` ${detail.scheduledStartTime}` : ''}
                </strong>
                {siteName && <span>{siteName}</span>}
                {customerName && <span className="cl-muted">({customerName})</span>}
                {jobTypeName && <span className="cl-badge">{jobTypeName}</span>}
                {(detail.estimatedMinutes ?? 0) > 0 && (
                  <span className="cl-badge">
                    {t('opsLead.estimatedTime')}: {detail.estimatedMinutes} min
                  </span>
                )}
              </div>
              {crewNames && (
                <div className="cl-muted">
                  <strong>{t('jobs.assignedCrew')}:</strong> {crewNames}
                </div>
              )}
              {detail.priceSnapshot && (
                <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <span className="cl-badge">
                    {t('pricing.grossTotal')}: {formatSekFromOre(detail.priceSnapshot.grossTotalOre)}
                  </span>
                  {detail.priceSnapshot.isRutEligible && (
                    <span className="cl-badge">
                      {t('pricing.rutDiscount')}: -{formatSekFromOre(detail.priceSnapshot.rutDiscountOre)}
                    </span>
                  )}
                  <strong className="cl-badge cl-badge-accent">
                    {t('pricing.customerPayable')}: {formatSekFromOre(detail.priceSnapshot.customerPayableOre)}
                  </strong>
                </div>
              )}
            </div>

            {items.length === 0 ? (
              <div className="cl-muted">{t('jobs.emptyChecklist')}</div>
            ) : (
              <ChecklistSectionList items={items} locale={locale} />
            )}

            {(detail.notes?.length ?? 0) > 0 && <NotesPanel notes={detail.notes ?? []} />}
            {(detail.photos?.length ?? 0) > 0 && <PhotoGallery photos={detail.photos ?? []} />}

            {detail.signedOffAt && (
              <div className="cl-banner-info">
                {t('customer.signedOffAt', {
                  time: new Date(detail.signedOffAt).toLocaleString(),
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
