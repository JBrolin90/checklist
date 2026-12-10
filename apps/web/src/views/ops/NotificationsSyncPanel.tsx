import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/endpoints.js';
import type { NotificationDto, SyncRunDto } from '../../api/types.js';
import { useLocale } from '../../context/LocaleContext.js';

export function NotificationsSyncPanel() {
  const { t } = useLocale();
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [syncRuns, setSyncRuns] = useState<SyncRunDto[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [nRes, sRes] = await Promise.all([api.listNotifications(), api.listSyncRuns()]);
      setNotifications(nRes.notifications);
      setSyncRuns(sRes.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const handleSync = async (dryRun: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await api.triggerHemsSync(dryRun);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cl-stack">
      {error && <div className="cl-error">{error}</div>}

      <div className="cl-card cl-stack">
        <h3 style={{ margin: 0 }}>{t('opsLead.inactivityWarnings')}</h3>
        {notifications.length === 0 ? (
          <p className="cl-muted" style={{ margin: 0 }}>{t('common.empty')}</p>
        ) : (
          <ul className="cl-list">
            {notifications.map((n) => (
              <li key={n.id} className="cl-list-item cl-row-between">
                <div className="cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
                  <strong>{n.title}</strong>
                  <span>{n.body}</span>
                </div>
                {!n.readAt && (
                  <button type="button" className="cl-btn cl-btn-sm" onClick={() => void handleMarkRead(n.id)}>
                    {t('common.confirm')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="cl-card cl-stack">
        <h3 style={{ margin: 0 }}>{t('opsLead.triggerHemsSync')}</h3>
        <div className="cl-row">
          <button type="button" className="cl-btn" disabled={busy} onClick={() => void handleSync(true)}>
            {t('opsLead.dryRun')}
          </button>
          <button type="button" className="cl-btn cl-btn-primary" disabled={busy} onClick={() => void handleSync(false)}>
            {t('opsLead.triggerHemsSync')}
          </button>
        </div>
        <ul className="cl-list">
          {syncRuns.slice(0, 10).map((run) => (
            <li key={run.id} className="cl-list-item cl-row-between">
              <span>{run.source} ({run.dryRun ? 'dry' : 'live'}) — {run.status}</span>
              <span className="cl-muted">{new Date(run.startedAt).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
