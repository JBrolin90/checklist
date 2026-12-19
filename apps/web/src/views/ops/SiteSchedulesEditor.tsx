import { useCallback, useEffect, useState } from 'react';
import {
  formatScheduleRule,
  type EmployeeRecordDto,
  type SiteScheduleDto,
} from '@checklist/shared';
import { libraryApi } from '../../api/library-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SiteScheduleRuleForm } from './SiteScheduleRuleForm.js';

export interface SiteSchedulesEditorProps {
  siteId: string;
  onChanged?: () => Promise<void>;
  onError: (msg: string) => void;
}

export function SiteSchedulesEditor({
  siteId,
  onChanged,
  onError,
}: SiteSchedulesEditorProps) {
  const { locale, t } = useLocale();
  const [schedules, setSchedules] = useState<SiteScheduleDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecordDto[]>([]);
  const [editing, setEditing] = useState<SiteScheduleDto | 'new' | null>(null);

  const load = useCallback(async () => {
    try {
      const [sRes, eRes] = await Promise.all([
        libraryApi.listSiteSchedulesForSite(siteId),
        libraryApi.listEmployeeRecords(),
      ]);
      setSchedules(sRes.schedules);
      setEmployees(eRes.employees);
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [onError, siteId, t]);

  useEffect(() => {
    setEditing(null);
    void load();
  }, [load]);

  const handleDelete = async (scheduleId: string) => {
    try {
      await libraryApi.deleteSiteSchedule(scheduleId);
      await load();
      await onChanged?.();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  return (
    <div className="cl-list-item cl-stack" style={{ gap: 8 }}>
      <div className="cl-row-between">
        <strong>{t('schedule.title')} ({schedules.length})</strong>
        {editing === null && (
          <button
            type="button"
            className="cl-btn cl-btn-primary cl-btn-sm"
            onClick={() => setEditing('new')}
          >
            + {t('schedule.addRule')}
          </button>
        )}
      </div>

      {schedules.length === 0 && editing === null && (
        <div className="cl-muted">{t('schedule.noRules')}</div>
      )}

      {schedules.length > 0 && (
        <ul className="cl-list">
          {schedules.map((rule) => (
            <li key={rule.id} className="cl-list-item cl-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <div className="cl-stack" style={{ gap: 3 }}>
                <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <strong>{formatScheduleRule(rule, locale)}</strong>
                  <span className={`cl-badge ${rule.source === 'manual' ? 'cl-badge-accent' : ''}`}>
                    {rule.source === 'manual'
                      ? t('schedule.sourceManual')
                      : t('schedule.sourceInferred')}
                  </span>
                </div>
                <span className="cl-muted">
                  {[
                    rule.defaultEmployeeName,
                    rule.anchorDate ? `${t('schedule.anchorDate')}: ${rule.anchorDate}` : null,
                    rule.defaultStartTime,
                    rule.label,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </span>
              </div>
              <div className="cl-row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="cl-btn cl-btn-sm"
                  onClick={() => setEditing(rule)}
                >
                  {t('common.edit')}
                </button>
                <button
                  type="button"
                  className="cl-btn cl-btn-sm cl-btn-danger"
                  onClick={() => void handleDelete(rule.id)}
                >
                  {t('common.delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing !== null && (
        <SiteScheduleRuleForm
          siteId={siteId}
          rule={editing === 'new' ? null : editing}
          employees={employees}
          onSaved={async () => {
            await load();
            await onChanged?.();
          }}
          onCancel={() => setEditing(null)}
          onError={onError}
        />
      )}
    </div>
  );
}
