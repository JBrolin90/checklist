import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  SUPPORTED_LOCALES,
  userHasRole,
  type EmployeeRecordDto,
  type InviteUserResponse,
  type SupportedLocale,
  type UserRole,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import type { CustomerDto, UserDto } from '../../api/types.js';
import { RoleSelector } from '../../components/RoleSelector.js';
import { RoleBadge } from '../../components/StatusBadge.js';
import { useAuth } from '../../context/AuthContext.js';
import { useLocale } from '../../context/LocaleContext.js';
import { UserEditorModal } from './UserEditorModal.js';

const USER_GRID_COLS = 'minmax(160px, 1.1fr) minmax(150px, 1fr) minmax(160px, 1.2fr) 86px 140px';

export function UsersInvitePanel() {
  const { user: currentUser } = useAuth();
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

  const empById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const custById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const editingUser = editingUserId ? (users.find((u) => u.id === editingUserId) ?? null) : null;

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

  const handleDeleteUser = async (userId: string) => {
    setError(null);
    try {
      await api.deleteUser(userId);
      setConfirmDeleteId(null);
      if (editingUserId === userId) setEditingUserId(null);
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
          <input className="cl-input" placeholder={t('employee.displayName')} required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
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
        <h3 style={{ margin: 0 }}>{t('nav.users')} ({users.length})</h3>
        <div style={{ display: 'grid', gridTemplateColumns: USER_GRID_COLS, gap: 'var(--cl-space-2)', padding: '0 var(--cl-space-3)' }}>
          <span className="cl-label">{t('users.colUsername')}</span>
          <span className="cl-label">{t('users.roles')}</span>
          <span className="cl-label">{t('users.colConnected')}</span>
          <span className="cl-label">{t('profile.status')}</span>
          <span className="cl-label" style={{ textAlign: 'right' }}>{t('employee.colActions')}</span>
        </div>
        <ul className="cl-list">
          {users.map((u) => {
            const uRoles = u.roles?.length ? u.roles : [u.role];
            const canEdit = allowSysAdmin || !uRoles.includes('sys_admin');
            const connected = [
              u.employeeId ? empById.get(u.employeeId)?.displayName : null,
              u.customerId ? custById.get(u.customerId)?.name : null,
            ].filter(Boolean).join(', ');
            return (
              <li
                key={u.id}
                className="cl-list-item"
                style={{ display: 'grid', gridTemplateColumns: USER_GRID_COLS, gap: 'var(--cl-space-2)', alignItems: 'center' }}
              >
                {canEdit ? (
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', textAlign: 'left' }}
                    onClick={() => setEditingUserId(u.id)}
                  >
                    <strong className="cl-mono">{u.username}</strong>
                  </button>
                ) : (
                  <strong className="cl-mono">{u.username}</strong>
                )}
                <div className="cl-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  {uRoles.map((r) => <RoleBadge key={r} role={r} />)}
                </div>
                <span className="cl-muted">{connected || '—'}</span>
                <span className="cl-muted">{u.isActive ? t('status.active') : t('status.inactive')}</span>
                <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                  {canEdit && (
                    <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditingUserId(u.id)}>
                      {t('common.edit')}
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
              </li>
            );
          })}
        </ul>
      </div>

      {editingUser && (
        <UserEditorModal
          user={editingUser}
          allUsers={users}
          customers={customers}
          employees={employees}
          allowSysAdmin={allowSysAdmin}
          canDelete={allowSysAdmin || !(editingUser.roles?.includes('sys_admin') || editingUser.role === 'sys_admin')}
          onSaved={load}
          onDelete={handleDeleteUser}
          onError={setError}
          onClose={() => setEditingUserId(null)}
        />
      )}
    </div>
  );
}
