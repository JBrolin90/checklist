import { useState, type FormEvent } from 'react';
import {
  SUPPORTED_LOCALES,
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

export interface SysAdminUsersCardProps {
  users: UserDto[];
  customers: CustomerDto[];
  busyAction: string | null;
  onDeactivate: (userId: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onError: (msg: string | null) => void;
}

export function SysAdminUsersCard({
  users,
  customers,
  busyAction,
  onDeactivate,
  onRefresh,
  onError,
}: SysAdminUsersCardProps) {
  const { user: currentUser, refreshUser } = useAuth();
  const { t } = useLocale();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>(['employee']);
  const [customerId, setCustomerId] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLocale>('sv');
  const [inviteResult, setInviteResult] = useState<InviteUserResponse | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editRoles, setEditRoles] = useState<UserRole[]>([]);
  const [editCustomerId, setEditCustomerId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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

  const handleSaveRoles = async (u: UserDto) => {
    if (editRoles.length === 0) return;
    onError(null);
    try {
      await api.updateUserRoles(u.id, {
        roles: editRoles,
        customerId: editRoles.includes('customer') ? (editCustomerId || u.customerId || customers[0]?.id || null) : null,
      });
      setEditingUserId(null);
      await onRefresh();
      if (u.id === currentUser?.id) {
        await refreshUser();
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleDeleteUser = async (userId: string) => {
    onError(null);
    try {
      await api.deleteUser(userId);
      setConfirmDeleteId(null);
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
          <input className="cl-input" placeholder="Display Name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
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

      <ul className="cl-list">
        {users.map((u) => {
          const uRoles = u.roles?.length ? u.roles : [u.role];
          const isEditing = editingUserId === u.id;
          return (
            <li key={u.id} className="cl-list-item cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
              <div className="cl-row-between">
                <div className="cl-row">
                  <strong>{u.displayName}</strong>
                  <span className="cl-mono cl-muted">@{u.username}</span>
                  {uRoles.map((r) => <RoleBadge key={r} role={r} />)}
                  {!u.isActive && <span className="cl-muted">({t('status.inactive')})</span>}
                </div>
                <div className="cl-row">
                  {!isEditing && (
                    <button
                      type="button"
                      className="cl-btn cl-btn-sm"
                      onClick={() => {
                        setEditingUserId(u.id);
                        setEditRoles(uRoles);
                        setEditCustomerId(u.customerId ?? customers[0]?.id ?? '');
                      }}
                    >
                      {t('users.editRoles')}
                    </button>
                  )}
                  {u.isActive && (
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
              </div>
              {isEditing && (
                <div className="cl-stack" style={{ gap: 'var(--cl-space-2)' }}>
                  <RoleSelector selectedRoles={editRoles} onChange={setEditRoles} allowSysAdmin />
                  {editRoles.includes('customer') && (
                    <select className="cl-select" value={editCustomerId} onChange={(e) => setEditCustomerId(e.target.value)}>
                      {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  )}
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
  );
}
