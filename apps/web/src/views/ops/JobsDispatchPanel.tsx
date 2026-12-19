import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatSekFromOre, type ChecklistAddonDto } from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { api } from '../../api/endpoints.js';
import type {
  ChecklistTemplateDto,
  CustomerDto,
  JobDto,
  JobTypeDto,
  SiteDto,
  UserDto,
} from '../../api/types.js';
import { RefreshBar } from '../../components/RefreshBar.js';
import { JobStatusBadge } from '../../components/StatusBadge.js';
import { useLocale } from '../../context/LocaleContext.js';
import { useAutoRefresh } from '../../hooks/useAutoRefresh.js';

export function JobsDispatchPanel() {
  const { locale, t } = useLocale();
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [addons, setAddons] = useState<ChecklistAddonDto[]>([]);
  const [employees, setEmployees] = useState<UserDto[]>([]);
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [siteId, setSiteId] = useState('');
  const [jobTypeId, setJobTypeId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedCrew, setSelectedCrew] = useState<string[]>([]);
  const [signoffOverride, setSignoffOverride] = useState<'default' | 'yes' | 'no'>('default');
  const [error, setError] = useState<string | null>(null);

  const loadMaster = useCallback(async () => {
    try {
      const [sRes, cRes, jtRes, tplRes, adRes, uRes] = await Promise.all([
        api.listSites(),
        api.listCustomers(),
        api.listJobTypes(locale),
        api.listTemplates(),
        catalogApi.listAddons(locale),
        api.listUsers('employee'),
      ]);
      setSites(sRes.sites);
      setCustomers(cRes.customers);
      setJobTypes(jtRes.jobTypes);
      setTemplates(tplRes.templates);
      setAddons(adRes.addons);
      setEmployees(uRes.users.filter((u) => u.isActive));
      setSiteId((p) => p || sRes.sites[0]?.id || '');
      setJobTypeId((p) => p || jtRes.jobTypes[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [locale, t]);

  const loadJobs = useCallback(async () => {
    setError(null);
    try {
      const res = await api.listJobs();
      setJobs(res.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [locale, t]);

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

  const handleSiteChange = (nextSiteId: string) => {
    setSiteId(nextSiteId);
    const site = sites.find((s) => s.id === nextSiteId);
    const cust = site?.customerId ? customers.find((c) => c.id === site.customerId) : undefined;
    const defaultJt = site?.defaultJobTypeId ?? cust?.defaultJobTypeId;
    if (defaultJt) setJobTypeId(defaultJt);
  };

  const handleDispatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!siteId || !jobTypeId || selectedCrew.length === 0) return;
    setError(null);
    try {
      await api.createJob({
        siteId,
        jobTypeId,
        templateId: templateId || null,
        scheduledDate,
        employeeUserIds: selectedCrew,
        addons: selectedAddonIds.map((addonId) => ({ addonId, quantity: 1 })),
        requiresSignoffOverride:
          signoffOverride === 'default' ? null : signoffOverride === 'yes',
      });
      setSelectedCrew([]);
      setSelectedAddonIds([]);
      setTemplateId('');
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
            <select className="cl-select" value={siteId} onChange={(e) => handleSiteChange(e.target.value)}>
              {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="cl-label">
            Job Type
            <select className="cl-select" value={jobTypeId} onChange={(e) => setJobTypeId(e.target.value)}>
              {jobTypes.filter((jt) => jt.isActive).map((jt) => <option key={jt.id} value={jt.id}>{jt.translatedName ?? jt.name}</option>)}
            </select>
          </label>
          <label className="cl-label">
            {t('opsLead.baseChecklist')}
            <select className="cl-select" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              <option value="">Auto (Site / Customer / Job-Type Default)</option>
              {templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}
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

        {addons.length > 0 && (
          <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
            <span className="cl-muted">{t('opsLead.addons')}</span>
            <div className="cl-row">
              {addons.map((a) => (
                <label key={a.id} className="cl-btn cl-btn-sm">
                  <input
                    type="checkbox"
                    checked={selectedAddonIds.includes(a.id)}
                    onChange={() =>
                      setSelectedAddonIds((prev) =>
                        prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id],
                      )
                    }
                  />
                  <span>{a.translatedName ?? a.name} ({a.estimatedMinutes}m)</span>
                </label>
              ))}
            </div>
          </div>
        )}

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
              <span className="cl-row">
                {(job.estimatedMinutes ?? 0) > 0 && (
                  <span className="cl-badge">{t('opsLead.estimatedTime')}: {job.estimatedMinutes} min</span>
                )}
                {job.priceSnapshot && (
                  <span className="cl-badge cl-badge-accent">
                    {formatSekFromOre(job.priceSnapshot.customerPayableOre)}
                  </span>
                )}
                <span className="cl-muted">
                  {job.requiresSignoff ? t('customer.signOffTitle') : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
