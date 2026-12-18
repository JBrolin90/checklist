import { calculateOccupancyExtraMinutes, type OccupancyDurationSettings } from './floors.js';
import { isCadenceRuleDue } from './jit-resolver.js';
import {
  isHybridFrequencyDue,
  resolveLayeredTemplates,
  type LayeredTemplateLayer,
} from './structured-frequency.js';
import {
  applyModifyOverride,
  buildAddonCandidates,
  expandTemplateBlocks,
  findMatchingOverride,
  type StructuredCandidate,
  type StructuredOverrideInput,
} from './structured-resolver-helpers.js';
import type {
  ChecklistAddonDto,
  RoomBlockDto,
  RoomBlockItemDto,
  SiteAddonConfigDto,
  SiteRoomDto,
} from './types-structured.js';
import type { ResolvedChecklistItemDto } from './types-templates.js';

export type { StructuredOverrideInput } from './structured-resolver-helpers.js';
export type { LayeredTemplateLayer, HybridFrequencyCheckInput } from './structured-frequency.js';
export { isCalendarCadenceDue, isHybridFrequencyDue, resolveLayeredTemplates } from './structured-frequency.js';

export interface StructuredResolveInput {
  templateLayers: readonly LayeredTemplateLayer[];
  roomBlocksById: ReadonlyMap<string, RoomBlockDto & { items: RoomBlockItemDto[] }>;
  siteRooms: readonly SiteRoomDto[];
  siteOverrides: readonly StructuredOverrideInput[];
  siteAddonConfigs?: readonly SiteAddonConfigDto[];
  jobAddons?: ReadonlyArray<{ addon: ChecklistAddonDto; quantity: number }>;
  addonsById?: ReadonlyMap<string, ChecklistAddonDto>;
  visitNumber?: number;
  scheduledDate?: string;
  lastCompletedAtByKey?: ReadonlyMap<string, string>;
  firstVisitExtraMinutes?: number;
  occupantCount?: number | null;
  petCount?: number | null;
  occupancySettings?: Partial<OccupancyDurationSettings> | null;
}

export interface StructuredResolveResult {
  items: ResolvedChecklistItemDto[];
  roomBaseMinutes: number;
  itemMinutes: number;
  addonMinutes: number;
  firstVisitExtraMinutes: number;
  occupancyExtraMinutes: number;
  totalEstimatedMinutes: number;
}

export function resolveStructuredChecklist(input: StructuredResolveInput): StructuredResolveResult {
  const visitNumber = Math.max(1, Math.floor(input.visitNumber ?? 1));
  const scheduledDate = input.scheduledDate ?? new Date().toISOString().slice(0, 10);
  const { items: layeredItems, blocks: layeredBlocks } = resolveLayeredTemplates(input.templateLayers);
  const activeOverrides = input.siteOverrides.filter((o) => o.isActive !== false);
  const subtractOverrides = activeOverrides.filter((o) => o.overrideType === 'subtract');
  const modifyOverrides = activeOverrides.filter((o) => o.overrideType === 'modify');
  const activeSiteRooms = input.siteRooms.filter((r) => r.isActive !== false);

  const { candidates, roomBaseMinutes } = expandTemplateBlocks(
    layeredBlocks,
    input.roomBlocksById,
    activeSiteRooms,
  );

  for (const tItem of layeredItems) {
    if (tItem.isActive === false) continue;
    candidates.push({
      itemKey: tItem.itemKey,
      sectionName: tItem.sectionName?.trim() || null,
      siteRoomId: null,
      roomLabel: tItem.sectionName?.trim() || null,
      floor: null,
      sourceLanguage: tItem.sourceLanguage,
      sourceText: tItem.sourceText,
      instructions: tItem.instructions ?? null,
      prerequisites: tItem.prerequisites ?? null,
      frequencyType: tItem.frequencyType ?? 'every_visit',
      cadenceInterval: tItem.cadenceInterval ?? null,
      cadenceOffset: tItem.cadenceOffset ?? null,
      calendarUnit: tItem.calendarUnit ?? null,
      estimatedMinutes: tItem.estimatedMinutes ?? 0,
      rawSortOrder: tItem.sortOrder,
      origin: 'base',
      sourceTemplateItemId: tItem.id,
      sourceRoomBlockItemId: null,
      sourceOverrideId: null,
      addonId: null,
    });
  }

  const processed: StructuredCandidate[] = [];
  for (const cand of candidates) {
    const sub = findMatchingOverride(subtractOverrides, cand);
    if (sub && isCadenceRuleDue(sub.cadenceInterval, sub.cadenceOffset, visitNumber)) continue;

    const mod = findMatchingOverride(modifyOverrides, cand);
    const updated = mod ? applyModifyOverride(cand, mod) : cand;

    if (
      !isHybridFrequencyDue({
        frequencyType: updated.frequencyType,
        cadenceInterval: updated.cadenceInterval,
        cadenceOffset: updated.cadenceOffset,
        calendarUnit: updated.calendarUnit,
        visitNumber,
        scheduledDate,
        lastCompletedAt: input.lastCompletedAtByKey?.get(updated.itemKey) ?? null,
      })
    ) {
      continue;
    }
    processed.push(updated);
  }

  for (const ov of activeOverrides) {
    if (ov.overrideType !== 'add' || !ov.sourceLanguage || !ov.sourceText) continue;
    const freq =
      ov.frequencyType ?? (ov.cadenceInterval && ov.cadenceInterval > 1 ? 'every_n_visits' : 'every_visit');
    const itemKey = ov.itemKey ?? `override_${ov.id}`;
    if (
      !isHybridFrequencyDue({
        frequencyType: freq,
        cadenceInterval: ov.cadenceInterval,
        cadenceOffset: ov.cadenceOffset,
        calendarUnit: ov.calendarUnit,
        visitNumber,
        scheduledDate,
        lastCompletedAt: input.lastCompletedAtByKey?.get(itemKey) ?? null,
      })
    ) {
      continue;
    }
    const matchingRoom = ov.siteRoomId ? activeSiteRooms.find((r) => r.id === ov.siteRoomId) : undefined;
    processed.push({
      itemKey,
      sectionName: ov.sectionName?.trim() || matchingRoom?.label || null,
      siteRoomId: ov.siteRoomId ?? null,
      roomLabel: matchingRoom?.label ?? (ov.sectionName?.trim() || null),
      floor: matchingRoom ? (matchingRoom.floor ?? 0) : null,
      sourceLanguage: ov.sourceLanguage,
      sourceText: ov.sourceText,
      instructions: ov.instructions ?? null,
      prerequisites: ov.prerequisites ?? null,
      frequencyType: freq,
      cadenceInterval: ov.cadenceInterval ?? null,
      cadenceOffset: ov.cadenceOffset ?? null,
      calendarUnit: ov.calendarUnit ?? null,
      estimatedMinutes: ov.estimatedMinutes ?? 0,
      rawSortOrder: ov.sortOrder ?? 1000,
      origin: 'site_add',
      sourceTemplateItemId: null,
      sourceRoomBlockItemId: null,
      sourceOverrideId: ov.id,
      addonId: null,
    });
  }

  const activeAddons = new Map<
    string,
    { addon: ChecklistAddonDto; quantity: number; customMinutes?: number | null }
  >();
  for (const cfg of input.siteAddonConfigs ?? []) {
    if (!cfg.isActive || !cfg.isRecurring) continue;
    if (!isCadenceRuleDue(cfg.cadenceInterval, cfg.cadenceOffset, visitNumber)) continue;
    const addon = input.addonsById?.get(cfg.addonId);
    if (addon && addon.isActive) {
      activeAddons.set(addon.id, { addon, quantity: cfg.quantity, customMinutes: cfg.customMinutes });
    }
  }
  for (const ja of input.jobAddons ?? []) {
    if (!ja.addon.isActive) continue;
    const existing = activeAddons.get(ja.addon.id);
    activeAddons.set(ja.addon.id, {
      addon: ja.addon,
      quantity: ja.quantity,
      customMinutes: existing?.customMinutes,
    });
  }

  const { candidates: addonCandidates, addonMinutes } = buildAddonCandidates(activeAddons);
  processed.push(...addonCandidates);

  processed.sort((a, b) => {
    const floorA = a.floor ?? (a.origin === 'addon' ? 999 : 0);
    const floorB = b.floor ?? (b.origin === 'addon' ? 999 : 0);
    if (floorA !== floorB) return floorA - floorB;
    if (a.rawSortOrder !== b.rawSortOrder) return a.rawSortOrder - b.rawSortOrder;
    return a.itemKey.localeCompare(b.itemKey, 'en');
  });

  const itemMinutes = processed
    .filter((i) => i.origin !== 'addon')
    .reduce((sum, i) => sum + Math.max(0, i.estimatedMinutes), 0);
  const firstVisitExtraMinutes = visitNumber === 1 ? Math.max(0, input.firstVisitExtraMinutes ?? 0) : 0;
  const occupancyExtraMinutes = calculateOccupancyExtraMinutes({
    occupantCount: input.occupantCount,
    petCount: input.petCount,
    settings: input.occupancySettings,
  });
  const totalEstimatedMinutes =
    roomBaseMinutes + itemMinutes + addonMinutes + firstVisitExtraMinutes + occupancyExtraMinutes;

  return {
    items: processed.map((c, idx) => ({
      itemKey: c.itemKey,
      sectionName: c.sectionName,
      siteRoomId: c.siteRoomId,
      roomLabel: c.roomLabel,
      floor: c.floor,
      sourceLanguage: c.sourceLanguage,
      sourceText: c.sourceText,
      instructions: c.instructions,
      prerequisites: c.prerequisites,
      frequencyType: c.frequencyType,
      estimatedMinutes: c.estimatedMinutes,
      sortOrder: idx,
      origin: c.origin,
      sourceTemplateItemId: c.sourceTemplateItemId,
      sourceRoomBlockItemId: c.sourceRoomBlockItemId,
      sourceOverrideId: c.sourceOverrideId,
      addonId: c.addonId,
    })),
    roomBaseMinutes,
    itemMinutes,
    addonMinutes,
    firstVisitExtraMinutes,
    occupancyExtraMinutes,
    totalEstimatedMinutes,
  };
}
