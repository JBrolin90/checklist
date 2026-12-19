import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  formatScheduleDuration,
  formatScheduleRule,
  type CustomerType,
  type EmployeeRecordDto,
  type JobTypeDto,
  type SiteScheduleDto,
} from '@checklist/shared';
import { api } from '../../api/endpoints.js';
import { libraryApi } from '../../api/library-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';
import { SiteScheduleRuleForm } from './SiteScheduleRuleForm.js';

export interface SiteSchedulesEditorProps {
  siteId: string;
  customerType?: CustomerType | null;
  jobTypes?: JobTypeDto[];
  hideHeader?: boolean;
  onCountChange?: (count: number) => void;
  onChanged?: () => Promise<void>;
  onError: (msg: string) => void;
}

const GRID_COLS = 'minmax(140px, 1fr) minmax(180px, 1.4fr) 76px minmax(120px, 0.9fr) 128px';

export function SiteSchedulesEditor({
  siteId,
  customerType,
  jobTypes: propJobTypes,
  hideHeader = false,
  onCountChange,
  onChanged,
  onError,
}: SiteSchedulesEditorProps) {
  const { locale, t } = useLocale();
  const [schedules, setSchedules] = useState<SiteScheduleDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecordDto[]>([]);
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>(propJobTypes ?? []);
  const [editing, setEditing] = useState<SiteScheduleDto | 'new' | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const load = useCallback(async () => {
    try {
      const [sRes, eRes, jtRes] = await Promise.all([
        libraryApi.listSiteSchedulesForSite(siteId),
        libraryApi.listEmployeeRecords(),
        propJobTypes ? Promise.resolve({ jobTypes: propJobTypes }) : api.listJobTypes(locale),
      ]);
      setSchedules(sRes.schedules);
      onCountChange?.(sRes.schedules.length);
      setEmployees(eRes.employees);
      setJobTypes(jtRes.jobTypes);
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [locale, onCountChange, onError, propJobTypes, siteId, t]);

  useEffect(() => {
    setEditing(null);
    void load();
  }, [load]);

  const jtById = useMemo(() => new Map(jobTypes.map((jt) => [jt.id, jt])), [jobTypes]);

  const handleDelete = async (scheduleId: string) => {
    try {
      await libraryApi.deleteSiteSchedule(scheduleId);
      if (editing && editing !== 'new' && editing.id === scheduleId) {
        setEditing(null);
      }
      await load();
      await onChanged?.();
      flashSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  };

  const visibleJobTypes = useMemo(() => {
    const active = jobTypes.filter((jt) => jt.isActive);
    if (customerType === 'private') {
      return active.filter((jt) => (jt.category ?? 'residential') === 'residential');
    }
    if (customerType === 'company') {
      return active.filter((jt) => jt.category === 'commercial' || jt.category === 'property');
    }
    return active;
  }, [customerType, jobTypes]);

  return (
    <div className={hideHeader ? 'cl-stack' : 'cl-list-item cl-stack'} style={{ gap: 10 }}>
      {!hideHeader ? (
        <div className="cl-row" style={{ gap: 8 }}>
          <strong>
            {t('schedule.sectionTitle')}
            {schedules.length > 0 ? ` (${schedules.length})` : ''}
          </strong>
          {savedNotice && <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>}
        </div>
      ) : savedNotice ? (
        <div className="cl-row" style={{ gap: 8 }}>
          <span className="cl-badge cl-badge-accent">{t('site.savedBadge')}</span>
        </div>
      ) : null}

      {schedules.length === 0 ? (
        <div className="cl-muted">{t('schedule.emptySingle')}</div>
      ) : (
        <div className="cl-stack" style={{ gap: 6, overflowX: 'auto' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: GRID_COLS,
              gap: 'var(--cl-space-2)',
              padding: '0 var(--cl-space-3)',
              alignItems: 'center',
            }}
          >
            <span className="cl-label">{t('schedule.colJobType')}</span>
            <span className="cl-label">{t('schedule.colSchedule')}</span>
            <span className="cl-label">{t('schedule.colDuration')}</span>
            <span className="cl-label">{t('schedule.colEmployee')}</span>
            <span className="cl-label" style={{ textAlign: 'right' }}>{t('schedule.colActions')}</span>
          </div>
          <ul className="cl-list">
            {schedules.map((rule) => {
              const jt = rule.jobTypeId ? jtById.get(rule.jobTypeId) : undefined;
              const jtLabel = jt ? (jt.translatedName ?? jt.name) : (rule.jobTypeName ?? '—');
              const scheduleOnly = formatScheduleRule(
                { ...rule, defaultDurationMinutes: null },
                locale,
              );
              const dur = formatScheduleDuration(rule.defaultDurationMinutes, locale) || '—';
              return (
                <li
                  key={rule.id}
                  className="cl-list-item"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: GRID_COLS,
                    gap: 'var(--cl-space-2)',
                    alignItems: 'center',
                  }}
                >
                  <span>{jtLabel}</span>
                  <strong>{scheduleOnly}</strong>
                  <span className="cl-mono cl-muted">{dur}</span>
                  <span className="cl-muted">{rule.defaultEmployeeName ?? '—'}</span>
                  <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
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
              );
            })}
          </ul>
        </div>
      )}

      {editing !== null ? (
        <SiteScheduleRuleForm
          key={editing === 'new' ? 'new' : editing.id}
          siteId={siteId}
          rule={editing === 'new' ? null : editing}
          customerType={customerType}
          employees={employees}
          jobTypes={visibleJobTypes}
          onSaved={async () => {
            await load();
            await onChanged?.();
            flashSaved();
          }}
          onCancel={() => setEditing(null)}
          onError={onError}
        />
      ) : (
        <div className="cl-row">
          <button
            type="button"
            className="cl-btn cl-btn-sm cl-btn-primary"
            onClick={() => setEditing('new')}
          >
            {t('schedule.addNewBtn')}
          </button>
        </div>
      )}
    </div>
  );
}
