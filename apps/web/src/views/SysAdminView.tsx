import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/endpoints.js';
import type {
  AdminOverviewResponse,
  HealthResponse,
  RetentionRunSummary,
  SyncRunDto,
  UserDto,
} from '../api/types.js';
import { RoleBadge } from '../components/StatusBadge.js';
import { useLocale } from '../context/LocaleContext.js';

export function SysAdminView() {
  const { t } = useLocale();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [ready, setReady] = useState<HealthResponse | null>(null);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [syncRuns, setSyncRuns] = useState<SyncRunDto[]>([]);
  const [retentionResult, setRetentionResult] = useState<RetentionRunSummary | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [h, r, ov, u, sr] = await Promise.all([
        api.health().catch(() => ({ status: 'not_ready' as const })),
        api.ready().catch(() => ({ status: 'not_ready' as const })),
        api.adminOverview(),
        api.listUsers(),
        api.listSyncRuns(),
      ]);
      setHealth(h);
      setReady(r);
      setOverview(ov);
      setUsers(u.users);
      setSyncRuns(sr.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [t]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleDeactivate = async (userId: string) => {
    setBusyAction(`deactivate-${userId}`);
    setError(null);
    try {
      await api.deactivateUser(userId);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetention = async (dryRun: boolean) => {
    setBusyAction(dryRun ? 'retention-dry' : 'retention-live');
    setError(null);
    try {
      const res = await api.runRetention(dryRun);
      setRetentionResult(res.summary);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleHemsSync = async (dryRun: boolean) => {
    setBusyAction(dryRun ? 'sync-dry' : 'sync-live');
    setError(null);
    try {
      await api.triggerHemsSync(dryRun);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="cl-stack">
      <div className="cl-row-between">
        <h2 style={{ margin: 0 }}>{t('nav.admin')}</h2>
        <button type="button" className="cl-btn cl-btn-sm" onClick={() => void loadAll()}>
          {t('customer.refreshNow')}
        </button>
      </div>

      {error && <div className="cl-error">{error}</div>}

      <div className="cl-card cl-stack">
        <h3 style={{ margin: 0 }}>{t('admin.systemHealth')}</h3>
        <div className="cl-grid-stats">
          <div className="cl-list-item">
            <div className="cl-muted">Health</div>
            <strong>{health?.status ?? '...'}</strong>
          </div>
          <div className="cl-list-item">
            <div className="cl-muted">{t('admin.readyStatus')}</div>
            <strong>{ready?.status ?? '...'}</strong>
          </div>
          <div className="cl-list-item">
            <div className="cl-muted">{t('nav.users')}</div>
            <strong>
              {overview ? `${overview.counts.activeUsers}/${overview.counts.users}` : '...'}
            </strong>
          </div>
          <div className="cl-list-item">
            <div className="cl-muted">{t('nav.customers')}</div>
            <strong>{overview?.counts.customers ?? '...'}</strong>
          </div>
          <div className="cl-list-item">
            <div className="cl-muted">{t('nav.templates')}</div>
            <strong>{overview?.counts.templates ?? '...'}</strong>
          </div>
        </div>
      </div>

      <div className="cl-grid-2">
        <div className="cl-card cl-stack">
          <h3 style={{ margin: 0 }}>{t('admin.runRetention')}</h3>
          <div className="cl-row">
            <button
              type="button"
              className="cl-btn"
              disabled={busyAction !== null}
              onClick={() => void handleRetention(true)}
            >
              {t('admin.retentionDryRun')}
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-danger"
              disabled={busyAction !== null}
              onClick={() => void handleRetention(false)}
            >
              {t('admin.runRetention')}
            </button>
          </div>
          {retentionResult && (
            <div className="cl-list-item cl-mono" style={{ fontSize: 'var(--cl-font-size-xs)' }}>
              dryRun={String(retentionResult.dryRun)} · warned={retentionResult.warnedCustomerIds.length}{' '}
              · inactivated={retentionResult.inactivatedCustomerIds.length} · purged=
              {retentionResult.purgedCustomerIds.length} · deletedPhotos=
              {retentionResult.deletedPhotoCount}
            </div>
          )}
        </div>

        <div className="cl-card cl-stack">
          <h3 style={{ margin: 0 }}>{t('opsLead.triggerHemsSync')}</h3>
          <div className="cl-row">
            <button
              type="button"
              className="cl-btn"
              disabled={busyAction !== null}
              onClick={() => void handleHemsSync(true)}
            >
              {t('opsLead.dryRun')}
            </button>
            <button
              type="button"
              className="cl-btn cl-btn-primary"
              disabled={busyAction !== null}
              onClick={() => void handleHemsSync(false)}
            >
              {t('opsLead.triggerHemsSync')}
            </button>
          </div>
          <ul className="cl-list">
            {syncRuns.slice(0, 5).map((run) => (
              <li key={run.id} className="cl-list-item cl-row-between">
                <span>
                  {run.source} ({run.dryRun ? 'dry' : 'live'}) — {run.status}
                </span>
                <span className="cl-muted">{new Date(run.startedAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="cl-card cl-stack">
        <h3 style={{ margin: 0 }}>{t('admin.usersManagement')}</h3>
        <ul className="cl-list">
          {users.map((u) => (
            <li key={u.id} className="cl-list-item cl-row-between">
              <div className="cl-row">
                <strong>{u.displayName}</strong>
                <span className="cl-mono cl-muted">@{u.username}</span>
                <RoleBadge role={u.role} />
                {!u.isActive && <span className="cl-muted">({t('status.inactive')})</span>}
              </div>
              {u.isActive && (
                <button
                  type="button"
                  className="cl-btn cl-btn-sm cl-btn-danger"
                  disabled={busyAction !== null}
                  onClick={() => void handleDeactivate(u.id)}
                >
                  {t('opsLead.deactivateCustomer').split(' ')[0]}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
