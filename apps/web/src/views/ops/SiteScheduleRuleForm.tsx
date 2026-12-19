import { useState, type FormEvent } from 'react';
import {
  SCHEDULE_KINDS,
  WEEKDAYS,
  WEEK_OF_MONTH_VALUES,
  formatScheduleRule,
  type CustomerType,
  type EmployeeRecordDto,
  type JobTypeDto,
  type ScheduleKind,
  type SiteScheduleDto,
} from '@checklist/shared';
import { libraryApi } from '../../api/library-endpoints.js';
import { useLocale } from '../../context/LocaleContext.js';
import {
  KIND_KEYS,
  ONE_TIME_JOB_TYPE_CODES,
  ORD_KEYS,
  WEEKDAY_KEYS,
  pickDefaultJobTypeId,
} from './schedule-form-helpers.js';

export interface SiteScheduleRuleFormProps {
  siteId: string;
  rule: SiteScheduleDto | null;
  customerType?: CustomerType | null;
  employees: EmployeeRecordDto[];
  jobTypes?: JobTypeDto[];
  onSaved: () => Promise<void>;
  onCancel: () => void;
  onError: (msg: string) => void;
}

export function SiteScheduleRuleForm({
  siteId,
  rule,
  customerType,
  employees,
  jobTypes = [],
  onSaved,
  onCancel,
  onError,
}: SiteScheduleRuleFormProps) {
  const { locale, t } = useLocale();
  const [jobTypeId, setJobTypeId] = useState<string>(
    rule?.jobTypeId ?? pickDefaultJobTypeId(jobTypes, customerType),
  );
  const [kind, setKind] = useState<ScheduleKind>(rule?.scheduleKind ?? 'every_n_weeks');
  const [intervalValue, setIntervalValue] = useState(rule?.intervalValue ?? 2);
  const [visitsPerCycle, setVisitsPerCycle] = useState(rule?.visitsPerCycle ?? 3);
  const [weekdays, setWeekdays] = useState<number[]>(rule?.weekdays?.length ? rule.weekdays : [1]);
  const [weekOfMonth, setWeekOfMonth] = useState<number>(rule?.weekOfMonth ?? 1);
  const [dayOfMonth, setDayOfMonth] = useState<number>(rule?.dayOfMonth ?? 1);
  const [anchorDate, setAnchorDate] = useState(rule?.anchorDate ?? '');
  const [startTime, setStartTime] = useState(rule?.defaultStartTime ?? '');
  const [durationHours, setDurationHours] = useState(
    rule?.defaultDurationMinutes ? String(rule.defaultDurationMinutes / 60) : '',
  );
  const [employeeId, setEmployeeId] = useState(rule?.defaultEmployeeId ?? '');
  const [label, setLabel] = useState(rule?.label ?? '');
  const [saving, setSaving] = useState(false);

  const selectedJt = jobTypes.find((jt) => jt.id === jobTypeId);
  const isOneTimeJobType = Boolean(selectedJt && ONE_TIME_JOB_TYPE_CODES.has(selectedJt.code));
  const effectiveKind: ScheduleKind = isOneTimeJobType ? 'on_demand' : kind;

  const handleJobTypeChange = (nextId: string) => {
    setJobTypeId(nextId);
    const nextJt = jobTypes.find((jt) => jt.id === nextId);
    if (nextJt && ONE_TIME_JOB_TYPE_CODES.has(nextJt.code)) setKind('on_demand');
    else if (kind === 'on_demand') setKind('every_n_weeks');
  };

  const toggleWeekday = (day: number) => {
    if (effectiveKind === 'nth_weekday_of_month') {
      setWeekdays([day]);
      return;
    }
    setWeekdays((prev) =>
      prev.includes(day)
        ? prev.length > 1 ? prev.filter((d) => d !== day) : prev
        : [...prev, day].sort((a, b) => a - b),
    );
  };

  const durationMinutes = durationHours.trim()
    ? Math.max(0, Math.round(Number(durationHours) * 60))
    : null;

  const previewText = formatScheduleRule(
    {
      scheduleKind: effectiveKind,
      intervalValue: Math.max(1, intervalValue),
      visitsPerCycle: effectiveKind === 'x_of_y_weeks' ? visitsPerCycle : null,
      weekdays: effectiveKind === 'day_of_month' || effectiveKind === 'on_demand' ? [] : weekdays,
      weekOfMonth: effectiveKind === 'nth_weekday_of_month' ? weekOfMonth : null,
      dayOfMonth: effectiveKind === 'day_of_month' ? dayOfMonth : null,
      defaultDurationMinutes: durationMinutes,
    },
    locale,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        jobTypeId: jobTypeId || null,
        scheduleKind: effectiveKind,
        intervalValue: effectiveKind === 'on_demand' ? 1 : Math.max(1, intervalValue),
        visitsPerCycle: effectiveKind === 'x_of_y_weeks' ? visitsPerCycle : null,
        weekdays: effectiveKind === 'day_of_month' || effectiveKind === 'on_demand' ? [] : weekdays,
        weekOfMonth: effectiveKind === 'nth_weekday_of_month' ? (weekOfMonth as 1 | 2 | 3 | 4 | -1) : null,
        dayOfMonth: effectiveKind === 'day_of_month' ? dayOfMonth : null,
        anchorDate: anchorDate.trim() || null,
        defaultStartTime: startTime.trim() || null,
        defaultDurationMinutes: durationMinutes,
        defaultEmployeeId: employeeId || null,
        label: label.trim() || null,
        isActive: true,
      };
      if (rule) await libraryApi.updateSiteSchedule(rule.id, payload);
      else await libraryApi.createSiteSchedule(siteId, payload);
      await onSaved();
      onCancel();
    } catch (err) {
      onError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="cl-list-item cl-stack" style={{ gap: 10 }} onSubmit={(e) => void handleSubmit(e)}>
      <div className="cl-banner-info">
        <strong>{t('schedule.preview')}:</strong> {previewText}
      </div>

      <div className="cl-stack" style={{ gap: 4 }}>
        <div className="cl-grid-2">
          <span className="cl-label">{t('schedule.colJobType')}</span>
          <span className="cl-label">{t('schedule.colSchedule')}</span>
        </div>
        <div className="cl-grid-2">
          <select className="cl-select" aria-label={t('schedule.jobType')} value={jobTypeId} onChange={(e) => handleJobTypeChange(e.target.value)}>
            <option value="">—</option>
            {jobTypes.filter((jt) => jt.isActive).map((jt) => (
              <option key={jt.id} value={jt.id}>{jt.translatedName ?? jt.name}</option>
            ))}
          </select>
          <select className="cl-select" aria-label={t('schedule.kind')} value={effectiveKind} disabled={isOneTimeJobType} onChange={(e) => setKind(e.target.value as ScheduleKind)}>
            {SCHEDULE_KINDS.filter((k) => !isOneTimeJobType || k === 'on_demand').map((k) => (
              <option key={k} value={k}>{t(KIND_KEYS[k])}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="cl-grid-2">
        {effectiveKind === 'every_n_weeks' && (
          <label className="cl-stack" style={{ gap: 4 }}>
            <span className="cl-label">{t('schedule.everyNWeeks')}</span>
            <input type="number" min={1} max={12} className="cl-input" value={intervalValue} onChange={(e) => setIntervalValue(Number(e.target.value) || 1)} />
          </label>
        )}
        {effectiveKind === 'nth_weekday_of_month' && (
          <>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('schedule.weekOfMonth')}</span>
              <select className="cl-select" value={weekOfMonth} onChange={(e) => setWeekOfMonth(Number(e.target.value))}>
                {WEEK_OF_MONTH_VALUES.map((v) => <option key={v} value={v}>{t(ORD_KEYS[v])}</option>)}
              </select>
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('schedule.everyNMonths')}</span>
              <input type="number" min={1} max={12} className="cl-input" value={intervalValue} onChange={(e) => setIntervalValue(Number(e.target.value) || 1)} />
            </label>
          </>
        )}
        {effectiveKind === 'x_of_y_weeks' && (
          <>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('schedule.visitsPerCycle')}</span>
              <input type="number" min={1} max={7} className="cl-input" value={visitsPerCycle} onChange={(e) => setVisitsPerCycle(Number(e.target.value) || 1)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('schedule.cycleWeeks')}</span>
              <input type="number" min={2} max={12} className="cl-input" value={intervalValue} onChange={(e) => setIntervalValue(Number(e.target.value) || 4)} />
            </label>
          </>
        )}
        {effectiveKind === 'day_of_month' && (
          <>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('schedule.dayOfMonth')}</span>
              <input type="number" min={1} max={31} className="cl-input" value={dayOfMonth} onChange={(e) => setDayOfMonth(Number(e.target.value) || 1)} />
            </label>
            <label className="cl-stack" style={{ gap: 4 }}>
              <span className="cl-label">{t('schedule.everyNMonths')}</span>
              <input type="number" min={1} max={12} className="cl-input" value={intervalValue} onChange={(e) => setIntervalValue(Number(e.target.value) || 1)} />
            </label>
          </>
        )}
      </div>

      {(effectiveKind === 'every_n_weeks' || effectiveKind === 'nth_weekday_of_month' || effectiveKind === 'x_of_y_weeks') && (
        <div className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('schedule.weekdays')}</span>
          <div className="cl-row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {WEEKDAYS.map((d) => (
              <button key={d} type="button" className={`cl-btn cl-btn-sm ${weekdays.includes(d) ? 'cl-btn-primary' : ''}`} onClick={() => toggleWeekday(d)}>
                {t(WEEKDAY_KEYS[d])}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="cl-grid-2">
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('schedule.durationHours')}</span>
          <input type="number" min={0} max={24} step="0.25" className="cl-input" value={durationHours} onChange={(e) => setDurationHours(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('schedule.defaultEmployee')}</span>
          <select className="cl-select" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">—</option>
            {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.displayName}</option>)}
          </select>
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('schedule.anchorDate')}</span>
          <input type="date" className="cl-input" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} />
        </label>
        <label className="cl-stack" style={{ gap: 4 }}>
          <span className="cl-label">{t('schedule.startTime')}</span>
          <input type="time" className="cl-input" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
        </label>
      </div>

      <label className="cl-stack" style={{ gap: 4 }}>
        <span className="cl-label">{t('schedule.label')}</span>
        <input className="cl-input" value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>

      <div className="cl-row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="cl-btn" disabled={saving} onClick={onCancel}>{t('common.cancel')}</button>
        <button type="submit" className="cl-btn cl-btn-primary" disabled={saving}>{t('common.save')}</button>
      </div>
    </form>
  );
}
