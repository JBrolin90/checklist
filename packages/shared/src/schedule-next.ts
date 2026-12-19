import type { SiteScheduleDto } from './schedules.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function parseIsoUtc(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

function formatIsoUtc(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addOneDayIso(iso: string): string | null {
  const parsed = parseIsoUtc(iso);
  if (!parsed) return null;
  return formatIsoUtc(new Date(parsed.getTime() + DAY_MS));
}

function isoWeekday(d: Date): number {
  return ((d.getUTCDay() + 6) % 7) + 1;
}

function mondayMs(d: Date): number {
  return d.getTime() - (isoWeekday(d) - 1) * DAY_MS;
}

function daysInMonthUtc(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function nthWeekdayInMonth(
  year: number,
  monthIndex: number,
  weekday: number,
  weekOfMonth: number,
): Date | null {
  const dim = daysInMonthUtc(year, monthIndex);
  const matches: number[] = [];
  for (let day = 1; day <= dim; day += 1) {
    const dt = new Date(Date.UTC(year, monthIndex, day));
    if (isoWeekday(dt) === weekday) matches.push(day);
  }
  const pickedDay =
    weekOfMonth === -1 ? matches[matches.length - 1] : matches[weekOfMonth - 1];
  if (!pickedDay) return null;
  return new Date(Date.UTC(year, monthIndex, pickedDay));
}

export type ScheduleRecurrenceInput = Pick<
  SiteScheduleDto,
  | 'scheduleKind'
  | 'intervalValue'
  | 'visitsPerCycle'
  | 'weekdays'
  | 'weekOfMonth'
  | 'dayOfMonth'
  | 'anchorDate'
  | 'isActive'
>;

export function computeNextScheduledDate(
  rule: ScheduleRecurrenceInput,
  fromDateIso: string,
): string | null {
  if (!rule.isActive || rule.scheduleKind === 'on_demand') return null;
  const fromDate = parseIsoUtc(fromDateIso);
  if (!fromDate) return null;

  const anchor = rule.anchorDate ? parseIsoUtc(rule.anchorDate) : null;
  const interval = Math.max(1, rule.intervalValue || 1);
  const targetWeekdays =
    rule.weekdays.length > 0
      ? new Set(rule.weekdays)
      : new Set([anchor ? isoWeekday(anchor) : 1]);

  if (rule.scheduleKind === 'every_n_weeks') {
    const anchorMonday = anchor ? mondayMs(anchor) : mondayMs(fromDate);
    for (let i = 0; i < 370; i += 1) {
      const candidate = new Date(fromDate.getTime() + i * DAY_MS);
      if (anchor && candidate.getTime() < anchor.getTime()) continue;
      if (!targetWeekdays.has(isoWeekday(candidate))) continue;
      const weekDiff = Math.round((mondayMs(candidate) - anchorMonday) / (7 * DAY_MS));
      if (weekDiff >= 0 && weekDiff % interval === 0) {
        return formatIsoUtc(candidate);
      }
    }
    return null;
  }

  if (rule.scheduleKind === 'x_of_y_weeks') {
    const x = Math.max(1, rule.visitsPerCycle ?? 3);
    const y = Math.max(1, rule.intervalValue || 4);
    const anchorMonday = anchor ? mondayMs(anchor) : mondayMs(fromDate);
    for (let i = 0; i < 370; i += 1) {
      const candidate = new Date(fromDate.getTime() + i * DAY_MS);
      if (anchor && candidate.getTime() < anchor.getTime()) continue;
      if (!targetWeekdays.has(isoWeekday(candidate))) continue;
      const weekDiff = Math.round((mondayMs(candidate) - anchorMonday) / (7 * DAY_MS));
      const slot = ((weekDiff % y) + y) % y;
      if (slot < x) return formatIsoUtc(candidate);
    }
    return null;
  }

  const baseYear = anchor ? anchor.getUTCFullYear() : fromDate.getUTCFullYear();
  const baseMonth = anchor ? anchor.getUTCMonth() : fromDate.getUTCMonth();

  for (let offset = 0; offset < 25; offset += 1) {
    const monthAbs = fromDate.getUTCFullYear() * 12 + fromDate.getUTCMonth() + offset;
    const year = Math.floor(monthAbs / 12);
    const monthIndex = monthAbs % 12;
    const monthDiff = (year - baseYear) * 12 + (monthIndex - baseMonth);
    if (monthDiff < 0 || monthDiff % interval !== 0) continue;

    let candidate: Date | null = null;
    if (rule.scheduleKind === 'nth_weekday_of_month') {
      const wd = [...targetWeekdays][0] ?? 1;
      candidate = nthWeekdayInMonth(year, monthIndex, wd, rule.weekOfMonth ?? 1);
    } else {
      const dim = daysInMonthUtc(year, monthIndex);
      const clampedDay = Math.min(Math.max(1, rule.dayOfMonth ?? 1), dim);
      candidate = new Date(Date.UTC(year, monthIndex, clampedDay));
    }

    if (
      candidate &&
      candidate.getTime() >= fromDate.getTime() &&
      (!anchor || candidate.getTime() >= anchor.getTime())
    ) {
      return formatIsoUtc(candidate);
    }
  }

  return null;
}

export function pickClosestScheduleForSite(
  rules: SiteScheduleDto[],
  fromDateIso: string,
  fromTimeHm?: string,
): { rule: SiteScheduleDto; nextDate: string | null } | null {
  const active = rules.filter((r) => r.isActive);
  if (active.length === 0) return null;

  const evaluated = active.map((rule) => {
    let nextDate = computeNextScheduledDate(rule, fromDateIso);
    if (
      nextDate === fromDateIso &&
      fromTimeHm &&
      (rule.defaultStartTime ?? '23:59') < fromTimeHm
    ) {
      const nextDay = addOneDayIso(fromDateIso);
      if (nextDay) nextDate = computeNextScheduledDate(rule, nextDay);
    }
    return { rule, nextDate };
  });

  const recurring = evaluated.filter((e) => e.nextDate !== null);
  if (recurring.length === 0) {
    return evaluated[0] ?? null;
  }

  recurring.sort((a, b) => {
    const dateCmp = a.nextDate!.localeCompare(b.nextDate!);
    if (dateCmp !== 0) return dateCmp;
    return (a.rule.defaultStartTime ?? '99:99').localeCompare(b.rule.defaultStartTime ?? '99:99');
  });

  return recurring[0] ?? null;
}
