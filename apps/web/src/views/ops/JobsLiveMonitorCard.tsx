import { formatSekFromOre, type JobDto, type JobTypeDto, type SiteDto } from '@checklist/shared';
import { RefreshBar } from '../../components/RefreshBar.js';
import { JobStatusBadge } from '../../components/StatusBadge.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface JobsLiveMonitorCardProps {
  jobs: JobDto[];
  monitorDate: string;
  onMonitorDateChange: (date: string) => void;
  siteById: Map<string, SiteDto>;
  jtById: Map<string, JobTypeDto>;
  lastRefreshedAt: Date | null;
  refreshing: boolean;
  secondsUntilNext: number;
  onRefresh: () => Promise<void>;
}

export function JobsLiveMonitorCard({
  jobs,
  monitorDate,
  onMonitorDateChange,
  siteById,
  jtById,
  lastRefreshedAt,
  refreshing,
  secondsUntilNext,
  onRefresh,
}: JobsLiveMonitorCardProps) {
  const { t } = useLocale();
  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <h3 style={{ margin: 0 }}>{t('opsLead.liveMonitor')}</h3>
        <input
          type="date"
          className="cl-input"
          style={{ width: 'auto' }}
          aria-label={t('jobs.date')}
          value={monitorDate}
          onChange={(e) => onMonitorDateChange(e.target.value)}
        />
      </div>
      <RefreshBar
        lastRefreshedAt={lastRefreshedAt}
        refreshing={refreshing}
        secondsUntilNext={secondsUntilNext}
        onRefresh={onRefresh}
      />
      {jobs.length === 0 ? (
        <div className="cl-muted">{t('jobs.noScheduledJobs')}</div>
      ) : (
        <ul className="cl-list">
          {jobs.map((job) => {
            const sName = siteById.get(job.siteId)?.name ?? job.siteId.slice(0, 8);
            const jt = jtById.get(job.jobTypeId);
            const jtName = jt?.translatedName ?? jt?.name ?? '';
            return (
              <li key={job.id} className="cl-list-item cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div className="cl-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <strong>{job.scheduledDate}{job.scheduledStartTime ? ` ${job.scheduledStartTime}` : ''}</strong>
                  <span>{sName}</span>
                  {jtName && <span className="cl-muted">· {jtName}</span>}
                  <JobStatusBadge status={job.status} />
                </div>
                <span className="cl-row" style={{ gap: 6 }}>
                  {(job.estimatedMinutes ?? 0) > 0 && (
                    <span className="cl-badge">{t('opsLead.estimatedTime')}: {job.estimatedMinutes} min</span>
                  )}
                  {job.priceSnapshot && (
                    <span className="cl-badge cl-badge-accent">{formatSekFromOre(job.priceSnapshot.customerPayableOre)}</span>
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
