import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  SUPPORTED_LOCALES,
  type InviteUserResponse,
  type SupportedLocale,
  type UserRole,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import type { CustomerDto, UserDto } from '../../api/types.js';
import { RoleBadge } from '../../components/StatusBadge.js';
import { useLocale } from '../../context/LocaleContext.js';

const INVITABLE_ROLES: UserRole[] = ['employee', 'customer', 'ops_lead'];

export function UsersInvitePanel() {
  const { t } = useLocale();
  const [users, setUsers] = useState<UserDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('employee');
  const [customerId, setCustomerId] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLocale>('sv');
  const [inviteResult, setInviteResult] = useState<InviteUserResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [uRes, cRes] = await Promise.all([api.listUsers(), api.listCustomers()]);
      setUsers(uRes.users);
      setCustomers(cRes.customers);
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
    setError(null);
    setInviteResult(null);
    try {
      const res = await api.inviteUser({
        username: username.trim(),
        displayName: displayName.trim(),
        role,
        customerId: role === 'customer' ? customerId : null,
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

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <form className="cl-card cl-stack" onSubmit={(e) => void handleInvite(e)}>
        <h3 style={{ margin: 0 }}>{t('opsLead.inviteUser')}</h3>
        <div className="cl-grid-2">
          <input className="cl-input" placeholder={t('auth.username')} required value={username} onChange={(e) => setUsername(e.target.value)} />
          <input className="cl-input" placeholder="Display Name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          <select className="cl-select" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            {INVITABLE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select className="cl-select" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as SupportedLocale)}>
            {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{loc.toUpperCase()}</option>)}
          </select>
        </div>

        {role === 'customer' && (
          <select className="cl-select" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}

        <div>
          <button type="submit" className="cl-btn cl-btn-primary">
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
          {users.map((u) => (
            <li key={u.id} className="cl-list-item cl-row-between">
              <div className="cl-row">
                <strong>{u.displayName}</strong>
                <span className="cl-mono cl-muted">@{u.username}</span>
                <RoleBadge role={u.role} />
              </div>
              <span className="cl-muted">{u.isActive ? t('status.active') : t('status.inactive')}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
