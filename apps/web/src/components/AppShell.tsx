import type { ReactNode } from 'react';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@checklist/shared';
import { useAuth } from '../context/AuthContext.js';
import { useLocale } from '../context/LocaleContext.js';
import { RoleBadge } from './StatusBadge.js';

const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: 'English (EN)',
  sv: 'Svenska (SV)',
  es: 'Español (ES)',
};

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { locale, setLocale, t } = useLocale();

  return (
    <div className="cl-shell">
      <header className="cl-header">
        <div className="cl-header-group">
          <h1 className="cl-brand">Checklist</h1>
          {user && (
            <>
              <RoleBadge role={user.role} />
              <span className="cl-muted">{user.displayName}</span>
            </>
          )}
        </div>

        <div className="cl-header-group">
          <label className="cl-row" style={{ gap: 'var(--cl-space-2)' }}>
            <span className="cl-muted">{t('nav.language')}</span>
            <select
              aria-label={t('nav.language')}
              className="cl-select"
              style={{ width: 'auto' }}
              value={locale}
              onChange={(e) => setLocale(e.target.value as SupportedLocale)}
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <option key={loc} value={loc}>
                  {LOCALE_LABELS[loc]}
                </option>
              ))}
            </select>
          </label>

          {user && (
            <button type="button" className="cl-btn" onClick={() => void logout()}>
              {t('auth.signOut')}
            </button>
          )}
        </div>
      </header>

      <main className="cl-main">{children}</main>
    </div>
  );
}
