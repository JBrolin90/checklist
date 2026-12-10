import type { OverrideType, SupportedLocale } from './types.js';

export interface BaseTemplateItemInput {
  id: string;
  itemKey: string;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  sortOrder: number;
  isActive?: boolean;
}

export interface SiteOverrideInput {
  id: string;
  overrideType: OverrideType;
  targetTemplateItemId?: string | null;
  itemKey?: string;
  sourceLanguage?: SupportedLocale | null;
  sourceText?: string | null;
  sortOrder?: number | null;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  isActive?: boolean;
}

export interface JitResolveOptions {
  /**
   * 1-based visit index for V1.1 rolling cadence rules.
   * Defaults to 1 when omitted (every active non-cadence rule applies).
   */
  visitNumber?: number;
}

export interface ResolvedChecklistItem {
  itemKey: string;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  sortOrder: number;
  origin: 'base' | 'site_add';
  sourceTemplateItemId: string | null;
  sourceOverrideId: string | null;
}

export function isCadenceRuleDue(
  cadenceInterval: number | null | undefined,
  cadenceOffset: number | null | undefined,
  visitNumber = 1,
): boolean {
  if (cadenceInterval === null || cadenceInterval === undefined || cadenceInterval <= 1) {
    return true;
  }
  const normalizedVisit = Math.max(1, Math.floor(visitNumber));
  const offset = cadenceOffset ?? 0;
  const delta = normalizedVisit - 1 - offset;
  return ((delta % cadenceInterval) + cadenceInterval) % cadenceInterval === 0;
}

interface SortableCandidate {
  itemKey: string;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  rawSortOrder: number;
  origin: 'base' | 'site_add';
  sourceTemplateItemId: string | null;
  sourceOverrideId: string | null;
}

/**
 * Pure, deterministic JIT checklist resolver.
 * Combines active base template items with active, cadence-due site overrides
 * (`add` and `subtract`) while preserving per-item `sourceLanguage` and `sourceText`.
 */
export function resolveJitChecklist(
  baseItems: readonly BaseTemplateItemInput[],
  siteOverrides: readonly SiteOverrideInput[],
  options: JitResolveOptions = {},
): ResolvedChecklistItem[] {
  const visitNumber = options.visitNumber ?? 1;

  const dueOverrides = siteOverrides.filter(
    (override) =>
      override.isActive !== false &&
      isCadenceRuleDue(override.cadenceInterval, override.cadenceOffset, visitNumber),
  );

  const subtractedIds = new Set<string>();
  for (const override of dueOverrides) {
    if (override.overrideType === 'subtract' && override.targetTemplateItemId) {
      subtractedIds.add(override.targetTemplateItemId);
    }
  }

  const candidates: SortableCandidate[] = [];

  for (const item of baseItems) {
    if (item.isActive === false) continue;
    if (subtractedIds.has(item.id)) continue;
    candidates.push({
      itemKey: item.itemKey,
      sourceLanguage: item.sourceLanguage,
      sourceText: item.sourceText,
      rawSortOrder: item.sortOrder,
      origin: 'base',
      sourceTemplateItemId: item.id,
      sourceOverrideId: null,
    });
  }

  for (const override of dueOverrides) {
    if (override.overrideType !== 'add') continue;
    if (!override.sourceLanguage || !override.sourceText) continue;
    candidates.push({
      itemKey: override.itemKey ?? `override_${override.id}`,
      sourceLanguage: override.sourceLanguage,
      sourceText: override.sourceText,
      rawSortOrder: override.sortOrder ?? 1000,
      origin: 'site_add',
      sourceTemplateItemId: null,
      sourceOverrideId: override.id,
    });
  }

  candidates.sort((a, b) => {
    if (a.rawSortOrder !== b.rawSortOrder) {
      return a.rawSortOrder - b.rawSortOrder;
    }
    if (a.origin !== b.origin) {
      return a.origin === 'base' ? -1 : 1;
    }
    return a.itemKey.localeCompare(b.itemKey, 'en');
  });

  return candidates.map((candidate, index) => ({
    itemKey: candidate.itemKey,
    sourceLanguage: candidate.sourceLanguage,
    sourceText: candidate.sourceText,
    sortOrder: index,
    origin: candidate.origin,
    sourceTemplateItemId: candidate.sourceTemplateItemId,
    sourceOverrideId: candidate.sourceOverrideId,
  }));
}
