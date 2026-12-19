import { useCallback, useEffect, useState } from 'react';
import type { JobDto } from '@checklist/shared';
import { api } from '../api/endpoints.js';
import { JobStatusBadge } from '../components/StatusBadge.js';
import { UserProfileModal } from '../components/UserProfileModal.js';
import { useLocale } from '../context/LocaleContext.js';
import { EmployeeJobDetail } from './EmployeeJobDetail.js';

export function EmployeeView() {
  const { locale, t } = useLocale();
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showProfile, setShowProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.myJobsToday();
      setJobs(res.jobs);
      setSelectedJobId((prev) =>
        prev && res.jobs.some((j) => j.id === prev) ? prev : (res.jobs[0]?.id ?? null),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs, locale]);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;

  return (
    <div className="cl-stack">
      <div className="cl-row-between">
        <h2 style={{ margin: 0 }}>{t('employee.todayJobs')}</h2>
        <div className="cl-row" style={{ gap: 8 }}>
          <button type="button" className="cl-btn cl-btn-sm" onClick={() => setShowProfile(true)}>
            {t('profile.myDetails')}
          </button>
          <button type="button" className="cl-btn cl-btn-sm" onClick={() => void loadJobs()}>
            {t('customer.refreshNow')}
          </button>
        </div>
      </div>

      {error && <div className="cl-error">{error}</div>}
      {loading && <p className="cl-muted">{t('common.loading')}</p>}

      {!loading && jobs.length === 0 && (
        <div className="cl-card">
          <p className="cl-muted" style={{ margin: 0 }}>
            {t('employee.noJobsToday')}
          </p>
        </div>
      )}

      {jobs.length > 0 && (
        <div className="cl-row">
          {jobs.map((job) => {
            const done = (job.items ?? []).filter((i) => i.isCompleted).length;
            const total = (job.items ?? []).length;
            const active = job.id === selectedJobId;
            return (
              <button
                key={job.id}
                type="button"
                className={`cl-btn ${active ? 'cl-btn-primary' : ''}`}
                onClick={() => setSelectedJobId(job.id)}
              >
                <span>{job.scheduledDate}</span>
                <span>
                  ({done}/{total})
                </span>
                <JobStatusBadge status={job.status} />
              </button>
            );
          })}
        </div>
      )}

      {selectedJob && (
        <EmployeeJobDetail
          job={selectedJob}
          onJobUpdated={(next) =>
            setJobs((prev) => prev.map((j) => (j.id === next.id ? next : j)))
          }
        />
      )}
      {showProfile && <UserProfileModal onClose={() => setShowProfile(false)} />}
    </div>
  );
}
