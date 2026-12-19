import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  formatScheduleRule,
  type ChecklistTemplateDto,
  type CustomerDto,
  type JobTypeDto,
  type SiteDto,
  type SiteScheduleDto,
  type UserDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import { TranslationProgressBanner } from '../../components/TranslationProgressBanner.js';
import { CustomerStatusBadge } from '../../components/StatusBadge.js';
import { useLocale } from '../../context/LocaleContext.js';
import { CustomerEditorModal } from './CustomerEditorModal.js';

export interface CustomersPanelProps {
  onOpenPremise: (siteId: string) => void;
}

type StatusFilter = 'active' | 'all' | 'inactive' | 'inactivity_warned';
type TypeFilter = 'all' | 'private' | 'company' | 'unclassified';
type ScheduleFilter = 'all' | 'scheduled' | 'unscheduled';
type SortField = 'lastVisit' | 'name' | 'premises';

const GRID_COLS = 'minmax(180px, 1.3fr) 92px 58px 104px minmax(180px, 1.4fr) 74px 102px 84px';

function formatIsoDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

export function CustomersPanel({ onOpenPremise }: CustomersPanelProps) {
  const { locale, t } = useLocale();
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [schedules, setSchedules] = useState<SiteScheduleDto[]>([]);
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilter>('all');
  const [sortField, setSortField] = useState<SortField>('lastVisit');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [cRes, sRes, schRes, jtRes, tplRes, uRes] = await Promise.all([
        api.listCustomers(),
        api.listSites(),
        libraryApi.listSiteSchedules(),
        api.listJobTypes(locale),
        api.listTemplates(locale),
        api.listUsers(),
      ]);
      setCustomers(cRes.customers);
      setSites(sRes.sites);
      setSchedules(schRes.schedules.filter((r) => r.isActive));
      setJobTypes(jtRes.jobTypes);
      setTemplates(tplRes.templates);
      setUsers(uRes.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setLoading(false);
    }
  }, [locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const sitesByCustomer = useMemo(() => {
    const map = new Map<string, SiteDto[]>();
    for (const s of sites) {
      if (!s.customerId) continue;
      const arr = map.get(s.customerId) ?? [];
      arr.push(s);
      map.set(s.customerId, arr);
    }
    return map;
  }, [sites]);

  const schedulesBySite = useMemo(() => {
    const map = new Map<string, SiteScheduleDto[]>();
    for (const r of schedules) {
      const arr = map.get(r.siteId) ?? [];
      arr.push(r);
      map.set(r.siteId, arr);
    }
    return map;
  }, [schedules]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = customers.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (typeFilter === 'unclassified' && c.customerType !== null && c.customerType !== undefined) return false;
      if ((typeFilter === 'private' || typeFilter === 'company') && c.customerType !== typeFilter) return false;
      const cSites = sitesByCustomer.get(c.id) ?? [];
      const cSchedules = cSites.flatMap((s) => schedulesBySite.get(s.id) ?? []);
      const hasRecurring = cSchedules.some((r) => r.scheduleKind !== 'on_demand');
      if (scheduleFilter === 'scheduled' && !hasRecurring) return false;
      if (scheduleFilter === 'unscheduled' && hasRecurring) return false;
      if (q) {
        const schText = cSchedules.map((r) => formatScheduleRule(r, locale)).join(' ');
        const hay = `${c.name} ${c.customerType ?? ''} ${schText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortField === 'name') return a.name.localeCompare(b.name, 'sv') * dir;
      if (sortField === 'premises') {
        const diff = (sitesByCustomer.get(a.id)?.length ?? 0) - (sitesByCustomer.get(b.id)?.length ?? 0);
        return diff !== 0 ? diff * dir : a.name.localeCompare(b.name, 'sv');
      }
      const aMs = a.lastSessionAt ? Date.parse(a.lastSessionAt) : NaN;
      const bMs = b.lastSessionAt ? Date.parse(b.lastSessionAt) : NaN;
      if (!Number.isFinite(aMs) && !Number.isFinite(bMs)) return a.name.localeCompare(b.name, 'sv');
      if (!Number.isFinite(aMs)) return 1;
      if (!Number.isFinite(bMs)) return -1;
      return (aMs - bMs) * dir;
    });
  }, [customers, search, statusFilter, typeFilter, scheduleFilter, sortField, sortDir, sitesByCustomer, schedulesBySite, locale]);

  const sortArrow = (field: SortField) => (sortField === field ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '');
  const activeCount = customers.filter((c) => c.status === 'active').length;
  const headerBtn = { background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' as const, color: 'inherit' };

  return (
    <div className="cl-stack">
      <div className="cl-row-between">
        <div className="cl-row" style={{ gap: 10 }}>
          <h2 style={{ margin: 0 }}>{t('customer.directory')}</h2>
          <span className="cl-muted">
            {t('customer.showingCount', { visible: visible.length, total: customers.length, active: activeCount })}
          </span>
        </div>
        <button type="button" className="cl-btn cl-btn-primary" onClick={() => setEditingId('new')}>
          + {t('customer.newCustomer')}
        </button>
      </div>

      {loading && <TranslationProgressBanner label={t('common.loading')} />}
      {error && <div className="cl-error">{error}</div>}

      <div className="cl-card cl-row" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <input className="cl-input" style={{ minWidth: 200, flex: '1 1 200px' }} placeholder={t('customer.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="cl-select" style={{ width: 'auto' }} aria-label={t('customer.statusFilter')} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}>
          <option value="active">{t('customer.statusActiveOnly')}</option>
          <option value="all">{t('customer.statusAll')}</option>
          <option value="inactive">{t('customer.statusInactiveOnly')}</option>
          <option value="inactivity_warned">{t('customer.statusWarnedOnly')}</option>
        </select>
        <select className="cl-select" style={{ width: 'auto' }} aria-label={t('customer.typeFilter')} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}>
          <option value="all">{t('customer.typeAll')}</option>
          <option value="private">{t('opsLead.customerPrivate')}</option>
          <option value="company">{t('opsLead.customerCompany')}</option>
          <option value="unclassified">{t('opsLead.customerUnclassified')}</option>
        </select>
        <select className="cl-select" style={{ width: 'auto' }} aria-label={t('customer.scheduleFilter')} value={scheduleFilter} onChange={(e) => setScheduleFilter(e.target.value as ScheduleFilter)}>
          <option value="all">{t('customer.scheduleAll')}</option>
          <option value="scheduled">{t('customer.scheduleScheduled')}</option>
          <option value="unscheduled">{t('customer.scheduleUnscheduled')}</option>
        </select>
        <select className="cl-select" style={{ width: 'auto' }} aria-label={t('customer.sortBy')} value={sortField} onChange={(e) => toggleSort(e.target.value as SortField)}>
          <option value="lastVisit">{t('customer.sortLastJob')}</option>
          <option value="name">{t('customer.sortName')}</option>
          <option value="premises">{t('customer.sortPremises')}</option>
        </select>
      </div>

      <div className="cl-card cl-stack" style={{ overflowX: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: GRID_COLS, gap: 'var(--cl-space-2)', padding: '0 var(--cl-space-3)', alignItems: 'center' }}>
          <button type="button" className="cl-label" style={headerBtn} onClick={() => toggleSort('name')}>{t('customer.colName')}{sortArrow('name')}</button>
          <span className="cl-label">{t('customer.colType')}</span>
          <span className="cl-label">{t('customer.colRut')}</span>
          <span className="cl-label">{t('customer.colStatus')}</span>
          <span className="cl-label">{t('customer.colSchedule')}</span>
          <button type="button" className="cl-label" style={{ ...headerBtn, textAlign: 'right' }} onClick={() => toggleSort('premises')}>{t('customer.colPremises')}{sortArrow('premises')}</button>
          <button type="button" className="cl-label" style={headerBtn} onClick={() => toggleSort('lastVisit')}>{t('customer.colLastVisit')}{sortArrow('lastVisit')}</button>
          <span className="cl-label" style={{ textAlign: 'right' }}>{t('customer.colActions')}</span>
        </div>

        <ul className="cl-list">
          {visible.map((c) => {
            const cSites = sitesByCustomer.get(c.id) ?? [];
            const cSchedules = cSites.flatMap((s) => schedulesBySite.get(s.id) ?? []);
            const rutLabel = c.customerType === 'company' ? t('common.no') : c.isRutEligible === true ? t('common.yes') : c.isRutEligible === false ? t('common.no') : '—';
            const typeLabel = c.customerType === 'private' ? t('opsLead.customerPrivate') : c.customerType === 'company' ? t('opsLead.customerCompany') : '—';
            return (
              <li key={c.id} className={`cl-list-item ${c.status === 'active' ? '' : 'cl-list-item-excluded'}`} style={{ display: 'grid', gridTemplateColumns: GRID_COLS, gap: 'var(--cl-space-2)', alignItems: 'center' }}>
                <button type="button" style={{ ...headerBtn, fontWeight: 600 }} onClick={() => setEditingId(c.id)}>{c.name}</button>
                <span className="cl-muted">{typeLabel}</span>
                <span>{rutLabel}</span>
                <div><CustomerStatusBadge status={c.status} /></div>
                <div className="cl-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  {cSchedules.length === 0 ? (
                    <span className="cl-muted">{t('customer.unscheduled')}</span>
                  ) : (
                    cSchedules.slice(0, 2).map((r) => (
                      <span
                        key={r.id}
                        className={`cl-badge ${r.scheduleKind === 'on_demand' ? '' : 'cl-badge-accent'}`}
                      >
                        {formatScheduleRule(r, locale)}
                      </span>
                    ))
                  )}
                  {cSchedules.length > 2 && <span className="cl-badge">+{cSchedules.length - 2}</span>}
                </div>
                <span className="cl-mono" style={{ textAlign: 'right' }}>{cSites.length}</span>
                <span className="cl-mono cl-muted">{formatIsoDate(c.lastSessionAt)}</span>
                <div className="cl-row" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditingId(c.id)}>{t('common.edit')}</button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {editingId !== null && (editingId === 'new' || customers.find((c) => c.id === editingId)) && (
        <CustomerEditorModal
          customer={editingId === 'new' ? null : customers.find((c) => c.id === editingId)!}
          sites={editingId === 'new' ? [] : (sitesByCustomer.get(editingId) ?? [])}
          allSites={sites}
          users={users}
          schedulesBySite={schedulesBySite}
          jobTypes={jobTypes}
          templates={templates}
          onClose={() => setEditingId(null)}
          onSaved={load}
          onOpenPremise={onOpenPremise}
          onError={setError}
        />
      )}
    </div>
  );
}
