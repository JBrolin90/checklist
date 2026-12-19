import { useState, type ReactNode } from 'react';
import { SUPPORTED_LOCALES, type SupportedLocale, type UserRole } from '@checklist/shared';
import { useAuth } from '../context/AuthContext.js';
import { useLocale } from '../context/LocaleContext.js';
import { HeaderClock } from './HeaderClock.js';
import { RoleBadge } from './StatusBadge.js';
import { UserProfileModal } from './UserProfileModal.js';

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
  const [showProfile, setShowProfile] = useState(false);
  const userRoles = user ? (user.roles?.length ? user.roles : [user.role]) : [];

  return (
    <div className="cl-shell">
      <header className="cl-header">
        <div className="cl-header-group">
          <h1 className="cl-brand">Checklist</h1>
          {user && (
            <>
              {userRoles.length > 1 && onRoleChange ? (
                <div role="tablist" aria-label={t('nav.switchRole')} className="cl-role-grid">
                  {userRoles.map((r) => {
                    const isSelected = r === activeRole;
                    return (
                      <button
                        key={r}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        className={isSelected ? 'cl-role-chip cl-role-chip-active' : 'cl-role-chip'}
                        onClick={() => onRoleChange(r)}
                      >
                        {t(`role.${r}`)}
                      </button>
                    );
                  })}
                </div>
              ) : userRoles[0] ? (
                <RoleBadge role={userRoles[0]} />
              ) : null}
              <button
                type="button"
                className="cl-muted"
                title={t('profile.myDetails')}
                onClick={() => setShowProfile(true)}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textDecoration: 'underline' }}
              >
                {user.displayName}
              </button>
            </>
          )}
        </div>

        <HeaderClock />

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
      {showProfile && <UserProfileModal onClose={() => setShowProfile(false)} />}
    </div>
  );
}
