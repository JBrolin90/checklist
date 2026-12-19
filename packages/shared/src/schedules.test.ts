import { describe, expect, it } from 'vitest';
import { formatScheduleRule } from './schedules.js';

describe('@checklist/shared formatScheduleRule', () => {
  it('formats every_n_weeks in EN/SV/ES', () => {
    const rule = {
      scheduleKind: 'every_n_weeks' as const,
      intervalValue: 2,
      visitsPerCycle: null,
      weekdays: [4],
      weekOfMonth: null,
      dayOfMonth: null,
      defaultDurationMinutes: 180,
    };
    expect(formatScheduleRule(rule, 'en')).toBe('Every 2nd week · Thursday (3 h)');
    expect(formatScheduleRule(rule, 'sv')).toBe('Varannan vecka · torsdag (3 tim)');
    expect(formatScheduleRule(rule, 'es')).toBe('Cada 2 semanas · jueves (3 h)');
  });

  it('formats nth_weekday_of_month in EN/SV/ES', () => {
    const rule = {
      scheduleKind: 'nth_weekday_of_month' as const,
      intervalValue: 1,
      visitsPerCycle: null,
      weekdays: [2],
      weekOfMonth: 2,
      dayOfMonth: null,
      defaultDurationMinutes: 240,
    };
    expect(formatScheduleRule(rule, 'en')).toBe('Every 2nd Tuesday / month (4 h)');
    expect(formatScheduleRule(rule, 'sv')).toBe('Varje 2:a tisdag / månad (4 tim)');
    expect(formatScheduleRule(rule, 'es')).toBe('2.º martes de cada mes (4 h)');
  });

  it('formats x_of_y_weeks and on_demand', () => {
    expect(
      formatScheduleRule(
        {
          scheduleKind: 'x_of_y_weeks',
          intervalValue: 4,
          visitsPerCycle: 3,
          weekdays: [5],
          weekOfMonth: null,
          dayOfMonth: null,
          defaultDurationMinutes: null,
        },
        'sv',
      ),
    ).toBe('3 av 4 veckor · fredag');

    expect(
      formatScheduleRule(
        {
          scheduleKind: 'on_demand',
          intervalValue: 1,
          visitsPerCycle: null,
          weekdays: [],
          weekOfMonth: null,
          dayOfMonth: null,
          defaultDurationMinutes: 150,
        },
        'en',
      ),
    ).toBe('On demand / One-time (2.5 h)');
  });
});
