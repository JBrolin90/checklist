import { z } from 'zod';
import type { SupportedLocale } from './types.js';

export const SCHEDULE_KINDS = [
  'every_n_weeks',
  'nth_weekday_of_month',
  'x_of_y_weeks',
  'day_of_month',
  'on_demand',
] as const;

export type ScheduleKind = (typeof SCHEDULE_KINDS)[number];

export const SCHEDULE_SOURCES = ['hems_inferred', 'manual'] as const;
export type ScheduleSource = (typeof SCHEDULE_SOURCES)[number];

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const; // ISO: 1=Mon .. 7=Sun
export const WEEK_OF_MONTH_VALUES = [1, 2, 3, 4, -1] as const; // -1 = last

export interface SiteScheduleDto {
  id: string;
  tenantId: string;
  siteId: string;
  jobTypeId?: string | null;
  jobTypeName?: string | null;
  scheduleKind: ScheduleKind;
  intervalValue: number;
  visitsPerCycle: number | null;
  weekdays: number[];
  weekOfMonth: number | null;
  dayOfMonth: number | null;
  anchorDate: string | null;
  defaultStartTime: string | null;
  defaultDurationMinutes: number | null;
  defaultEmployeeId: string | null;
  defaultEmployeeName?: string | null;
  label: string | null;
  source: ScheduleSource;
  isActive: boolean;
  createdAt: string;
}

export const createSiteScheduleSchema = z.object({
  jobTypeId: z.string().uuid().nullable().optional(),
  scheduleKind: z.enum(SCHEDULE_KINDS),
  intervalValue: z.number().int().min(1).max(52).default(1),
  visitsPerCycle: z.number().int().min(1).max(7).nullable().optional(),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).default([]),
  weekOfMonth: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(-1)]).nullable().optional(),
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  anchorDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  defaultStartTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  defaultDurationMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  defaultEmployeeId: z.string().uuid().nullable().optional(),
  label: z.string().trim().max(200).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const updateSiteScheduleSchema = createSiteScheduleSchema.partial();

export type CreateSiteScheduleRequest = z.infer<typeof createSiteScheduleSchema>;
export type UpdateSiteScheduleRequest = z.infer<typeof updateSiteScheduleSchema>;

const WEEKDAY_NAMES: Record<SupportedLocale, Record<number, string>> = {
  en: { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday', 7: 'Sunday' },
  sv: { 1: 'måndag', 2: 'tisdag', 3: 'onsdag', 4: 'torsdag', 5: 'fredag', 6: 'lördag', 7: 'söndag' },
  es: { 1: 'lunes', 2: 'martes', 3: 'miércoles', 4: 'jueves', 5: 'viernes', 6: 'sábado', 7: 'domingo' },
};

const WEEK_ORDINAL: Record<SupportedLocale, Record<number, string>> = {
  en: { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', [-1]: 'last' },
  sv: { 1: '1:a', 2: '2:a', 3: '3:e', 4: '4:e', [-1]: 'sista' },
  es: { 1: '1.º', 2: '2.º', 3: '3.º', 4: '4.º', [-1]: 'último' },
};

export function getWeekdayName(day: number, locale: SupportedLocale): string {
  return WEEKDAY_NAMES[locale]?.[day] ?? WEEKDAY_NAMES.en[day] ?? String(day);
}

export function getWeekOrdinalLabel(weekOfMonth: number, locale: SupportedLocale): string {
  return WEEK_ORDINAL[locale]?.[weekOfMonth] ?? WEEK_ORDINAL.en[weekOfMonth] ?? String(weekOfMonth);
}

export function formatScheduleDuration(minutes: number | null | undefined, locale: SupportedLocale): string {
  if (!minutes || minutes <= 0) return '';
  const hours = minutes / 60;
  const formatted = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
  if (locale === 'sv') return `${formatted.replace('.', ',')} tim`;
  return `${formatted} h`;
}

export function formatScheduleRule(
  rule: Pick<
    SiteScheduleDto,
    'scheduleKind' | 'intervalValue' | 'visitsPerCycle' | 'weekdays' | 'weekOfMonth' | 'dayOfMonth' | 'defaultDurationMinutes'
  >,
  locale: SupportedLocale,
): string {
  const days = [...new Set(rule.weekdays)]
    .sort((a, b) => a - b)
    .map((d) => getWeekdayName(d, locale))
    .join(', ');
  const dur = formatScheduleDuration(rule.defaultDurationMinutes, locale);
  const durSuffix = dur ? ` (${dur})` : '';

  if (rule.scheduleKind === 'on_demand') {
    const base = locale === 'sv' ? 'Vid behov / Engångs' : locale === 'es' ? 'Bajo demanda / Única' : 'On demand / One-time';
    return `${base}${durSuffix}`;
  }

  if (rule.scheduleKind === 'every_n_weeks') {
    const n = rule.intervalValue || 1;
    let base: string;
    if (locale === 'sv') {
      base = n === 1 ? 'Varje vecka' : n === 2 ? 'Varannan vecka' : `Var ${n}:e vecka`;
    } else if (locale === 'es') {
      base = n === 1 ? 'Cada semana' : n === 2 ? 'Cada 2 semanas' : `Cada ${n} semanas`;
    } else {
      base = n === 1 ? 'Every week' : n === 2 ? 'Every 2nd week' : `Every ${n} weeks`;
    }
    return `${base}${days ? ` · ${days}` : ''}${durSuffix}`;
  }

  if (rule.scheduleKind === 'nth_weekday_of_month') {
    const ord = getWeekOrdinalLabel(rule.weekOfMonth ?? 1, locale);
    const day = days || getWeekdayName(1, locale);
    const n = rule.intervalValue || 1;
    let base: string;
    if (locale === 'sv') {
      base = n === 1 ? `Varje ${ord} ${day} / månad` : `${ord} ${day} var ${n}:e månad`;
    } else if (locale === 'es') {
      base = n === 1 ? `${ord} ${day} de cada mes` : `${ord} ${day} cada ${n} meses`;
    } else {
      base = n === 1 ? `Every ${ord} ${day} / month` : `${ord} ${day} every ${n} months`;
    }
    return `${base}${durSuffix}`;
  }

  if (rule.scheduleKind === 'x_of_y_weeks') {
    const x = rule.visitsPerCycle ?? 3;
    const y = rule.intervalValue || 4;
    const base =
      locale === 'sv' ? `${x} av ${y} veckor` : locale === 'es' ? `${x} de ${y} semanas` : `${x} of ${y} weeks`;
    return `${base}${days ? ` · ${days}` : ''}${durSuffix}`;
  }

  const dom = rule.dayOfMonth ?? 1;
  const n = rule.intervalValue || 1;
  const base =
    locale === 'sv'
      ? n === 1
        ? `Den ${dom}:e varje månad`
        : `Den ${dom}:e var ${n}:e månad`
      : locale === 'es'
        ? n === 1
          ? `Día ${dom} de cada mes`
          : `Día ${dom} cada ${n} meses`
        : n === 1
          ? `Day ${dom} every month`
          : `Day ${dom} every ${n} months`;
  return `${base}${durSuffix}`;
}
