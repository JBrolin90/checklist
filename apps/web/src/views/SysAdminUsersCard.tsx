import { useMemo, useState, type FormEvent } from 'react';
import {
  SUPPORTED_LOCALES,
  type EmployeeRecordDto,
  type InviteUserResponse,
  type SupportedLocale,
  type UserRole,
} from '@checklist/shared';
import { api } from '../api/endpoints.js';
import type { CustomerDto, UserDto } from '../api/types.js';
import { RoleSelector } from '../components/RoleSelector.js';
import { RoleBadge } from '../components/StatusBadge.js';
import { useAuth } from '../context/AuthContext.js';
import { useLocale } from '../context/LocaleContext.js';
import { UserEditorModal } from './ops/UserEditorModal.js';

const USER_GRID_COLS = 'minmax(160px, 1.1fr) minmax(150px, 1fr) minmax(160px, 1.2fr) 86px 190px';
const LINK_BTN_STYLE = { background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', textAlign: 'left' as const };

export interface SysAdminUsersCardProps {
  users: UserDto[];
  customers: CustomerDto[];
  employees: EmployeeRecordDto[];
  busyAction: string | null;
  onDeactivate: (userId: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onError: (msg: string | null) => void;
}

export function SysAdminUsersCard({
  users,
  customers,
  employees,
  busyAction,
  onDeactivate,
  onRefresh,
  onError,
}: SysAdminUsersCardProps) {
  const { user: currentUser } = useAuth();
  const { t } = useLocale();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>(['employee']);
  const [customerId, setCustomerId] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLocale>('sv');
  const [inviteResult, setInviteResult] = useState<InviteUserResponse | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const empById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const custById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const editingUser = editingUserId ? (users.find((u) => u.id === editingUserId) ?? null) : null;

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedRoles.length === 0) return;
    onError(null);
    setInviteResult(null);
    try {
      const targetCustomerId = customerId || customers[0]?.id || '';
      const res = await api.inviteUser({
        username: username.trim(),
        displayName: displayName.trim(),
        roles: selectedRoles,
        customerId: selectedRoles.includes('customer') ? targetCustomerId : null,
        preferredLanguage,
      });
      setInviteResult(res);
      setUsername('');
      setDisplayName('');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleDeleteUser = async (userId: string) => {
    onError(null);
    try {
      await api.deleteUser(userId);
      setConfirmDeleteId(null);
      if (editingUserId === userId) setEditingUserId(null);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-card cl-stack">
      <h3 style={{ margin: 0 }}>{t('admin.usersManagement')}</h3>

      <form className="cl-list-item cl-stack" onSubmit={(e) => void handleInvite(e)}>
        <strong>{t('opsLead.inviteUser')}</strong>
        <div className="cl-grid-2">
          <input className="cl-input" placeholder={t('auth.username')} required value={username} onChange={(e) => setUsername(e.target.value)} />
          <input className="cl-input" placeholder={t('employee.displayName')} required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          <select className="cl-select" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as SupportedLocale)}>
            {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{loc.toUpperCase()}</option>)}
          </select>
        </div>
        <RoleSelector selectedRoles={selectedRoles} onChange={setSelectedRoles} allowSysAdmin />
        {selectedRoles.includes('customer') && (
          <select className="cl-select" value={customerId || customers[0]?.id || ''} onChange={(e) => setCustomerId(e.target.value)} required>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <div>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={selectedRoles.length === 0 || busyAction !== null}>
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
              <button type="button" style={LINK_BTN_STYLE} onClick={() => setEditingUserId(u.id)}>
                <strong className="cl-mono">{u.username}</strong>
              </button>
              <div className="cl-row" style={{ gap: 4, flexWrap: 'wrap' }}>
                {uRoles.map((r) => <RoleBadge key={r} role={r} />)}
              </div>
              <span className="cl-muted">{connected || '—'}</span>
              <span className="cl-muted">{u.isActive ? t('status.active') : t('status.inactive')}</span>
              <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditingUserId(u.id)}>
                  {t('common.edit')}
                </button>
                {u.isActive && u.id !== currentUser?.id && (
                  <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" disabled={busyAction !== null} onClick={() => void onDeactivate(u.id)}>
                    {t('opsLead.deactivateCustomer').split(' ')[0]}
                  </button>
                )}
                {u.id !== currentUser?.id && confirmDeleteId === u.id ? (
                  <>
                    <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" disabled={busyAction !== null} onClick={() => void handleDeleteUser(u.id)}>
                      {t('common.confirm')}
                    </button>
                    <button type="button" className="cl-btn cl-btn-sm" disabled={busyAction !== null} onClick={() => setConfirmDeleteId(null)}>
                      {t('common.cancel')}
                    </button>
                  </>
                ) : u.id !== currentUser?.id ? (
                  <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" disabled={busyAction !== null} onClick={() => setConfirmDeleteId(u.id)}>
                    {t('common.delete')}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {editingUser && (
        <UserEditorModal
          user={editingUser}
          allUsers={users}
          customers={customers}
          employees={employees}
          allowSysAdmin
          canDelete
          onSaved={onRefresh}
          onDelete={handleDeleteUser}
          onError={(msg) => onError(msg)}
          onClose={() => setEditingUserId(null)}
        />
      )}
    </div>
  );
}
