import { useEffect, useState, type FormEvent } from 'react';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@checklist/shared';
import { api } from '../api/endpoints.js';
import { useAuth } from '../context/AuthContext.js';
import { useLocale } from '../context/LocaleContext.js';
import { RoleBadge } from './StatusBadge.js';
import { TranslationProgressBanner } from './TranslationProgressBanner.js';

export interface UserProfileModalProps {
  onClose: () => void;
}

interface EmployeeRecordSummary {
  id: string;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  lastJobDate: string | null;
  hoursPerMonth: number;
}

export function UserProfileModal({ onClose }: UserProfileModalProps) {
  const { user, refreshUser } = useAuth();
  const { locale, setLocale, t } = useLocale();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [username, setUsername] = useState(user?.username ?? '');
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [givenName, setGivenName] = useState(user?.givenName ?? '');
  const [familyName, setFamilyName] = useState(user?.familyName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLocale>(
    (user?.preferredLanguage as SupportedLocale | null) ?? locale,
  );
  const [roles, setRoles] = useState(user?.roles?.length ? user.roles : user ? [user.role] : []);
  const [isActive, setIsActive] = useState(user?.isActive ?? true);
  const [employeeRecord, setEmployeeRecord] = useState<EmployeeRecordSummary | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .me()
      .then((res) => {
        if (!active) return;
        const u = res.user;
        setUsername(u.username);
        setDisplayName(u.displayName);
        setGivenName(u.givenName ?? res.employeeRecord?.givenName ?? '');
        setFamilyName(u.familyName ?? res.employeeRecord?.familyName ?? '');
        setEmail(u.email ?? res.employeeRecord?.email ?? '');
        setPhone(u.phone ?? res.employeeRecord?.phone ?? '');
        setPreferredLanguage((u.preferredLanguage as SupportedLocale | null) ?? locale);
        setRoles(u.roles?.length ? u.roles : [u.role]);
        setIsActive(u.isActive);
        setEmployeeRecord(res.employeeRecord ?? null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : t('error.unknownError'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [locale, t]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.updateMyProfile({
        displayName: displayName.trim(),
        givenName: givenName.trim() || null,
        familyName: familyName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        preferredLanguage,
      });
      setLocale(preferredLanguage, false);
      await refreshUser();
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 600, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="cl-row" style={{ gap: 8 }}>
            <h2 style={{ margin: 0 }}>{t('profile.title')}</h2>
            {savedNotice && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
          </div>
          <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>

        {error && <div className="cl-error">{error}</div>}
        {loading && <TranslationProgressBanner label={t('common.loading')} />}

        <div className="cl-list-item cl-stack" style={{ gap: 6 }}>
          <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="cl-label">{t('profile.username')}:</span>
            <strong className="cl-mono">{username}</strong>
            <span className={`cl-badge ${isActive ? 'cl-badge-accent' : ''}`}>
              {t(isActive ? 'status.active' : 'status.inactive')}
            </span>
          </div>
          <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="cl-label">{t('profile.roles')}:</span>
            {roles.map((r) => <RoleBadge key={r} role={r} />)}
          </div>
          {employeeRecord && (
            <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="cl-label">{t('profile.employeeStats')}:</span>
              <span className="cl-badge cl-badge-accent">
                {t('employee.hoursPerMonthBadge', { hours: employeeRecord.hoursPerMonth.toFixed(1) })}
              </span>
              <span className="cl-badge">
                {t('employee.lastBadge', {
                  date: employeeRecord.lastJobDate ? employeeRecord.lastJobDate.slice(0, 10) : '—',
                })}
              </span>
            </div>
          )}
        </div>

        <form className="cl-list-item cl-stack" style={{ gap: 10 }} onSubmit={(e) => void handleSave(e)}>
          <div className="cl-grid-2">
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('employee.displayName')}</span>
              <input className="cl-input" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('employee.email')}</span>
              <input className="cl-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('employee.givenName')}</span>
              <input className="cl-input" value={givenName} onChange={(e) => setGivenName(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('employee.familyName')}</span>
              <input className="cl-input" value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('employee.phone')}</span>
              <input className="cl-input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('invite.preferredLanguage')}</span>
              <select className="cl-select" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as SupportedLocale)}>
                {SUPPORTED_LOCALES.map((loc) => (
                  <option key={loc} value={loc}>{loc.toUpperCase()}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="cl-btn" disabled={saving} onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="cl-btn cl-btn-primary" disabled={saving || loading}>
              {t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
