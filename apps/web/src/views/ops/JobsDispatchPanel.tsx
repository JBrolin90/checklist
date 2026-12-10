import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../../api/endpoints.js';
import type { JobDto, JobTypeDto, SiteDto, UserDto } from '../../api/types.js';
import { RefreshBar } from '../../components/RefreshBar.js';
import { JobStatusBadge } from '../../components/StatusBadge.js';
import { useLocale } from '../../context/LocaleContext.js';
import { useAutoRefresh } from '../../hooks/useAutoRefresh.js';

export function JobsDispatchPanel() {
  const { t } = useLocale();
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [employees, setEmployees] = useState<UserDto[]>([]);
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [siteId, setSiteId] = useState('');
  const [jobTypeId, setJobTypeId] = useState('');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedCrew, setSelectedCrew] = useState<string[]>([]);
  const [signoffOverride, setSignoffOverride] = useState<'default' | 'yes' | 'no'>('default');
  const [error, setError] = useState<string | null>(null);

  const loadMaster = useCallback(async () => {
    try {
      const [sRes, jtRes, uRes] = await Promise.all([
        api.listSites(),
        api.listJobTypes(),
        api.listUsers('employee'),
      ]);
      setSites(sRes.sites);
      setJobTypes(jtRes.jobTypes);
      setEmployees(uRes.users.filter((u) => u.isActive));
      setSiteId((p) => p || sRes.sites[0]?.id || '');
      setJobTypeId((p) => p || jtRes.jobTypes[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

  const loadJobs = useCallback(async () => {
    setError(null);
    try {
      const res = await api.listJobs();
      setJobs(res.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

  useEffect(() => {
    void loadMaster();
  }, [loadMaster]);

  const { lastRefreshedAt, refreshing, secondsUntilNext, refreshNow } = useAutoRefresh(
    loadJobs,
    20_000,
    true,
  );

  const toggleEmployee = (userId: string) => {
    setSelectedCrew((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleDispatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!siteId || !jobTypeId || selectedCrew.length === 0) return;
    setError(null);
    try {
      await api.createJob({
        siteId,
        jobTypeId,
        scheduledDate,
        employeeUserIds: selectedCrew,
        requiresSignoffOverride:
          signoffOverride === 'default' ? null : signoffOverride === 'yes',
      });
      setSelectedCrew([]);
      await refreshNow();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <form className="cl-card cl-stack" onSubmit={(e) => void handleDispatch(e)}>
        <h3 style={{ margin: 0 }}>{t('opsLead.dispatchJob')}</h3>
        <div className="cl-grid-2">
          <label className="cl-label">
            Site
            <select className="cl-select" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="cl-label">
            Job Type
            <select className="cl-select" value={jobTypeId} onChange={(e) => setJobTypeId(e.target.value)}>
              {jobTypes.map((jt) => <option key={jt.id} value={jt.id}>{jt.name}</option>)}
            </select>
          </label>
          <label className="cl-label">
            Date
            <input type="date" className="cl-input" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} required />
          </label>
          <label className="cl-label">
            {t('customer.signOffTitle')}
            <select className="cl-select" value={signoffOverride} onChange={(e) => setSignoffOverride(e.target.value as 'default' | 'yes' | 'no')}>
              <option value="default">Inherit site/customer default</option>
              <option value="yes">{t('common.yes')}</option>
              <option value="no">{t('common.no')}</option>
            </select>
          </label>
        </div>

        <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
          <span className="cl-muted">{t('opsLead.assignCrew')}</span>
          <div className="cl-row">
            {employees.map((emp) => (
              <label key={emp.id} className="cl-btn cl-btn-sm">
                <input
                  type="checkbox"
                  checked={selectedCrew.includes(emp.id)}
                  onChange={() => toggleEmployee(emp.id)}
                />
                <span>{emp.displayName}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={selectedCrew.length === 0}>
            {t('opsLead.dispatchJob')}
          </button>
        </div>
      </form>

      <div className="cl-card cl-stack">
        <h3 style={{ margin: 0 }}>{t('opsLead.liveMonitor')}</h3>
        <RefreshBar
          lastRefreshedAt={lastRefreshedAt}
          refreshing={refreshing}
          secondsUntilNext={secondsUntilNext}
          onRefresh={refreshNow}
        />
        <ul className="cl-list">
          {jobs.map((job) => (
            <li key={job.id} className="cl-list-item cl-row-between">
              <div className="cl-row">
                <strong>{job.scheduledDate}</strong>
                <span className="cl-mono cl-muted">{job.id.slice(0, 8)}</span>
                <JobStatusBadge status={job.status} />
              </div>
              <span className="cl-muted">
                {job.requiresSignoff ? t('customer.signOffTitle') : ''}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
