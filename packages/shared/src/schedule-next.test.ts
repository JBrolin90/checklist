import { describe, expect, it } from 'vitest';
import type { SiteScheduleDto } from './schedules.js';
import { computeNextScheduledDate, pickClosestScheduleForSite } from './schedule-next.js';

function makeRule(overrides: Partial<SiteScheduleDto>): SiteScheduleDto {
  return {
    id: 'r1',
    tenantId: 't1',
    siteId: 's1',
    jobTypeId: null,
    scheduleKind: 'every_n_weeks',
    intervalValue: 2,
    visitsPerCycle: null,
    weekdays: [1],
    weekOfMonth: null,
    dayOfMonth: null,
    anchorDate: null,
    defaultStartTime: null,
    defaultDurationMinutes: 180,
    defaultEmployeeId: null,
    label: null,
    source: 'manual',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('computeNextScheduledDate', () => {
  it('computes biweekly parity from anchorDate', () => {
    // 2026-12-07 is Monday (ISO week start). Next biweekly Mondays: 2026-12-21, 2027-01-04.
    const rule = makeRule({
      scheduleKind: 'every_n_weeks',
      intervalValue: 2,
      weekdays: [1],
      anchorDate: '2026-12-07',
    });
    expect(computeNextScheduledDate(rule, '2026-12-14')).toBe('2026-12-21');
    expect(computeNextScheduledDate(rule, '2026-12-21')).toBe('2026-12-21');
    expect(computeNextScheduledDate(rule, '2026-12-22')).toBe('2027-01-04');
  });

  it('computes nth_weekday_of_month including last weekday (-1)', () => {
    // Last Friday of December 2026 is 2026-12-25.
    const lastFri = makeRule({
      scheduleKind: 'nth_weekday_of_month',
      intervalValue: 1,
      weekdays: [5],
      weekOfMonth: -1,
    });
    expect(computeNextScheduledDate(lastFri, '2026-12-19')).toBe('2026-12-25');
    // 2nd Tuesday of January 2027 is 2027-01-12.
    const secondTue = makeRule({
      scheduleKind: 'nth_weekday_of_month',
      intervalValue: 1,
      weekdays: [2],
      weekOfMonth: 2,
    });
    expect(computeNextScheduledDate(secondTue, '2026-12-19')).toBe('2027-01-12');
  });

  it('clamps day_of_month in shorter months like February', () => {
    const dom31 = makeRule({
      scheduleKind: 'day_of_month',
      intervalValue: 1,
      dayOfMonth: 31,
      weekdays: [],
    });
    expect(computeNextScheduledDate(dom31, '2027-02-01')).toBe('2027-02-28');
  });

  it('skips rest week in x_of_y_weeks', () => {
    // Anchor Monday 2026-12-07 (week 0). 2 of 4 weeks -> active in weeks 0,1, rests 2,3.
    const rule = makeRule({
      scheduleKind: 'x_of_y_weeks',
      visitsPerCycle: 2,
      intervalValue: 4,
      weekdays: [1],
      anchorDate: '2026-12-07',
    });
    expect(computeNextScheduledDate(rule, '2026-12-14')).toBe('2026-12-14');
    expect(computeNextScheduledDate(rule, '2026-12-21')).toBe('2027-01-04');
  });

  it('returns null for on_demand or inactive rules and picks closest recurring rule', () => {
    const onDemand = makeRule({ id: 'od', scheduleKind: 'on_demand' });
    const inactive = makeRule({ id: 'off', isActive: false });
    const soon = makeRule({ id: 'soon', intervalValue: 1, weekdays: [7], defaultStartTime: '10:00' });
    const sooner = makeRule({ id: 'sooner', intervalValue: 1, weekdays: [7], defaultStartTime: '08:30' });

    expect(computeNextScheduledDate(onDemand, '2026-12-19')).toBeNull();
    expect(computeNextScheduledDate(inactive, '2026-12-19')).toBeNull();

    // 2026-12-19 is Saturday -> next Sunday is 2026-12-20; tie-break picks 08:30.
    const picked = pickClosestScheduleForSite([onDemand, inactive, soon, sooner], '2026-12-19');
    expect(picked?.rule.id).toBe('sooner');
    expect(picked?.nextDate).toBe('2026-12-20');
  });

  it('skips an already-elapsed start time today when fromTimeHm is provided', () => {
    // 2026-12-19 is Saturday (weekday 6)
    const morning = makeRule({ id: 'am', intervalValue: 1, weekdays: [6], defaultStartTime: '09:00' });
    const afternoon = makeRule({ id: 'pm', intervalValue: 1, weekdays: [6], defaultStartTime: '14:00' });

    const skipAmOnly = pickClosestScheduleForSite([morning], '2026-12-19', '10:00');
    expect(skipAmOnly?.nextDate).toBe('2026-12-26');

    const keepPm = pickClosestScheduleForSite([morning, afternoon], '2026-12-19', '10:00');
    expect(keepPm?.rule.id).toBe('pm');
    expect(keepPm?.nextDate).toBe('2026-12-19');
  });
});
