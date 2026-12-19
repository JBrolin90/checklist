import type { CustomerType, JobTypeDto, ScheduleKind } from '@checklist/shared';
import type { useLocale } from '../../context/LocaleContext.js';

export const ONE_TIME_JOB_TYPE_CODES = new Set([
  'engangsstadning',
  'flyttstadning',
  'visningsstadning',
  'provstadning',
  'flytthjalp',
]);

export const WEEKDAY_KEYS = {
  1: 'schedule.weekday1',
  2: 'schedule.weekday2',
  3: 'schedule.weekday3',
  4: 'schedule.weekday4',
  5: 'schedule.weekday5',
  6: 'schedule.weekday6',
  7: 'schedule.weekday7',
} as const;

export const KIND_KEYS: Record<ScheduleKind, Parameters<ReturnType<typeof useLocale>['t']>[0]> = {
  every_n_weeks: 'schedule.kindEveryNWeeks',
  nth_weekday_of_month: 'schedule.kindNthWeekday',
  x_of_y_weeks: 'schedule.kindXOfYWeeks',
  day_of_month: 'schedule.kindDayOfMonth',
  on_demand: 'schedule.kindOnDemand',
};

export const ORD_KEYS = {
  1: 'schedule.ord1',
  2: 'schedule.ord2',
  3: 'schedule.ord3',
  4: 'schedule.ord4',
  [-1]: 'schedule.ordLast',
} as const;

export function pickDefaultJobTypeId(
  jobTypes: JobTypeDto[],
  customerType?: CustomerType | null,
): string {
  const active = jobTypes.filter((jt) => jt.isActive);
  const preferred = customerType === 'company' ? 'kontorsstadning' : 'hemstadning';
  return (
    active.find((jt) => jt.code === preferred)?.id ??
    active.find((jt) => !ONE_TIME_JOB_TYPE_CODES.has(jt.code))?.id ??
    active[0]?.id ??
    ''
  );
}
