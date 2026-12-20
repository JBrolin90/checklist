import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  type ChecklistAddonDto,
  type EmployeeRecordDto,
  type SiteDispatchHintDto,
  type SiteScheduleDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import type { CustomerDto, JobDto, JobTypeDto, SiteDto, UserDto } from '../../api/types.js';
import { useLocale } from '../../context/LocaleContext.js';
import { useAutoRefresh } from '../../hooks/useAutoRefresh.js';
import { EmployeeAccountConnectModal } from './EmployeeAccountConnectModal.js';
import { JobChecklistModal } from './JobChecklistModal.js';
import { JobCrewPicker } from './JobCrewPicker.js';
import { JobsLiveMonitorCard } from './JobsLiveMonitorCard.js';
import {
  buildCrewCandidates,
  hasActiveDuplicateJob,
  localHmTime,
  localIsoDate,
  proposeCrewForSite,
  rankSitesByClosestSchedule,
  type CrewProposal,
} from './jobs-dispatch-helpers.js';

export function JobsDispatchPanel() {
  const { locale, t } = useLocale();
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [addons, setAddons] = useState<ChecklistAddonDto[]>([]);
  const [allUsers, setAllUsers] = useState<UserDto[]>([]);
  const [employeeRecords, setEmployeeRecords] = useState<EmployeeRecordDto[]>([]);
  const [schedules, setSchedules] = useState<SiteScheduleDto[]>([]);
  const [hints, setHints] = useState<SiteDispatchHintDto[]>([]);
  const [jobs, setJobs] = useState<JobDto[]>([]);
  const [siteId, setSiteId] = useState('');
  const [jobTypeId, setJobTypeId] = useState('');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [scheduledDate, setScheduledDate] = useState(() => localIsoDate());
  const [scheduledStartTime, setScheduledStartTime] = useState('09:00');
  const [monitorScope, setMonitorScope] = useState<'active' | 'date'>('active');
  const [monitorDate, setMonitorDate] = useState(() => localIsoDate());
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [connectingEmployeeId, setConnectingEmployeeId] = useState<string | null>(null);
  const [selectedCrew, setSelectedCrew] = useState<string[]>([]);
  const [proposal, setProposal] = useState<CrewProposal>({ userIds: [], source: null, uninvitedCleanerName: null });
  const [signoffOverride, setSignoffOverride] = useState<'default' | 'yes' | 'no'>('default');
  const [error, setError] = useState<string | null>(null);
  const initializedRef = useRef(false);

  const todayIso = useMemo(() => localIsoDate(), []);
  const nowHm = useMemo(() => localHmTime(), []);
  const activeEmpUsers = useMemo(
    () => allUsers.filter((u) => u.isActive && (u.roles?.includes('employee') || u.role === 'employee' || Boolean(u.employeeId))),
    [allUsers],
  );
  const rankedSites = useMemo(() => rankSitesByClosestSchedule(sites, customers, schedules, todayIso, nowHm), [customers, nowHm, schedules, sites, todayIso]);
  const crewCandidates = useMemo(() => buildCrewCandidates(employeeRecords, activeEmpUsers), [employeeRecords, activeEmpUsers]);
  const hasDuplicateJob = useMemo(() => hasActiveDuplicateJob(jobs, siteId, jobTypeId, scheduledDate, scheduledStartTime), [jobTypeId, jobs, scheduledDate, scheduledStartTime, siteId]);
  const hintBySite = useMemo(() => new Map(hints.map((h) => [h.siteId, h])), [hints]);
  const siteById = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);
  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const employeeById = useMemo(() => new Map(activeEmpUsers.map((e) => [e.id, e])), [activeEmpUsers]);
  const jtById = useMemo(() => new Map(jobTypes.map((jt) => [jt.id, jt])), [jobTypes]);
  const connectingEmployee = connectingEmployeeId ? (employeeRecords.find((e) => e.id === connectingEmployeeId) ?? null) : null;

  const applyProposalForSite = (
    nextSiteId: string,
    rankedList = rankedSites,
    custList = customers,
    jtList = jobTypes,
    empList = activeEmpUsers,
    empRecList = employeeRecords,
    hintMap = hintBySite,
  ) => {
    const entry = rankedList.find((r) => r.site.id === nextSiteId);
    if (!entry) return;
    setSiteId(nextSiteId);
    const cust = entry.site.customerId ? custList.find((c) => c.id === entry.site.customerId) : undefined;
    const firstActiveJt = jtList.find((jt) => jt.isActive)?.id ?? '';
    const resolvedJt = entry.nextSchedule?.jobTypeId ?? entry.site.defaultJobTypeId ?? cust?.defaultJobTypeId ?? firstActiveJt;
    if (resolvedJt) setJobTypeId(resolvedJt);
    setScheduledDate(entry.nextDate ?? todayIso);
    setScheduledStartTime(entry.defaultStartTime ?? '09:00');
    const nextProposal = proposeCrewForSite(entry.nextSchedule, hintMap.get(nextSiteId), empList, empRecList);
    setProposal(nextProposal);
    setSelectedCrew(nextProposal.userIds);
  };

  const applyProposalRef = useRef(applyProposalForSite);
  applyProposalRef.current = applyProposalForSite;

  const loadMaster = useCallback(async (selectEmpId?: string) => {
    try {
      const [sRes, cRes, jtRes, adRes, uRes, schRes, empRecRes, hintRes] = await Promise.all([
        api.listSites(), api.listCustomers(), api.listJobTypes(locale), catalogApi.listAddons(locale),
        api.listUsers(), libraryApi.listSiteSchedules(), libraryApi.listEmployeeRecords(), api.listSiteDispatchHints(),
      ]);
      const nextActiveEmpUsers = uRes.users.filter((u) => u.isActive && (u.roles?.includes('employee') || u.role === 'employee' || Boolean(u.employeeId)));
      const activeSchedules = schRes.schedules.filter((r) => r.isActive);
      setSites(sRes.sites);
      setCustomers(cRes.customers);
      setJobTypes(jtRes.jobTypes);
      setAddons(adRes.addons);
      setAllUsers(uRes.users);
      setEmployeeRecords(empRecRes.employees);
      setSchedules(activeSchedules);
      setHints(hintRes.hints);
      if (selectEmpId) {
        const linked = nextActiveEmpUsers.find((u) => u.employeeId === selectEmpId);
        if (linked) setSelectedCrew((prev) => (prev.includes(linked.id) ? prev : [...prev, linked.id]));
      }
      if (!initializedRef.current) {
        const nextRanked = rankSitesByClosestSchedule(sRes.sites, cRes.customers, activeSchedules, todayIso, nowHm);
        if (nextRanked[0]) {
          initializedRef.current = true;
          const nextHintMap = new Map(hintRes.hints.map((h) => [h.siteId, h]));
          applyProposalRef.current(nextRanked[0].site.id, nextRanked, cRes.customers, jtRes.jobTypes, nextActiveEmpUsers, empRecRes.employees, nextHintMap);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [locale, nowHm, t, todayIso]);

  const loadJobs = useCallback(async () => {
    setError(null);
    try {
      const res = await (monitorScope === 'active'
        ? api.listJobs({ scope: 'active' })
        : api.listJobs({ date: monitorDate }));
      setJobs(res.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [monitorDate, monitorScope, t]);

  useEffect(() => {
    void loadMaster();
  }, [loadMaster]);

  const { lastRefreshedAt, refreshing, secondsUntilNext, refreshNow } = useAutoRefresh(loadJobs, 20_000, true);
  const toggleEmployee = (userId: string) =>
    setSelectedCrew((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));

  const handleDispatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!siteId || !jobTypeId || selectedCrew.length === 0 || hasDuplicateJob) return;
    setError(null);
    try {
      await api.createJob({
        siteId,
        jobTypeId,
        scheduledDate,
        scheduledStartTime: scheduledStartTime || null,
        employeeUserIds: selectedCrew,
        addons: selectedAddonIds.map((addonId) => ({ addonId, quantity: 1 })),
        requiresSignoffOverride:
          signoffOverride === 'default' ? null : signoffOverride === 'yes',
      });
      setSelectedAddonIds([]);
      if (monitorScope === 'date' && monitorDate !== scheduledDate) setMonitorDate(scheduledDate);
      else await refreshNow();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    setError(null);
    try {
      await api.deleteJob(jobId);
      if (selectedJobId === jobId) setSelectedJobId(null);
      await refreshNow();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const proposedSet = useMemo(() => new Set(proposal.userIds), [proposal.userIds]);

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <form className="cl-card cl-stack" onSubmit={(e) => void handleDispatch(e)}>
        <h3 style={{ margin: 0 }}>{t('opsLead.dispatchJob')}</h3>
        <div className="cl-grid-2">
          <label className="cl-label">
            {t('jobs.site')}
            <select className="cl-select" value={siteId} onChange={(e) => applyProposalForSite(e.target.value)}>
              {rankedSites.map((entry) => {
                const when = entry.nextDate
                  ? `${entry.nextDate}${entry.defaultStartTime ? ` ${entry.defaultStartTime}` : ''} · `
                  : '';
                const cust = entry.customerName ? ` (${entry.customerName})` : '';
                return (
                  <option key={entry.site.id} value={entry.site.id}>
                    {when}{entry.site.name}{cust}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="cl-label">
            {t('jobs.jobType')}
            <select className="cl-select" value={jobTypeId} onChange={(e) => setJobTypeId(e.target.value)}>
              {jobTypes.filter((jt) => jt.isActive).map((jt) => (
                <option key={jt.id} value={jt.id}>{jt.translatedName ?? jt.name}</option>
              ))}
            </select>
          </label>
          <label className="cl-label">
            {t('jobs.date')}
            <input type="date" className="cl-input" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} required />
          </label>
          <label className="cl-label">
            {t('jobs.startTime')}
            <input type="time" className="cl-input" value={scheduledStartTime} onChange={(e) => setScheduledStartTime(e.target.value)} />
          </label>
          <label className="cl-label">
            {t('customer.signOffTitle')}
            <select className="cl-select" value={signoffOverride} onChange={(e) => setSignoffOverride(e.target.value as 'default' | 'yes' | 'no')}>
              <option value="default">{t('jobs.inheritSignoff')}</option>
              <option value="yes">{t('common.yes')}</option>
              <option value="no">{t('common.no')}</option>
            </select>
          </label>
        </div>

        <JobCrewPicker candidates={crewCandidates} selectedCrew={selectedCrew} proposedSet={proposedSet} proposal={proposal} onToggle={toggleEmployee} onConnectAccount={(emp) => setConnectingEmployeeId(emp.id)} />

        {addons.length > 0 && (
          <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
            <span className="cl-muted">{t('opsLead.addons')}</span>
            <div className="cl-row" style={{ flexWrap: 'wrap', gap: 6 }}>
              {addons.map((a) => (
                <label key={a.id} className="cl-btn cl-btn-sm">
                  <input type="checkbox" checked={selectedAddonIds.includes(a.id)} onChange={() => setSelectedAddonIds((prev) => (prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id]))} />
                  <span>{a.translatedName ?? a.name} ({a.estimatedMinutes}m)</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {hasDuplicateJob && <div className="cl-banner-info">{t('jobs.duplicateWarning')}</div>}

        <div>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={selectedCrew.length === 0 || hasDuplicateJob}>
            {t('opsLead.dispatchJob')}
          </button>
        </div>
      </form>

      <JobsLiveMonitorCard
        jobs={jobs}
        monitorScope={monitorScope}
        onMonitorScopeChange={setMonitorScope}
        monitorDate={monitorDate}
        onMonitorDateChange={setMonitorDate}
        siteById={siteById}
        jtById={jtById}
        onSelectJob={setSelectedJobId}
        onDeleteJob={handleDeleteJob}
        lastRefreshedAt={lastRefreshedAt}
        refreshing={refreshing}
        secondsUntilNext={secondsUntilNext}
        onRefresh={refreshNow}
      />

      {selectedJobId && (() => {
        const job = jobs.find((j) => j.id === selectedJobId);
        const site = job ? siteById.get(job.siteId) : undefined;
        const cust = site?.customerId ? customerById.get(site.customerId) : undefined;
        const jt = job ? jtById.get(job.jobTypeId) : undefined;
        return <JobChecklistModal jobId={selectedJobId} siteName={site?.name} customerName={cust?.name} jobTypeName={jt?.translatedName ?? jt?.name} usersById={employeeById} onClose={() => setSelectedJobId(null)} />;
      })()}
      {connectingEmployee && (
        <EmployeeAccountConnectModal
          employee={connectingEmployee}
          users={allUsers}
          onChanged={() => loadMaster(connectingEmployee.id)}
          onError={setError}
          onClose={() => setConnectingEmployeeId(null)}
        />
      )}
    </div>
  );
}
