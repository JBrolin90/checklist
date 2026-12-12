import type { ReactNode } from 'react';
import { SUPPORTED_LOCALES, type SupportedLocale, type UserRole } from '@checklist/shared';
import { useAuth } from '../context/AuthContext.js';
import { useLocale } from '../context/LocaleContext.js';
import { RoleBadge } from './StatusBadge.js';

const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: 'English (EN)',
  sv: 'Svenska (SV)',
  es: 'Español (ES)',
};

export interface AppShellProps {
  children: ReactNode;
  activeRole?: UserRole | null;
  onRoleChange?: (role: UserRole) => void;
}

export function AppShell({ children, activeRole, onRoleChange }: AppShellProps) {
  const { user, logout } = useAuth();
  const { locale, setLocale, t } = useLocale();
  const userRoles = user ? (user.roles?.length ? user.roles : [user.role]) : [];

  return (
    <div className="cl-shell">
      <header className="cl-header">
        <div className="cl-header-group">
          <h1 className="cl-brand">Checklist</h1>
          {user && (
            <>
              {userRoles.map((r) => (
                <RoleBadge key={r} role={r} />
              ))}
              <span className="cl-muted">{user.displayName}</span>
            </>
          )}
        </div>

        <div className="cl-header-group">
          {user && userRoles.length > 1 && activeRole && onRoleChange && (
            <label className="cl-row" style={{ gap: 'var(--cl-space-2)' }}>
              <span className="cl-muted">{t('nav.switchRole')}</span>
              <select
                aria-label={t('nav.switchRole')}
                className="cl-select"
                style={{ width: 'auto' }}
                value={activeRole}
                onChange={(e) => onRoleChange(e.target.value as UserRole)}
              >
                {userRoles.map((r) => (
                  <option key={r} value={r}>
                    {t(`role.${r}`)}
                  </option>
                ))}
              </select>
            </label>
          )}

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
