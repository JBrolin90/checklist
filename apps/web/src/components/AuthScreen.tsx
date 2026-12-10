import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client.js';
import { useAuth } from '../context/AuthContext.js';
import { useLocale } from '../context/LocaleContext.js';

type AuthTab = 'login' | 'activate';

export function AuthScreen() {
  const { login, activate, sessionExpired } = useAuth();
  const { locale, t } = useLocale();
  const [tab, setTab] = useState<AuthTab>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login({ username: username.trim(), password });
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? t('error.invalidCredentials')
          : err instanceof Error
            ? err.message
            : t('error.unknownError'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await activate({
        username: username.trim(),
        otp: otp.trim(),
        newPassword,
        preferredLanguage: locale,
      });
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? t('error.invalidOtp')
          : err instanceof Error
            ? err.message
            : t('error.unknownError'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cl-auth-wrap cl-card cl-stack">
      <div className="cl-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'login'}
          className={`cl-tab ${tab === 'login' ? 'cl-tab-active' : ''}`}
          onClick={() => {
            setTab('login');
            setError(null);
          }}
        >
          {t('auth.loginTitle')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'activate'}
          className={`cl-tab ${tab === 'activate' ? 'cl-tab-active' : ''}`}
          onClick={() => {
            setTab('activate');
            setError(null);
          }}
        >
          {t('auth.activateTitle')}
        </button>
      </div>

      {sessionExpired && <div className="cl-banner-warn">{t('auth.sessionExpired')}</div>}
      {error && <div className="cl-error">{error}</div>}

      {tab === 'login' ? (
        <form className="cl-stack" onSubmit={(e) => void handleLogin(e)}>
          <label className="cl-label">
            {t('auth.username')}
            <input
              className="cl-input"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="cl-label">
            {t('auth.password')}
            <input
              type="password"
              className="cl-input"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={submitting}>
            {submitting ? t('common.loading') : t('auth.signIn')}
          </button>
        </form>
      ) : (
        <form className="cl-stack" onSubmit={(e) => void handleActivate(e)}>
          <p className="cl-muted" style={{ margin: 0 }}>
            {t('auth.otpHint')}
          </p>
          <label className="cl-label">
            {t('auth.username')}
            <input
              className="cl-input"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="cl-label">
            {t('auth.otp')}
            <input
              className="cl-input cl-mono"
              placeholder="XXXX-XXXX"
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.toUpperCase())}
            />
          </label>
          <label className="cl-label">
            {t('auth.newPassword')}
            <input
              type="password"
              className="cl-input"
              autoComplete="new-password"
              minLength={8}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </label>
          <button type="submit" className="cl-btn cl-btn-primary" disabled={submitting}>
            {submitting ? t('common.loading') : t('auth.activate')}
          </button>
        </form>
      )}
    </div>
  );
}
