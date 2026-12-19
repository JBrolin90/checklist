import { useState } from 'react';
import { formatSekFromOre, type JobDto, type JobTypeDto, type SiteDto } from '@checklist/shared';
import { RefreshBar } from '../../components/RefreshBar.js';
import { JobStatusBadge, OverdueBadge } from '../../components/StatusBadge.js';
import { useLocale } from '../../context/LocaleContext.js';
import { isJobOverdue } from './jobs-dispatch-helpers.js';

export interface JobsLiveMonitorCardProps {
  jobs: JobDto[];
  monitorScope: 'active' | 'date';
  onMonitorScopeChange: (scope: 'active' | 'date') => void;
  monitorDate: string;
  onMonitorDateChange: (date: string) => void;
  siteById: Map<string, SiteDto>;
  jtById: Map<string, JobTypeDto>;
  onSelectJob: (jobId: string) => void;
  onDeleteJob?: (jobId: string) => Promise<void>;
  lastRefreshedAt: Date | null;
  refreshing: boolean;
  secondsUntilNext: number;
  onRefresh: () => Promise<void>;
}

export function JobsLiveMonitorCard({
  jobs,
  monitorScope,
  onMonitorScopeChange,
  monitorDate,
  onMonitorDateChange,
  siteById,
  jtById,
  onSelectJob,
  onDeleteJob,
  lastRefreshedAt,
  refreshing,
  secondsUntilNext,
  onRefresh,
}: JobsLiveMonitorCardProps) {
  const { t } = useLocale();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const rowBtnStyle = {
    background: 'none',
    border: 'none',
    padding: 0,
    cursor: 'pointer',
    color: 'inherit',
    textAlign: 'left' as const,
  };

  const handleConfirmDelete = async (jobId: string) => {
    if (!onDeleteJob) return;
    setDeletingId(jobId);
    try {
      await onDeleteJob(jobId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <h3 style={{ margin: 0 }}>{t('opsLead.liveMonitor')}</h3>
        <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <select
            className="cl-select"
            style={{ width: 'auto' }}
            aria-label={t('opsLead.liveMonitor')}
            value={monitorScope}
            onChange={(e) => onMonitorScopeChange(e.target.value as 'active' | 'date')}
          >
            <option value="active">{t('jobs.scopeActiveToday')}</option>
            <option value="date">{t('jobs.scopeByDate')}</option>
          </select>
          {monitorScope === 'date' && (
            <input
              type="date"
              className="cl-input"
              style={{ width: 'auto' }}
              aria-label={t('jobs.date')}
              value={monitorDate}
              onChange={(e) => onMonitorDateChange(e.target.value)}
            />
          )}
        </div>
      </div>
      <RefreshBar
        lastRefreshedAt={lastRefreshedAt}
        refreshing={refreshing}
        secondsUntilNext={secondsUntilNext}
        onRefresh={onRefresh}
      />
      {jobs.length === 0 ? (
        <div className="cl-muted">
          {t(monitorScope === 'active' ? 'jobs.noActiveJobs' : 'jobs.noScheduledJobs')}
        </div>
      ) : (
        <ul className="cl-list">
          {jobs.map((job) => {
            const sName = siteById.get(job.siteId)?.name ?? job.siteId.slice(0, 8);
            const jt = jtById.get(job.jobTypeId);
            const jtName = jt?.translatedName ?? jt?.name ?? '';
            return (
              <li key={job.id} className="cl-list-item cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="cl-row"
                  style={{ ...rowBtnStyle, flexWrap: 'wrap', gap: 8, flex: 1, minWidth: 200 }}
                  onClick={() => onSelectJob(job.id)}
                >
                  <strong>{job.scheduledDate}{job.scheduledStartTime ? ` ${job.scheduledStartTime}` : ''}</strong>
                  <span>{sName}</span>
                  {jtName && <span className="cl-muted">· {jtName}</span>}
                  <JobStatusBadge status={job.status} />
                  {isJobOverdue(job) && <OverdueBadge />}
                </button>
                <span className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {(job.estimatedMinutes ?? 0) > 0 && (
                    <span className="cl-badge">{t('opsLead.estimatedTime')}: {job.estimatedMinutes} min</span>
                  )}
                  {job.priceSnapshot && (
                    <span className="cl-badge cl-badge-accent">{formatSekFromOre(job.priceSnapshot.customerPayableOre)}</span>
                  )}
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => onSelectJob(job.id)}>
                    {t('jobs.viewChecklist')}
                  </button>
                  {onDeleteJob && job.status === 'scheduled' && (
                    confirmDeleteId === job.id ? (
                      <>
                        <span className="cl-muted" style={{ fontSize: 'var(--cl-text-xs)' }}>
                          {t('jobs.confirmDelete')}
                        </span>
                        <button
                          type="button"
                          className="cl-btn cl-btn-sm cl-btn-danger"
                          disabled={deletingId === job.id}
                          onClick={() => void handleConfirmDelete(job.id)}
                        >
                          {t('common.confirm')}
                        </button>
                        <button
                          type="button"
                          className="cl-btn cl-btn-sm"
                          disabled={deletingId === job.id}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          {t('common.cancel')}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="cl-btn cl-btn-sm cl-btn-danger"
                        onClick={() => setConfirmDeleteId(job.id)}
                      >
                        {t('common.delete')}
                      </button>
                    )
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
