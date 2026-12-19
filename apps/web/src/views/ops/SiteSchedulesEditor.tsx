import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  formatScheduleDuration,
  formatScheduleRule,
  type CustomerType,
  type EmployeeRecordDto,
  type JobTypeDto,
  type ScheduleKind,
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
  onChanged?: () => Promise<void>;
  onError: (msg: string) => void;
}

type QuickPattern = 'weekly' | 'biweekly' | 'every3w' | 'every4w' | 'monthly_nth' | '3_of_4' | 'on_demand';

const ONE_TIME_JOB_TYPE_CODES = new Set([
  'engangsstadning',
  'flyttstadning',
  'visningsstadning',
  'provstadning',
  'flytthjalp',
]);

const GRID_COLS = 'minmax(140px, 1fr) minmax(180px, 1.4fr) 76px minmax(120px, 0.9fr) 120px';

function quickPatternPayload(pattern: QuickPattern): {
  scheduleKind: ScheduleKind;
  intervalValue: number;
  visitsPerCycle: number | null;
  weekdays: number[];
  weekOfMonth: 1 | 2 | 3 | 4 | -1 | null;
} {
  switch (pattern) {
    case 'weekly':
      return { scheduleKind: 'every_n_weeks', intervalValue: 1, visitsPerCycle: null, weekdays: [1], weekOfMonth: null };
    case 'biweekly':
      return { scheduleKind: 'every_n_weeks', intervalValue: 2, visitsPerCycle: null, weekdays: [1], weekOfMonth: null };
    case 'every3w':
      return { scheduleKind: 'every_n_weeks', intervalValue: 3, visitsPerCycle: null, weekdays: [1], weekOfMonth: null };
    case 'every4w':
      return { scheduleKind: 'every_n_weeks', intervalValue: 4, visitsPerCycle: null, weekdays: [1], weekOfMonth: null };
    case 'monthly_nth':
      return { scheduleKind: 'nth_weekday_of_month', intervalValue: 1, visitsPerCycle: null, weekdays: [1], weekOfMonth: 1 };
    case '3_of_4':
      return { scheduleKind: 'x_of_y_weeks', intervalValue: 4, visitsPerCycle: 3, weekdays: [1], weekOfMonth: null };
    case 'on_demand':
      return { scheduleKind: 'on_demand', intervalValue: 1, visitsPerCycle: null, weekdays: [], weekOfMonth: null };
  }
}

export function SiteSchedulesEditor({
  siteId,
  customerType,
  jobTypes: propJobTypes,
  onChanged,
  onError,
}: SiteSchedulesEditorProps) {
  const { locale, t } = useLocale();
  const [schedules, setSchedules] = useState<SiteScheduleDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecordDto[]>([]);
  const [jobTypes, setJobTypes] = useState<JobTypeDto[]>(propJobTypes ?? []);
  const [quickJobTypeId, setQuickJobTypeId] = useState('');
  const [quickPattern, setQuickPattern] = useState<QuickPattern>('biweekly');
  const [editing, setEditing] = useState<SiteScheduleDto | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [sRes, eRes, jtRes] = await Promise.all([
        libraryApi.listSiteSchedulesForSite(siteId),
        libraryApi.listEmployeeRecords(),
        propJobTypes ? Promise.resolve({ jobTypes: propJobTypes }) : api.listJobTypes(locale),
      ]);
      setSchedules(sRes.schedules);
      setEmployees(eRes.employees);
      setJobTypes(jtRes.jobTypes);
      const activeJts = jtRes.jobTypes.filter((jt) => jt.isActive);
      const preferredCode = customerType === 'company' ? 'kontorsstadning' : 'hemstadning';
      const defaultJt =
        activeJts.find((jt) => jt.code === preferredCode) ??
        activeJts.find((jt) => !ONE_TIME_JOB_TYPE_CODES.has(jt.code)) ??
        activeJts[0];
      setQuickJobTypeId((prev) => prev || defaultJt?.id || '');
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    }
  }, [customerType, locale, onError, propJobTypes, siteId, t]);

  useEffect(() => {
    setEditing(null);
    void load();
  }, [load]);

  const jtById = useMemo(() => new Map(jobTypes.map((jt) => [jt.id, jt])), [jobTypes]);
  const selectedJt = quickJobTypeId ? jtById.get(quickJobTypeId) : undefined;
  const isOneTimeJobType = Boolean(selectedJt && ONE_TIME_JOB_TYPE_CODES.has(selectedJt.code));

  const handleJobTypeSelect = (nextId: string) => {
    setQuickJobTypeId(nextId);
    const nextJt = jtById.get(nextId);
    if (nextJt && ONE_TIME_JOB_TYPE_CODES.has(nextJt.code)) {
      setQuickPattern('on_demand');
    } else if (quickPattern === 'on_demand') {
      setQuickPattern('biweekly');
    }
  };

  const handleQuickAdd = async () => {
    setBusy(true);
    try {
      const effectivePattern: QuickPattern = isOneTimeJobType ? 'on_demand' : quickPattern;
      await libraryApi.createSiteSchedule(siteId, {
        jobTypeId: quickJobTypeId || null,
        ...quickPatternPayload(effectivePattern),
        isActive: true,
      });
      await load();
      await onChanged?.();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (scheduleId: string) => {
    try {
      await libraryApi.deleteSiteSchedule(scheduleId);
      await load();
      await onChanged?.();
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
    <div className="cl-list-item cl-stack" style={{ gap: 10 }}>
      <strong>
        {t('schedule.sectionTitle')}
        {schedules.length > 0 ? ` (${schedules.length})` : ''}
      </strong>

      <div className="cl-row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <select
          className="cl-select"
          style={{ flex: 1, minWidth: 180 }}
          aria-label={t('schedule.jobType')}
          value={quickJobTypeId}
          onChange={(e) => handleJobTypeSelect(e.target.value)}
        >
          <option value="">{t('schedule.jobType')}: —</option>
          {visibleJobTypes.map((jt) => (
            <option key={jt.id} value={jt.id}>{jt.translatedName ?? jt.name}</option>
          ))}
        </select>
        <select
          className="cl-select"
          style={{ flex: 1, minWidth: 180 }}
          aria-label={t('schedule.quickPattern')}
          value={isOneTimeJobType ? 'on_demand' : quickPattern}
          disabled={isOneTimeJobType}
          onChange={(e) => setQuickPattern(e.target.value as QuickPattern)}
        >
          {!isOneTimeJobType && (
            <>
              <option value="weekly">{t('schedule.patternWeekly')}</option>
              <option value="biweekly">{t('schedule.patternBiweekly')}</option>
              <option value="every3w">{t('schedule.patternEvery3w')}</option>
              <option value="every4w">{t('schedule.patternEvery4w')}</option>
              <option value="monthly_nth">{t('schedule.patternMonthlyNth')}</option>
              <option value="3_of_4">{t('schedule.pattern3of4')}</option>
            </>
          )}
          <option value="on_demand">{t('schedule.patternOnDemand')}</option>
        </select>
        <button
          type="button"
          className="cl-btn cl-btn-primary cl-btn-sm"
          disabled={busy}
          onClick={() => void handleQuickAdd()}
        >
          + {t('schedule.addQuick')}
        </button>
      </div>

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
                    <button type="button" className="cl-btn cl-btn-sm" onClick={() => setEditing(rule)}>
                      {t('common.edit')}
                    </button>
                    <button type="button" className="cl-btn cl-btn-sm cl-btn-danger" onClick={() => void handleDelete(rule.id)}>
                      {t('common.delete')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {editing && (
        <SiteScheduleRuleForm
          siteId={siteId}
          rule={editing}
          employees={employees}
          jobTypes={visibleJobTypes}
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
