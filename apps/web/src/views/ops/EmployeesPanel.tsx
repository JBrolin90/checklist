import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EmployeeRecordDto, UserDto } from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import { TranslationProgressBanner } from '../../components/TranslationProgressBanner.js';
import { useLocale } from '../../context/LocaleContext.js';
import { EmployeeEditorModal } from './EmployeeEditorModal.js';
import {
  EmployeesFilterBar,
  type EmployeeSortField,
  type LastJobFilter,
  type SortDir,
  type StatusFilter,
} from './EmployeesFilterBar.js';

const GRID_COLS = 'minmax(200px, 1.4fr) 88px 128px 112px 92px minmax(120px, 0.8fr) 90px';
const DAY_MS = 24 * 60 * 60 * 1000;

function formatIsoDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

export function EmployeesPanel() {
  const { t } = useLocale();
  const [employees, setEmployees] = useState<EmployeeRecordDto[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [lastJobFilter, setLastJobFilter] = useState<LastJobFilter>('any');
  const [minHours, setMinHours] = useState('');
  const [sortField, setSortField] = useState<EmployeeSortField>('lastJobDate');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [eRes, uRes] = await Promise.all([
        libraryApi.listEmployeeRecords(),
        api.listUsers(),
      ]);
      setEmployees(eRes.employees);
      setUsers(uRes.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const referenceMs = useMemo(() => {
    let maxMs = 0;
    for (const emp of employees) {
      if (emp.lastJobDate) {
        const ms = Date.parse(emp.lastJobDate);
        if (Number.isFinite(ms) && ms > maxMs) maxMs = ms;
      }
    }
    return maxMs > 0 ? maxMs : Date.now();
  }, [employees]);

  const isFiltered =
    search.trim() !== '' ||
    statusFilter !== 'active' ||
    lastJobFilter !== 'any' ||
    minHours.trim() !== '';

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('active');
    setLastJobFilter('any');
    setMinHours('');
  };

  const toggleSort = (field: EmployeeSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minH = minHours.trim() !== '' ? Number(minHours) : null;

    const filtered = employees.filter((emp) => {
      if (statusFilter === 'active' && !emp.isActive) return false;
      if (statusFilter === 'inactive' && emp.isActive) return false;
      if (minH !== null && Number.isFinite(minH) && (emp.hoursPerMonth ?? 0) < minH) {
        return false;
      }
      if (lastJobFilter !== 'any') {
        const ms = emp.lastJobDate ? Date.parse(emp.lastJobDate) : NaN;
        if (lastJobFilter === 'older_or_none') {
          if (Number.isFinite(ms) && ms >= referenceMs - 90 * DAY_MS) return false;
        } else {
          const days = lastJobFilter === '30d' ? 30 : lastJobFilter === '90d' ? 90 : 180;
          if (!Number.isFinite(ms) || ms < referenceMs - days * DAY_MS) return false;
        }
      }
      if (q) {
        const linkedNames = (emp.linkedUserIds ?? [])
          .map((uid) => userById.get(uid)?.username ?? '')
          .join(' ');
        const hay = `${emp.displayName} ${emp.email ?? ''} ${emp.phone ?? ''} ${linkedNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortField === 'name') {
        return a.displayName.localeCompare(b.displayName, 'sv') * dir;
      }
      if (sortField === 'hoursPerMonth') {
        const diff = (a.hoursPerMonth ?? 0) - (b.hoursPerMonth ?? 0);
        if (diff !== 0) return diff * dir;
        return a.displayName.localeCompare(b.displayName, 'sv');
      }
      const aMs = a.lastJobDate ? Date.parse(a.lastJobDate) : NaN;
      const bMs = b.lastJobDate ? Date.parse(b.lastJobDate) : NaN;
      if (!Number.isFinite(aMs) && !Number.isFinite(bMs)) {
        return a.displayName.localeCompare(b.displayName, 'sv');
      }
      if (!Number.isFinite(aMs)) return 1;
      if (!Number.isFinite(bMs)) return -1;
      return (aMs - bMs) * dir;
    });
  }, [employees, search, statusFilter, lastJobFilter, minHours, sortField, sortDir, referenceMs, userById]);

  const sortArrow = (field: EmployeeSortField) =>
    sortField === field ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  const headerBtnStyle = {
    background: 'none',
    border: 'none',
    padding: 0,
    cursor: 'pointer',
    textAlign: 'left' as const,
    color: 'inherit',
  };

  const activeCount = employees.filter((e) => e.isActive).length;

  return (
    <div className="cl-stack">
      <div className="cl-row-between">
        <div className="cl-row" style={{ gap: 10 }}>
          <h2 style={{ margin: 0 }}>{t('employee.directory')}</h2>
          <span className="cl-muted">
            {t('employee.showingCount', {
              visible: visible.length,
              total: employees.length,
              active: activeCount,
            })}
          </span>
        </div>
        <button type="button" className="cl-btn cl-btn-primary" onClick={() => setEditingId('new')}>
          + {t('employee.newRecord')}
        </button>
      </div>

      {loading && <TranslationProgressBanner label={t('common.loading')} />}
      {error && <div className="cl-error">{error}</div>}

      <EmployeesFilterBar
        search={search}
        onSearchChange={setSearch}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        lastJobFilter={lastJobFilter}
        onLastJobFilterChange={setLastJobFilter}
        minHours={minHours}
        onMinHoursChange={setMinHours}
        sortField={sortField}
        onToggleSort={toggleSort}
        sortDir={sortDir}
        onToggleSortDir={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
        isFiltered={isFiltered}
        onReset={resetFilters}
      />

      <div className="cl-card cl-stack">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: GRID_COLS,
            gap: 'var(--cl-space-2)',
            padding: '0 var(--cl-space-3)',
            alignItems: 'center',
          }}
        >
          <button type="button" className="cl-label" style={headerBtnStyle} onClick={() => toggleSort('name')}>
            {t('employee.colName')}{sortArrow('name')}
          </button>
          <span className="cl-label">{t('employee.colStatus')}</span>
          <button type="button" className="cl-label" style={headerBtnStyle} onClick={() => toggleSort('lastJobDate')}>
            {t('employee.colLastJob')}{sortArrow('lastJobDate')}
          </button>
          <button
            type="button"
            className="cl-label"
            style={{ ...headerBtnStyle, textAlign: 'right' }}
            onClick={() => toggleSort('hoursPerMonth')}
          >
            {t('employee.colHoursMo')}{sortArrow('hoursPerMonth')}
          </button>
          <span className="cl-label" style={{ textAlign: 'right' }}>{t('employee.colCustomers')}</span>
          <span className="cl-label">{t('employee.colAccount')}</span>
          <span className="cl-label" style={{ textAlign: 'right' }}>{t('employee.colActions')}</span>
        </div>

        {visible.length === 0 ? (
          <p className="cl-muted" style={{ margin: 0 }}>{t('common.empty')}</p>
        ) : (
          <ul className="cl-list">
            {visible.map((emp) => {
              const linkedNames = (emp.linkedUserIds ?? [])
                .map((uid) => userById.get(uid)?.username)
                .filter(Boolean);
              return (
                <li
                  key={emp.id}
                  className={`cl-list-item ${emp.isActive ? '' : 'cl-list-item-excluded'}`}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: GRID_COLS,
                    gap: 'var(--cl-space-2)',
                    alignItems: 'center',
                  }}
                >
                  <div className="cl-stack" style={{ gap: 2, minWidth: 0 }}>
                    <button
                      type="button"
                      style={{ ...headerBtnStyle, fontWeight: 600 }}
                      onClick={() => setEditingId(emp.id)}
                    >
                      {emp.displayName}
                    </button>
                    <span className="cl-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {[emp.email, emp.phone].filter(Boolean).join(' · ') || '—'}
                    </span>
                  </div>
                  <div>
                    <span className={`cl-badge ${emp.isActive ? 'cl-badge-accent' : ''}`}>
                      {emp.isActive ? t('status.active') : t('status.inactive')}
                    </span>
                  </div>
                  <span className="cl-mono cl-muted">{formatIsoDate(emp.lastJobDate)}</span>
                  <span className="cl-mono" style={{ textAlign: 'right' }}>
                    {(emp.hoursPerMonth ?? 0).toFixed(1)} h
                  </span>
                  <span className="cl-mono" style={{ textAlign: 'right' }}>
                    {emp.customerCount ?? 0}
                  </span>
                  <span className="cl-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {linkedNames.length > 0 ? `@${linkedNames.join(', @')}` : '—'}
                  </span>
                  <div className="cl-row" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditingId(emp.id)}>
                      {t('common.edit')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editingId !== null && (editingId === 'new' || employees.find((e) => e.id === editingId)) && (
        <EmployeeEditorModal
          employee={editingId === 'new' ? null : employees.find((e) => e.id === editingId)!}
          users={users}
          onClose={() => setEditingId(null)}
          onSaved={load}
          onError={setError}
        />
      )}
    </div>
  );
}
