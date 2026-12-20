import { useMemo, useState } from 'react';
import {
  SUPPORTED_LOCALES,
  type InviteUserResponse,
  type SupportedLocale,
  type UserDto,
  type UserRole,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import { RoleBadge } from '../../components/StatusBadge.js';
import { useAuth } from '../../context/AuthContext.js';
import { useLocale } from '../../context/LocaleContext.js';
import { suggestUsername } from './invite-helpers.js';

export interface InviteAccountSectionProps {
  mode: 'customer' | 'employee';
  entityId: string;
  defaultDisplayName: string;
  defaultGivenName?: string | null;
  defaultFamilyName?: string | null;
  defaultEmail?: string | null;
  defaultPhone?: string | null;
  users: UserDto[];
  linkedUserIds?: string[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
}

export function InviteAccountSection({
  mode,
  entityId,
  defaultDisplayName,
  defaultGivenName,
  defaultFamilyName,
  defaultEmail,
  defaultPhone,
  users,
  linkedUserIds = [],
  onChanged,
  onError,
}: InviteAccountSectionProps) {
  const { user: currentUser } = useAuth();
  const { locale, t } = useLocale();
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [username, setUsername] = useState(() =>
    suggestUsername(defaultGivenName, defaultFamilyName, defaultDisplayName),
  );
  const [displayName, setDisplayName] = useState(defaultDisplayName);
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLocale>(locale);
  const [email, setEmail] = useState(defaultEmail ?? '');
  const [phone, setPhone] = useState(defaultPhone ?? '');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteResult, setInviteResult] = useState<InviteUserResponse | null>(null);

  const linkedUsers = useMemo(() => {
    if (mode === 'customer') return users.filter((u) => u.customerId === entityId);
    const idSet = new Set(linkedUserIds);
    return users.filter((u) => u.employeeId === entityId || idSet.has(u.id));
  }, [entityId, linkedUserIds, mode, users]);

  const unlinkableUsers = useMemo(() => {
    const already = new Set(linkedUsers.map((u) => u.id));
    return users.filter((u) => !already.has(u.id) && (mode === 'employee' ? !u.employeeId : !u.customerId));
  }, [linkedUsers, mode, users]);

  const employeeLimitReached = mode === 'employee' && linkedUsers.length >= 1;

  const openForm = () => {
    setUsername(suggestUsername(defaultGivenName, defaultFamilyName, defaultDisplayName));
    setDisplayName(defaultDisplayName);
    setEmail(defaultEmail ?? '');
    setPhone(defaultPhone ?? '');
    setPreferredLanguage(locale);
    setInviteResult(null);
    setShowInviteForm(true);
  };

  const handleGenerateInvite = async () => {
    const trimmedUser = username.trim();
    const trimmedName = displayName.trim();
    if (!trimmedUser || !trimmedName) return;
    setBusy(true);
    setInviteResult(null);
    try {
      const targetRole: UserRole = mode;
      const res = await api.inviteUser({
        username: trimmedUser,
        displayName: trimmedName,
        givenName: defaultGivenName?.trim() || null,
        familyName: defaultFamilyName?.trim() || null,
        roles: [targetRole],
        customerId: mode === 'customer' ? entityId : undefined,
        employeeId: mode === 'employee' ? entityId : undefined,
        preferredLanguage,
        email: email.trim() || null,
        phone: phone.trim() || null,
      });
      setInviteResult(res);
      setShowInviteForm(false);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateOtp = async (u: UserDto) => {
    setBusy(true);
    setInviteResult(null);
    try {
      const uRoles = u.roles?.length ? u.roles : [u.role];
      const nextRoles = Array.from(new Set<UserRole>([...uRoles, mode]));
      const res = await api.inviteUser({
        username: u.username,
        displayName: u.displayName,
        roles: nextRoles,
        customerId: mode === 'customer' ? entityId : (u.customerId ?? undefined),
        employeeId: mode === 'employee' ? entityId : (u.employeeId ?? undefined),
        preferredLanguage: (u.preferredLanguage as SupportedLocale | null) ?? locale,
      });
      setInviteResult(res);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (userId: string) => {
    setBusy(true);
    try {
      await api.deleteUser(userId);
      setConfirmDeleteId(null);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  const handleLinkExisting = async (userId: string) => {
    if (!userId) return;
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    setBusy(true);
    try {
      const existingRoles = target.roles?.length ? target.roles : [target.role];
      const mergedRoles = Array.from(new Set<UserRole>([...existingRoles, mode]));
      await api.updateUserRoles(userId, {
        roles: mergedRoles,
        customerId: mode === 'customer' ? entityId : (target.customerId ?? undefined),
      });
      await libraryApi.updateUserLinks(userId, {
        ...(mode === 'customer' ? { customerId: entityId } : { employeeId: entityId }),
      });
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cl-stack" style={{ gap: 8 }}>
      <p className="cl-muted" style={{ margin: 0 }}>
        {t(mode === 'customer' ? 'invite.customerHint' : 'invite.employeeHint')}
      </p>

      <div className="cl-stack" style={{ gap: 6 }}>
        <span className="cl-label">{t('invite.linkedAccounts')} ({linkedUsers.length})</span>
        {linkedUsers.length === 0 ? (
          <div className="cl-muted">{t('invite.noAccounts')}</div>
        ) : (
          <ul className="cl-list">
            {linkedUsers.map((u) => {
              const uRoles = u.roles?.length ? u.roles : [u.role];
              const canDelete = u.id !== currentUser?.id;
              return (
                <li key={u.id} className="cl-list-item cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <strong className="cl-mono">{u.username}</strong>
                    {uRoles.map((r) => <RoleBadge key={r} role={r} />)}
                    <span className={`cl-badge ${u.activatedAt ? 'cl-badge-accent' : ''}`}>
                      {t(u.activatedAt ? 'invite.activated' : 'invite.pendingActivation')}
                    </span>
                  </div>
                  <div className="cl-row" style={{ gap: 6 }}>
                    <button type="button" className="cl-btn cl-btn-sm" disabled={busy} onClick={() => void handleRegenerateOtp(u)}>
                      {t('invite.newOtp')}
                    </button>
                    {canDelete && confirmDeleteId === u.id ? (
                      <>
                        <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" disabled={busy} onClick={() => void handleDelete(u.id)}>
                          {t('common.confirm')}
                        </button>
                        <button type="button" className="cl-btn cl-btn-sm" disabled={busy} onClick={() => setConfirmDeleteId(null)}>
                          {t('common.cancel')}
                        </button>
                      </>
                    ) : canDelete ? (
                      <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" disabled={busy} onClick={() => setConfirmDeleteId(u.id)}>
                        {t('common.delete')}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {employeeLimitReached ? (
        <div className="cl-muted">{t('invite.oneEmployeeAccountNote')}</div>
      ) : !showInviteForm ? (
        <div className="cl-row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="cl-btn cl-btn-sm cl-btn-primary" disabled={busy} onClick={openForm}>
            {t(mode === 'customer' ? 'invite.inviteCustomerBtn' : 'invite.inviteEmployeeBtn')}
          </button>
          {unlinkableUsers.length > 0 && (
            <select
              className="cl-select"
              style={{ width: 'auto', minWidth: 200 }}
              aria-label={t('invite.linkExisting')}
              defaultValue=""
              disabled={busy}
              onChange={(e) => {
                const val = e.target.value;
                e.target.value = '';
                void handleLinkExisting(val);
              }}
            >
              <option value="">{t('invite.linkExisting')}</option>
              {unlinkableUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.username}</option>
              ))}
            </select>
          )}
        </div>
      ) : (
        <div className="cl-list-item cl-stack" style={{ gap: 8 }}>
          <div className="cl-grid-2">
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('auth.username')}</span>
              <input className="cl-input" value={username} onChange={(e) => setUsername(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('employee.displayName')}</span>
              <input className="cl-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('invite.preferredLanguage')}</span>
              <select className="cl-select" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as SupportedLocale)}>
                {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{loc.toUpperCase()}</option>)}
              </select>
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('employee.email')}</span>
              <input className="cl-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('employee.phone')}</span>
              <input className="cl-input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
          </div>
          <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
            <button type="button" className="cl-btn cl-btn-sm" disabled={busy} onClick={() => setShowInviteForm(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-sm cl-btn-primary"
              disabled={busy || username.trim().length < 3 || !displayName.trim()}
              onClick={() => void handleGenerateInvite()}
            >
              {t('invite.sendInvite')}
            </button>
          </div>
        </div>
      )}

      {inviteResult && (
        <div className="cl-list-item cl-stack" style={{ gap: 6 }}>
          <div className="cl-otp-box">{inviteResult.otp}</div>
          <div className="cl-muted">
            {t('opsLead.oralOtpGenerated', { otp: inviteResult.otp })} ({inviteResult.username}) · {t('invite.otpExpires')}: {inviteResult.expiresAt.slice(0, 16).replace('T', ' ')} UTC
          </div>
        </div>
      )}
    </div>
  );
}
