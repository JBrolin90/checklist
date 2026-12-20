import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi } from '../api/admin-endpoints.js';
import type { HemsConnectionSettingsDto, SyncRunDto } from '../api/types.js';
import { CollapsibleSection } from '../components/CollapsibleSection.js';
import { useLocale } from '../context/LocaleContext.js';
import { SyncReportModal } from './SyncReportModal.js';

export interface SysAdminHemsSyncCardProps {
  syncRuns: SyncRunDto[];
  busyAction: string | null;
  onSync: (dryRun: boolean) => Promise<SyncRunDto | null>;
  onError: (msg: string | null) => void;
}

export function SysAdminHemsSyncCard({
  syncRuns,
  busyAction,
  onSync,
  onError,
}: SysAdminHemsSyncCardProps) {
  const { t } = useLocale();
  const [selectedRun, setSelectedRun] = useState<SyncRunDto | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [settings, setSettings] = useState<HemsConnectionSettingsDto | null>(null);
  const [host, setHost] = useState('');
  const [port, setPort] = useState('1433');
  const [database, setDatabase] = useState('HEMS_Econ');
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [trustCert, setTrustCert] = useState(true);
  const [savingCfg, setSavingCfg] = useState(false);
  const [testingCfg, setTestingCfg] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const res = await adminApi.getHemsSettings();
      setSettings(res.settings);
      setHost(res.settings.host);
      setPort(String(res.settings.port || 1433));
      setDatabase(res.settings.database || 'HEMS_Econ');
      setUser(res.settings.user);
      setTrustCert(res.settings.trustServerCertificate);
      setPassword('');
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [onError, t]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleRun = async (dryRun: boolean) => {
    const latest = await onSync(dryRun);
    if (latest) setSelectedRun(latest);
  };

  const handleTest = async () => {
    setTestingCfg(true);
    setTestResult(null);
    try {
      const parsedPort = Number.parseInt(port, 10) || 1433;
      const res = await adminApi.testHemsConnection({
        host: host.trim() || undefined,
        port: parsedPort,
        database: database.trim() || 'HEMS_Econ',
        user: user.trim() || undefined,
        ...(password ? { password } : {}),
        trustServerCertificate: trustCert,
      });
      setTestResult(
        res.ok
          ? { ok: true, msg: t('admin.hemsTestOk', { database: res.database ?? database }) }
          : { ok: false, msg: res.error ?? t('error.unknownError') },
      );
    } catch (err) {
      setTestResult({ ok: false, msg: err instanceof Error ? err.message : t('error.unknownError') });
    } finally {
      setTestingCfg(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    setSavedNotice(false);
    onError(null);
    try {
      const parsedPort = Number.parseInt(port, 10) || 1433;
      const res = await adminApi.updateHemsSettings({
        host: host.trim(),
        port: parsedPort,
        database: database.trim() || 'HEMS_Econ',
        user: user.trim(),
        ...(password ? { password } : {}),
        trustServerCertificate: trustCert,
      });
      setSettings(res.settings);
      setPassword('');
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSavingCfg(false);
    }
  };

  const sourceBadge =
    settings?.source === 'db'
      ? t('admin.hemsSourceDb')
      : settings?.source === 'env'
        ? t('admin.hemsSourceEnv')
        : t('admin.hemsSourceNone');

  return (
    <div className="cl-card cl-stack">
      <div className="cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>{t('opsLead.triggerHemsSync')}</h3>
          <span className="cl-badge">{sourceBadge}</span>
        </div>
        <button type="button" className="cl-btn cl-btn-sm" onClick={() => setShowConfig((v) => !v)}>
          {t('admin.configureConnection')}
        </button>
      </div>

      <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="cl-btn" disabled={busyAction !== null} onClick={() => void handleRun(true)}>
          {t('opsLead.dryRun')}
        </button>
        <button type="button" className="cl-btn cl-btn-primary" disabled={busyAction !== null} onClick={() => void handleRun(false)}>
          {t('opsLead.triggerHemsSync')}
        </button>
      </div>

      {showConfig && (
        <CollapsibleSection title={t('admin.hemsConnection')} defaultOpen>
          <form className="cl-stack" style={{ gap: 8 }} onSubmit={(e) => void handleSave(e)}>
            <div className="cl-grid-2">
              <label className="cl-stack" style={{ gap: 4 }}>
                <span className="cl-label">{t('admin.hemsHost')}</span>
                <input className="cl-input" required value={host} onChange={(e) => setHost(e.target.value)} placeholder="127.0.0.1" />
              </label>
              <label className="cl-stack" style={{ gap: 4 }}>
                <span className="cl-label">{t('admin.hemsPort')}</span>
                <input className="cl-input" type="number" min={1} max={65535} value={port} onChange={(e) => setPort(e.target.value)} />
              </label>
              <label className="cl-stack" style={{ gap: 4 }}>
                <span className="cl-label">{t('admin.hemsDatabase')}</span>
                <input className="cl-input" required value={database} onChange={(e) => setDatabase(e.target.value)} />
              </label>
              <label className="cl-stack" style={{ gap: 4 }}>
                <span className="cl-label">{t('admin.hemsUser')}</span>
                <input className="cl-input" required value={user} onChange={(e) => setUser(e.target.value)} />
              </label>
              <label className="cl-stack" style={{ gap: 4 }}>
                <span className="cl-label">{t('admin.hemsPassword')}</span>
                <input
                  className="cl-input"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  placeholder={settings?.hasPassword ? t('admin.hemsPasswordKeepHint') : ''}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <label className="cl-row" style={{ gap: 6, alignSelf: 'end', paddingBottom: 8 }}>
                <input type="checkbox" checked={trustCert} onChange={(e) => setTrustCert(e.target.checked)} />
                <span>{t('admin.hemsTrustCert')}</span>
              </label>
            </div>
            <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="cl-btn cl-btn-sm" disabled={testingCfg || savingCfg} onClick={() => void handleTest()}>
                {t('admin.hemsTestBtn')}
              </button>
              <button type="submit" className="cl-btn cl-btn-sm cl-btn-primary" disabled={savingCfg || !host.trim() || !user.trim()}>
                {t('common.save')}
              </button>
              {savedNotice && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
            </div>
            {testResult && (
              <div className={testResult.ok ? 'cl-banner-info' : 'cl-error'}>{testResult.msg}</div>
            )}
          </form>
        </CollapsibleSection>
      )}

      {syncRuns.length > 0 && (
        <div className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-muted" style={{ fontSize: 'var(--cl-font-size-xs)' }}>
            {t('admin.syncViewReportHint')}
          </span>
          <ul className="cl-list">
            {syncRuns.slice(0, 6).map((run) => {
              const s = run.summary;
              const counts = s
                ? ` · ${s.customers?.total ?? 0}c / ${s.employees?.total ?? 0}e / ${s.jobTypes?.total ?? 0}jt`
                : '';
              const ch = s?.changes;
              const totalNew = ch ? ch.jobTypes.created.length + ch.customers.created.length + ch.sites.created.length + ch.employees.created.length : 0;
              const totalUpd = ch ? ch.jobTypes.updated.length + ch.customers.updated.length + ch.sites.updated.length + ch.employees.updated.length : 0;
              const delta = ch ? ` · Δ +${totalNew} / ~${totalUpd}` : '';
              return (
                <li key={run.id} className="cl-list-item" style={{ padding: 0 }}>
                  <button
                    type="button"
                    className="cl-row-between"
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      color: 'inherit',
                      cursor: 'pointer',
                      textAlign: 'left',
                      padding: 'var(--cl-space-2) var(--cl-space-3)',
                      gap: 8,
                    }}
                    onClick={() => setSelectedRun(run)}
                  >
                    <span>
                      <strong>{run.source || run.externalSource || 'hems_econ'}</strong> ({t(run.dryRun ? 'admin.syncModeDry' : 'admin.syncModeLive')}) — {run.status}{counts}{delta}
                    </span>
                    <span className="cl-muted">{new Date(run.startedAt).toLocaleString()}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {selectedRun && <SyncReportModal run={selectedRun} onClose={() => setSelectedRun(null)} />}
    </div>
  );
}
