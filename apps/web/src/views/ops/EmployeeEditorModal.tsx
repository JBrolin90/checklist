import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  EmployeeCustomerSummaryDto,
  EmployeeRecordDto,
  UserDto,
} from '@checklist/shared';
import { libraryApi } from '../../api/library-endpoints.js';
import { TranslationProgressBanner } from '../../components/TranslationProgressBanner.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface EmployeeEditorModalProps {
  employee: EmployeeRecordDto | null;
  users: UserDto[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (msg: string) => void;
}

const CUST_GRID_COLS = 'minmax(180px, 1fr) 104px 64px 92px';

function formatIsoDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

export function EmployeeEditorModal({
  employee,
  users,
  onClose,
  onSaved,
  onError,
}: EmployeeEditorModalProps) {
  const { t } = useLocale();
  const isEditing = employee !== null;

  const [displayName, setDisplayName] = useState(employee?.displayName ?? '');
  const [givenName, setGivenName] = useState(employee?.givenName ?? '');
  const [familyName, setFamilyName] = useState(employee?.familyName ?? '');
  const [email, setEmail] = useState(employee?.email ?? '');
  const [phone, setPhone] = useState(employee?.phone ?? '');
  const [isActive, setIsActive] = useState(employee?.isActive ?? true);
  const [saving, setSaving] = useState(false);

  const [customers, setCustomers] = useState<EmployeeCustomerSummaryDto[]>([]);
  const [loadingCust, setLoadingCust] = useState(false);
  const [custSearch, setCustSearch] = useState('');

  useEffect(() => {
    if (!employee) return;
    let active = true;
    setLoadingCust(true);
    libraryApi
      .listEmployeeCustomers(employee.id)
      .then((res) => {
        if (active) setCustomers(res.customers);
      })
      .catch((err: unknown) => {
        if (active) onError(err instanceof Error ? err.message : t('error.unknownError'));
      })
      .finally(() => {
        if (active) setLoadingCust(false);
      });
    return () => {
      active = false;
    };
  }, [employee, onError, t]);

  const userById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const linkedUsers = useMemo(
    () =>
      (employee?.linkedUserIds ?? [])
        .map((id) => userById.get(id))
        .filter((u): u is UserDto => Boolean(u)),
    [employee, userById],
  );

  const filteredCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => c.customerName.toLowerCase().includes(q));
  }, [customers, custSearch]);

  const customerStatusLabel = (status: string): string => {
    if (status === 'active') return t('status.active');
    if (status === 'inactive') return t('status.inactive');
    if (status === 'inactivity_warned') return t('status.inactivity_warned');
    if (status === 'purged') return t('status.purged');
    return status;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        displayName: displayName.trim(),
        givenName: givenName.trim() || null,
        familyName: familyName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        isActive,
      };
      if (isEditing) {
        await libraryApi.updateEmployeeRecord(employee.id, payload);
      } else {
        await libraryApi.createEmployeeRecord(payload);
      }
      await onSaved();
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  const handleLinkUser = async (userId: string) => {
    if (!employee || !userId) return;
    setSaving(true);
    try {
      await libraryApi.updateUserLinks(userId, { employeeId: employee.id });
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <form
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 680, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="cl-row-between">
          <h3 style={{ margin: 0 }}>{isEditing ? employee.displayName : t('employee.newRecord')}</h3>
          {isEditing && (
            <div className="cl-row" style={{ gap: 6 }}>
              <span className="cl-badge cl-badge-accent">
                {t('employee.hoursPerMonthBadge', { hours: (employee.hoursPerMonth ?? 0).toFixed(1) })}
              </span>
              <span className="cl-badge">
                {t('employee.lastBadge', { date: formatIsoDate(employee.lastJobDate) })}
              </span>
            </div>
          )}
        </div>

        <div className="cl-grid-2">
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('employee.displayName')}</span>
            <input className="cl-input" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('employee.email')}</span>
            <input className="cl-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('employee.givenName')}</span>
            <input className="cl-input" value={givenName} onChange={(e) => setGivenName(e.target.value)} />
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('employee.familyName')}</span>
            <input className="cl-input" value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
          </label>
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('employee.phone')}</span>
            <input className="cl-input" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label className="cl-row" style={{ gap: 6, alignSelf: 'end', paddingBottom: 8 }}>
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <span>{t('status.active')}</span>
          </label>
        </div>

        {isEditing && (
          <>
            <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span className="cl-label">{t('employee.linkedUser')}:</span>
                {linkedUsers.length === 0 ? (
                  <span className="cl-muted">{t('employee.none')}</span>
                ) : (
                  linkedUsers.map((u) => (
                    <span key={u.id} className="cl-badge">@{u.username}</span>
                  ))
                )}
              </div>
              <select
                className="cl-select"
                style={{ width: 'auto' }}
                aria-label={t('users.linkedEmployee')}
                defaultValue=""
                disabled={saving}
                onChange={(e) => {
                  const val = e.target.value;
                  e.target.value = '';
                  void handleLinkUser(val);
                }}
              >
                <option value="">{t('employee.linkUserPlaceholder')}</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    @{u.username} ({u.displayName})
                  </option>
                ))}
              </select>
            </div>

            <div className="cl-stack" style={{ gap: 8, paddingTop: 8, borderTop: '1px solid var(--cl-border)' }}>
              <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span className="cl-label">
                  {t('employee.customersWorkedFor')} ({filteredCustomers.length}
                  {filteredCustomers.length !== customers.length ? ` / ${customers.length}` : ''})
                </span>
                <input
                  className="cl-input"
                  style={{ width: 220 }}
                  placeholder={t('employee.filterCustomers')}
                  value={custSearch}
                  onChange={(e) => setCustSearch(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: CUST_GRID_COLS,
                  gap: 'var(--cl-space-2)',
                  padding: '0 var(--cl-space-3)',
                }}
              >
                <span className="cl-label">{t('employee.colCustomer')}</span>
                <span className="cl-label">{t('employee.colLastJob')}</span>
                <span className="cl-label" style={{ textAlign: 'right' }}>{t('employee.colVisits')}</span>
                <span className="cl-label" style={{ textAlign: 'right' }}>{t('employee.colHours30d')}</span>
              </div>

              {loadingCust ? (
                <TranslationProgressBanner label={t('employee.loadingCustomers')} />
              ) : filteredCustomers.length === 0 ? (
                <div className="cl-muted" style={{ padding: '8px 12px' }}>{t('employee.noMatchingCustomers')}</div>
              ) : (
                <ul className="cl-list" style={{ maxHeight: 240, overflowY: 'auto' }}>
                  {filteredCustomers.map((c) => (
                    <li
                      key={c.customerId}
                      className={`cl-list-item ${c.customerStatus === 'active' ? '' : 'cl-list-item-excluded'}`}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: CUST_GRID_COLS,
                        gap: 'var(--cl-space-2)',
                        alignItems: 'center',
                      }}
                    >
                      <div className="cl-row" style={{ gap: 6, minWidth: 0 }}>
                        <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {c.customerName}
                        </strong>
                        {c.customerStatus !== 'active' && (
                          <span className="cl-badge">{customerStatusLabel(c.customerStatus)}</span>
                        )}
                      </div>
                      <span className="cl-mono cl-muted">{formatIsoDate(c.lastJobDate)}</span>
                      <span className="cl-mono" style={{ textAlign: 'right' }}>{c.visitCount}</span>
                      <span className="cl-mono" style={{ textAlign: 'right' }}>
                        {c.hoursLast30d.toFixed(1)} h
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        <div className="cl-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="cl-btn" disabled={saving} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={saving}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </div>
  );
}
