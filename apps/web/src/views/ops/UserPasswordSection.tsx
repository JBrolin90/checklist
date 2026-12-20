import { useState } from 'react';
import type { InviteUserResponse, SupportedLocale, UserRole } from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import type { UserDto } from '../../api/types.js';
import { useLocale } from '../../context/LocaleContext.js';

export interface UserPasswordSectionProps {
  user: UserDto;
  onUpdated: () => Promise<void>;
  onError: (msg: string) => void;
}

export function UserPasswordSection({ user, onUpdated, onError }: UserPasswordSectionProps) {
  const { locale, t } = useLocale();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [inviteResult, setInviteResult] = useState<InviteUserResponse | null>(null);

  const handleChangePassword = async () => {
    if (newPassword.length < 8) {
      onError(t('users.passwordMinHint'));
      return;
    }
    if (newPassword !== confirmPassword) {
      onError(t('users.passwordMismatch'));
      return;
    }
    setBusy(true);
    setSavedNotice(false);
    try {
      await api.setUserPassword(user.id, { newPassword });
      setNewPassword('');
      setConfirmPassword('');
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
      await onUpdated();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateOtp = async () => {
    setBusy(true);
    setInviteResult(null);
    try {
      const roles: UserRole[] = user.roles?.length ? user.roles : [user.role];
      const res = await api.inviteUser({
        username: user.username,
        displayName: user.displayName,
        roles,
        customerId: user.customerId ?? undefined,
        employeeId: user.employeeId ?? undefined,
        preferredLanguage: (user.preferredLanguage as SupportedLocale | null) ?? locale,
      });
      setInviteResult(res);
      await onUpdated();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cl-stack" style={{ gap: 8 }}>
      <div className="cl-grid-2">
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('users.newPassword')}</span>
          <input
            className="cl-input"
            type="password"
            autoComplete="new-password"
            placeholder={t('users.passwordMinHint')}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('users.confirmPassword')}</span>
          <input
            className="cl-input"
            type="password"
            autoComplete="new-password"
            placeholder={t('users.passwordMinHint')}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </label>
      </div>
      <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="cl-btn cl-btn-sm cl-btn-primary"
          disabled={busy || newPassword.length < 8 || confirmPassword.length === 0}
          onClick={() => void handleChangePassword()}
        >
          {t('users.changePassword')}
        </button>
        <button type="button" className="cl-btn cl-btn-sm" disabled={busy} onClick={() => void handleRegenerateOtp()}>
          {t('invite.newOtp')}
        </button>
        {savedNotice && <span className="cl-badge cl-badge-accent">{t('users.passwordUpdated')}</span>}
      </div>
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
