import type { SyncRunDto } from '../api/types.js';
import { useLocale } from '../context/LocaleContext.js';
import { SyncChangesList } from './SyncChangesList.js';

export interface SyncReportModalProps {
  run: SyncRunDto;
  onClose: () => void;
}

export function SyncReportModal({ run, onClose }: SyncReportModalProps) {
  const { t } = useLocale();
  const s = run.summary;

  return (
    <div className="cl-modal-backdrop" onClick={onClose}>
      <div
        className="cl-card cl-modal-card cl-stack"
        style={{ maxWidth: 760, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="cl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0 }}>{t('admin.syncReportTitle')}</h2>
            <span className={`cl-badge ${run.dryRun ? '' : 'cl-badge-accent'}`}>
              {t(run.dryRun ? 'admin.syncModeDry' : 'admin.syncModeLive')}
            </span>
            <span className="cl-badge">{run.status}</span>
          </div>
          <button type="button" className="cl-btn cl-btn-sm" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>

        <div className="cl-list-item cl-stack" style={{ gap: 4 }}>
          <div className="cl-muted">
            {new Date(run.startedAt).toLocaleString()}
            {run.finishedAt ? ` → ${new Date(run.finishedAt).toLocaleTimeString()}` : ''}
          </div>
          {s?.latestScheduleDate && (
            <div className="cl-muted">
              {t('admin.syncLatestDate')}: <strong className="cl-mono">{s.latestScheduleDate.slice(0, 10)}</strong>
              {s.activeWindowDays ? ` (${s.activeWindowDays}d)` : ''}
            </div>
          )}
        </div>

        {run.errorMessage && <div className="cl-error">{run.errorMessage}</div>}

        {!s ? (
          <div className="cl-muted">{t('admin.syncNoDetails')}</div>
        ) : (
          <div className="cl-grid-2">
            <div className="cl-list-item cl-stack" style={{ gap: 4 }}>
              <strong>{t('library.jobTypes')}</strong>
              <span>{t('admin.syncSummaryTotal')}: <strong>{s.jobTypes?.total ?? 0}</strong></span>
              <span className="cl-muted">{t('admin.syncSummaryUpserted')}: {s.jobTypes?.upserted ?? 0}</span>
            </div>

            <div className="cl-list-item cl-stack" style={{ gap: 4 }}>
              <strong>{t('nav.premises')}</strong>
              <span>{t('admin.syncSummaryTotal')}: <strong>{s.sites?.total ?? 0}</strong></span>
              <span className="cl-muted">{t('admin.syncSummaryUpserted')}: {s.sites?.upserted ?? 0}</span>
            </div>

            <div className="cl-list-item cl-stack" style={{ gap: 4 }}>
              <strong>{t('nav.customers')}</strong>
              <span>{t('admin.syncSummaryTotal')}: <strong>{s.customers?.total ?? 0}</strong></span>
              <span className="cl-muted">
                {t('status.active')}: {s.customers?.active ?? 0} · {t('status.inactive')}: {s.customers?.inactive ?? 0}
              </span>
              {(s.customers?.classifiedPrivate !== undefined || s.customers?.classifiedCompany !== undefined) && (
                <span className="cl-muted">
                  {t('opsLead.customerPrivate')}: {s.customers?.classifiedPrivate ?? 0} · {t('opsLead.customerCompany')}: {s.customers?.classifiedCompany ?? 0} · {t('opsLead.customerUnclassified')}: {s.customers?.unclassified ?? 0}
                </span>
              )}
              <span className="cl-muted">{t('admin.syncSummaryUpserted')}: {s.customers?.upserted ?? 0}</span>
            </div>

            <div className="cl-list-item cl-stack" style={{ gap: 4 }}>
              <strong>{t('nav.employees')}</strong>
              <span>{t('admin.syncSummaryTotal')}: <strong>{s.employees?.total ?? 0}</strong></span>
              <span className="cl-muted">
                {t('status.active')}: {s.employees?.active ?? 0} · {t('status.inactive')}: {s.employees?.inactive ?? 0}
              </span>
              <span className="cl-muted">{t('admin.syncSummaryUpserted')}: {s.employees?.upserted ?? 0}</span>
              {s.employees?.customerLinksUpserted !== undefined && (
                <span className="cl-muted">{t('admin.syncSummaryLinks')}: {s.employees.customerLinksUpserted}</span>
              )}
            </div>
          </div>
        )}

        {s?.changes && <SyncChangesList changes={s.changes} dryRun={run.dryRun} />}
      </div>
    </div>
  );
}
