import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  SUPPORTED_LOCALES,
  userHasRole,
  type InviteUserResponse,
  type SupportedLocale,
  type UserRole,
} from '@checklist/shared';
import type { EmployeeRecordDto } from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import type { CustomerDto, UserDto } from '../../api/types.js';
import { RoleSelector } from '../../components/RoleSelector.js';
import { RoleBadge } from '../../components/StatusBadge.js';
import { useAuth } from '../../context/AuthContext.js';
import { useLocale } from '../../context/LocaleContext.js';

export function UsersInvitePanel() {
  const { user: currentUser, refreshUser } = useAuth();
  const { t } = useLocale();
  const allowSysAdmin = currentUser ? userHasRole(currentUser, 'sys_admin') : false;

  const [users, setUsers] = useState<UserDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecordDto[]>([]);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>(['employee']);
  const [customerId, setCustomerId] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLocale>('sv');
  const [inviteResult, setInviteResult] = useState<InviteUserResponse | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editRoles, setEditRoles] = useState<UserRole[]>([]);
  const [editCustomerId, setEditCustomerId] = useState('');
  const [editEmployeeId, setEditEmployeeId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [uRes, cRes, eRes] = await Promise.all([
        api.listUsers(),
        api.listCustomers(),
        libraryApi.listEmployeeRecords(),
      ]);
      setUsers(uRes.users);
      setCustomers(cRes.customers);
      setEmployees(eRes.employees);
      setCustomerId((p) => p || cRes.customers[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedRoles.length === 0) return;
    setError(null);
    setInviteResult(null);
    try {
      const res = await api.inviteUser({
        username: username.trim(),
        displayName: displayName.trim(),
        roles: selectedRoles,
        customerId: selectedRoles.includes('customer') ? customerId : null,
        preferredLanguage,
      });
      setInviteResult(res);
      setUsername('');
      setDisplayName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleSaveRoles = async (u: UserDto) => {
    if (editRoles.length === 0) return;
    setError(null);
    try {
      await api.updateUserRoles(u.id, {
        roles: editRoles,
        customerId: editCustomerId || null,
      });
      await libraryApi.updateUserLinks(u.id, {
        customerId: editCustomerId || null,
        employeeId: editEmployeeId || null,
      });
      setEditingUserId(null);
      await load();
      if (u.id === currentUser?.id) {
        await refreshUser();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setError(null);
    try {
      await api.deleteUser(userId);
      setConfirmDeleteId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <form className="cl-card cl-stack" onSubmit={(e) => void handleInvite(e)}>
        <h3 style={{ margin: 0 }}>{t('opsLead.inviteUser')}</h3>
        <div className="cl-grid-2">
          <input className="cl-input" placeholder={t('auth.username')} required value={username} onChange={(e) => setUsername(e.target.value)} />
          <input className="cl-input" placeholder="Display Name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          <select className="cl-select" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as SupportedLocale)}>
            {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{loc.toUpperCase()}</option>)}
          </select>
        </div>

        <RoleSelector selectedRoles={selectedRoles} onChange={setSelectedRoles} allowSysAdmin={allowSysAdmin} />

        {selectedRoles.includes('customer') && (
          <select className="cl-select" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}

        <div>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={selectedRoles.length === 0}>
            {t('opsLead.inviteUser')}
          </button>
        </div>

        {inviteResult && (
          <div className="cl-stack">
            <div className="cl-otp-box">{inviteResult.otp}</div>
            <p className="cl-muted" style={{ margin: 0 }}>
              {t('opsLead.oralOtpGenerated', { otp: inviteResult.otp })} ({inviteResult.username})
            </p>
          </div>
        )}
      </form>

      <div className="cl-card cl-stack">
        <h3 style={{ margin: 0 }}>{t('nav.users')}</h3>
        <ul className="cl-list">
          {users.map((u) => {
            const uRoles = u.roles?.length ? u.roles : [u.role];
            const isEditing = editingUserId === u.id;
            const canEdit = allowSysAdmin || !uRoles.includes('sys_admin');
            return (
              <li key={u.id} className="cl-list-item cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
                <div className="cl-row-between">
                  <div className="cl-row">
                    <strong>{u.displayName}</strong>
                    <span className="cl-mono cl-muted">@{u.username}</span>
                    {uRoles.map((r) => <RoleBadge key={r} role={r} />)}
                  </div>
                  <div className="cl-row">
                    <span className="cl-muted">{u.isActive ? t('status.active') : t('status.inactive')}</span>
                    {canEdit && !isEditing && (
                      <button
                        type="button"
                        className="cl-btn cl-btn-sm"
                        onClick={() => {
                          setEditingUserId(u.id);
                          setEditRoles(uRoles);
                          setEditCustomerId(u.customerId ?? '');
                          setEditEmployeeId(u.employeeId ?? '');
                        }}
                      >
                        {t('users.editRoles')}
                      </button>
                    )}
                    {canEdit && u.id !== currentUser?.id && confirmDeleteId === u.id ? (
                      <>
                        <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" onClick={() => void handleDeleteUser(u.id)}>
                          {t('common.confirm')}
                        </button>
                        <button type="button" className="cl-btn cl-btn-sm" onClick={() => setConfirmDeleteId(null)}>
                          {t('common.cancel')}
                        </button>
                      </>
                    ) : canEdit && u.id !== currentUser?.id ? (
                      <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" onClick={() => setConfirmDeleteId(u.id)}>
                        {t('common.delete')}
                      </button>
                    ) : null}
                  </div>
                </div>
                {isEditing && (
                  <div className="cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
                    <RoleSelector selectedRoles={editRoles} onChange={setEditRoles} allowSysAdmin={allowSysAdmin} />
                    <div className="cl-grid-2">
                      <label className="cl-label">
                        {t('users.linkedCustomer')}
                        <select className="cl-select" value={editCustomerId} onChange={(e) => setEditCustomerId(e.target.value)}>
                          <option value="">{t('users.noLink')}</option>
                          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </label>
                      <label className="cl-label">
                        {t('users.linkedEmployee')}
                        <select className="cl-select" value={editEmployeeId} onChange={(e) => setEditEmployeeId(e.target.value)}>
                          <option value="">{t('users.noLink')}</option>
                          {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.displayName}</option>)}
                        </select>
                      </label>
                    </div>
                    <div className="cl-row">
                      <button type="button" className="cl-btn cl-btn-sm cl-btn-primary" disabled={editRoles.length === 0} onClick={() => void handleSaveRoles(u)}>
                        {t('users.saveRoles')}
                      </button>
                      <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditingUserId(null)}>
                        {t('common.cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
