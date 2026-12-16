import { isCadenceRuleDue } from './jit-resolver.js';
import type { CalendarUnit, FrequencyType, TemplateBlockDto } from './types-structured.js';
import type { TemplateItemDto } from './types-templates.js';

export interface HybridFrequencyCheckInput {
  frequencyType: FrequencyType;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  calendarUnit?: CalendarUnit | null;
  visitNumber: number;
  scheduledDate: string; // YYYY-MM-DD
  lastCompletedAt?: string | null; // ISO timestamp
}

const CALENDAR_MONTHS: Record<CalendarUnit, number> = {
  monthly: 1,
  quarterly: 3,
  biannual: 6,
  annual: 12,
};

function parseUtcDateParts(isoOrDate: string): { year: number; month: number; day: number } | null {
  const match = isoOrDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/**
 * Evaluates calendar cadence by exact UTC calendar month comparison.
 */
export function isCalendarCadenceDue(
  calendarUnit: CalendarUnit | null | undefined,
  scheduledDate: string,
  lastCompletedAt?: string | null,
): boolean {
  if (!lastCompletedAt) return true;
  const thresholdMonths = CALENDAR_MONTHS[calendarUnit ?? 'monthly'];
  const target = parseUtcDateParts(scheduledDate);
  const last = parseUtcDateParts(lastCompletedAt);
  if (!target || !last) return true;

  const monthDiff = (target.year - last.year) * 12 + (target.month - last.month);
  if (monthDiff > thresholdMonths) return true;
  if (monthDiff < thresholdMonths) return false;
  return target.day >= last.day;
}

export function isHybridFrequencyDue(input: HybridFrequencyCheckInput): boolean {
  switch (input.frequencyType) {
    case 'every_visit':
    case 'as_needed':
      return true;
    case 'addon':
      return false;
    case 'every_n_visits':
      return isCadenceRuleDue(input.cadenceInterval, input.cadenceOffset, input.visitNumber);
    case 'calendar':
      return isCalendarCadenceDue(input.calendarUnit, input.scheduledDate, input.lastCompletedAt);
  }
}

export interface LayeredTemplateLayer {
  templateId: string;
  items: readonly TemplateItemDto[];
  blocks: readonly TemplateBlockDto[];
}

/**
 * Merges parent -> child template layers (max depth 3, cycle-safe).
 * Child layers override parent direct items with the same `itemKey` and blocks with the same `roomBlockId`.
 */
export function resolveLayeredTemplates(layersParentToChild: readonly LayeredTemplateLayer[]): {
  items: TemplateItemDto[];
  blocks: TemplateBlockDto[];
} {
  const seenTemplates = new Set<string>();
  const bounded = layersParentToChild.slice(-3);
  const itemsByKey = new Map<string, TemplateItemDto>();
  const blocksById = new Map<string, TemplateBlockDto>();

  for (const layer of bounded) {
    if (seenTemplates.has(layer.templateId)) continue;
    seenTemplates.add(layer.templateId);
    for (const item of layer.items) itemsByKey.set(item.itemKey, item);
    for (const blk of layer.blocks) blocksById.set(blk.roomBlockId, blk);
  }

  return {
    items: Array.from(itemsByKey.values()),
    blocks: Array.from(blocksById.values()),
  };
}
