import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  DWELLING_TYPES,
  formatDwellingType,
  formatScheduleRule,
  type ChecklistTemplateDto,
  type CustomerDto,
  type RoomBlockDto,
  type SiteDto,
  type SiteScheduleDto,
} from '@checklist/shared';
import { catalogApi } from '../../api/catalog-endpoints.js';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import { TranslationProgressBanner } from '../../components/TranslationProgressBanner.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SiteChecklistCustomizer } from './SiteChecklistCustomizer.js';

export interface PremisesPanelProps {
  initialCustomizeSiteId?: string;
}

type SortField = 'name' | 'customer' | 'area';
const GRID_COLS = 'minmax(180px, 1.3fr) minmax(150px, 1fr) 150px minmax(180px, 1.4fr) 76px 104px';

export function PremisesPanel({ initialCustomizeSiteId }: PremisesPanelProps) {
  const { locale, t } = useLocale();
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [schedules, setSchedules] = useState<SiteScheduleDto[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplateDto[]>([]);
  const [roomBlocks, setRoomBlocks] = useState<RoomBlockDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customizingSiteId, setCustomizingSiteId] = useState<string | null>(initialCustomizeSiteId ?? null);
  const [showCreate, setShowCreate] = useState(false);
  const [newCustomerId, setNewCustomerId] = useState('');
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');

  const [search, setSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [dwellingFilter, setDwellingFilter] = useState('');
  const [activeCustomerOnly, setActiveCustomerOnly] = useState(true);
  const [sortField, setSortField] = useState<SortField>('customer');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    if (initialCustomizeSiteId) setCustomizingSiteId(initialCustomizeSiteId);
  }, [initialCustomizeSiteId]);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [cRes, sRes, schRes, tplRes, rbRes] = await Promise.all([
        api.listCustomers(),
        api.listSites(),
        libraryApi.listSiteSchedules(),
        api.listTemplates(locale),
        catalogApi.listRoomBlocks(locale),
      ]);
      setCustomers(cRes.customers);
      setSites(sRes.sites);
      setSchedules(schRes.schedules.filter((r) => r.isActive));
      setTemplates(tplRes.templates);
      setRoomBlocks(rbRes.roomBlocks);
      setNewCustomerId((prev) => prev || cRes.customers[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setLoading(false);
    }
  }, [locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const tplById = useMemo(() => new Map(templates.map((tpl) => [tpl.id, tpl])), [templates]);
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
      setSortDir(field === 'area' ? 'desc' : 'asc');
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = sites.filter((s) => {
      const cust = customerById.get(s.customerId);
      if (activeCustomerOnly && cust && cust.status !== 'active') return false;
      if (customerFilter && s.customerId !== customerFilter) return false;
      if (typeFilter && s.baseTemplateId !== typeFilter) return false;
      if (dwellingFilter && s.dwellingType !== dwellingFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.address ?? ''} ${cust?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortField === 'name') return a.name.localeCompare(b.name, 'sv') * dir;
      if (sortField === 'area') return ((a.areaSqm ?? 0) - (b.areaSqm ?? 0)) * dir;
      const ca = customerById.get(a.customerId)?.name ?? '';
      const cb = customerById.get(b.customerId)?.name ?? '';
      return ca.localeCompare(cb, 'sv') * dir || a.name.localeCompare(b.name, 'sv');
    });
  }, [sites, customerById, activeCustomerOnly, customerFilter, typeFilter, dwellingFilter, search, sortField, sortDir]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCustomerId) return;
    try {
      await api.createSite({ customerId: newCustomerId, name: newName.trim(), address: newAddress.trim() || undefined });
      setNewName('');
      setNewAddress('');
      setShowCreate(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const sortArrow = (field: SortField) => (sortField === field ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '');
  const headerBtn = { background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' as const, color: 'inherit' };

  return (
    <div className="cl-stack">
      <div className="cl-row-between">
        <div className="cl-row" style={{ gap: 10 }}>
          <h2 style={{ margin: 0 }}>{t('premise.directory')}</h2>
          <span className="cl-muted">{t('premise.showingCount', { visible: visible.length, total: sites.length })}</span>
        </div>
        <button type="button" className="cl-btn cl-btn-primary" onClick={() => setShowCreate(true)}>
          + {t('premise.newPremise')}
        </button>
      </div>

      {loading && <TranslationProgressBanner label={t('common.loading')} />}
      {error && <div className="cl-error">{error}</div>}

      <div className="cl-card cl-row" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <input className="cl-input" style={{ minWidth: 200, flex: '1 1 200px' }} placeholder={t('premise.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="cl-row cl-muted" style={{ gap: 6 }}>
          <input type="checkbox" checked={activeCustomerOnly} onChange={(e) => setActiveCustomerOnly(e.target.checked)} />
          <span>{t('premise.activeCustomerOnly')}</span>
        </label>
        <select className="cl-select" style={{ width: 'auto' }} value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)}>
          <option value="">{t('premise.customerFilter')}</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="cl-select" style={{ width: 'auto' }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="">{t('premise.typeFilter')}</option>
          {templates.filter((tpl) => tpl.isActive).map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.translatedName ?? tpl.name}</option>)}
        </select>
        <select className="cl-select" style={{ width: 'auto' }} value={dwellingFilter} onChange={(e) => setDwellingFilter(e.target.value)}>
          <option value="">{t('premise.dwellingFilter')}</option>
          {DWELLING_TYPES.map((dt) => <option key={dt} value={dt}>{formatDwellingType(dt, locale)}</option>)}
        </select>
      </div>

      <div className="cl-card cl-stack" style={{ overflowX: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: GRID_COLS, gap: 'var(--cl-space-2)', padding: '0 var(--cl-space-3)', alignItems: 'center' }}>
          <button type="button" className="cl-label" style={headerBtn} onClick={() => toggleSort('name')}>{t('premise.colPremise')}{sortArrow('name')}</button>
          <button type="button" className="cl-label" style={headerBtn} onClick={() => toggleSort('customer')}>{t('premise.colCustomer')}{sortArrow('customer')}</button>
          <span className="cl-label">{t('premise.colTypeForm')}</span>
          <span className="cl-label">{t('premise.colSchedule')}</span>
          <button type="button" className="cl-label" style={{ ...headerBtn, textAlign: 'right' }} onClick={() => toggleSort('area')}>{t('premise.colArea')}{sortArrow('area')}</button>
          <span className="cl-label" style={{ textAlign: 'right' }}>{t('premise.colActions')}</span>
        </div>

        <ul className="cl-list">
          {visible.map((s) => {
            const cust = customerById.get(s.customerId);
            const tpl = s.baseTemplateId ? tplById.get(s.baseTemplateId) : undefined;
            const sRules = schedulesBySite.get(s.id) ?? [];
            const typeForm = [tpl?.translatedName ?? tpl?.name, s.dwellingType ? formatDwellingType(s.dwellingType, locale) : null].filter(Boolean).join(' · ') || '—';
            return (
              <li key={s.id} className="cl-list-item" style={{ display: 'grid', gridTemplateColumns: GRID_COLS, gap: 'var(--cl-space-2)', alignItems: 'center' }}>
                <div className="cl-stack" style={{ gap: 2, minWidth: 0 }}>
                  <button type="button" style={{ ...headerBtn, fontWeight: 600 }} onClick={() => setCustomizingSiteId(s.id)}>{s.name}</button>
                  <span className="cl-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.address || '—'}</span>
                </div>
                <span className="cl-muted">{cust?.name ?? '—'}</span>
                <span>{typeForm}</span>
                <div className="cl-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  {sRules.length === 0 ? <span className="cl-muted">{t('customer.unscheduled')}</span> : sRules.map((r) => (
                    <span key={r.id} className={`cl-badge ${r.scheduleKind === 'on_demand' ? '' : 'cl-badge-accent'}`}>{formatScheduleRule(r, locale)}</span>
                  ))}
                </div>
                <span className="cl-mono" style={{ textAlign: 'right' }}>{s.areaSqm ? `${s.areaSqm} m²` : '—'}</span>
                <div className="cl-row" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => setCustomizingSiteId(s.id)}>{t('customer.customize')}</button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {customizingSiteId && (
        <div className="cl-modal-backdrop" onClick={() => setCustomizingSiteId(null)}>
          <div className="cl-card cl-modal-card cl-stack" style={{ maxWidth: 920, width: '100%', maxHeight: '92vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div className="cl-row-between">
              <h3 style={{ margin: 0 }}>{sites.find((s) => s.id === customizingSiteId)?.name ?? t('premise.editPremise')}</h3>
              <button type="button" className="cl-btn cl-btn-sm" onClick={() => setCustomizingSiteId(null)}>{t('common.close')}</button>
            </div>
            <SiteChecklistCustomizer
              customers={customers}
              sites={sites}
              templates={templates.filter((tpl) => tpl.isActive)}
              roomBlocks={roomBlocks.filter((rb) => rb.isActive)}
              initialSiteId={customizingSiteId}
              onBaseChanged={load}
            />
          </div>
        </div>
      )}

      {showCreate && (
        <div className="cl-modal-backdrop" onClick={() => setShowCreate(false)}>
          <form className="cl-card cl-modal-card cl-stack" style={{ maxWidth: 460, width: '100%' }} onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleCreate(e)}>
            <h3 style={{ margin: 0 }}>{t('premise.newPremise')}</h3>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('premise.customer')}</span>
              <select className="cl-select" required value={newCustomerId} onChange={(e) => setNewCustomerId(e.target.value)}>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('premise.name')}</span>
              <input className="cl-input" required value={newName} onChange={(e) => setNewName(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('premise.address')}</span>
              <input className="cl-input" value={newAddress} onChange={(e) => setNewAddress(e.target.value)} />
            </label>
            <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="cl-btn" onClick={() => setShowCreate(false)}>{t('common.cancel')}</button>
              <button type="submit" className="cl-btn cl-btn-primary">{t('common.save')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
