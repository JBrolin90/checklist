import type { OverrideType, SupportedLocale } from './types.js';
import type {
  CalendarUnit,
  ChecklistAddonDto,
  ChecklistItemOrigin,
  FrequencyType,
  RoomBlockDto,
  RoomBlockItemDto,
  SiteRoomDto,
  TemplateBlockDto,
} from './types-structured.js';

export interface StructuredOverrideInput {
  id: string;
  overrideType: OverrideType;
  targetTemplateItemId?: string | null;
  targetRoomBlockItemId?: string | null;
  siteRoomId?: string | null;
  itemKey?: string;
  sectionName?: string | null;
  sourceLanguage?: SupportedLocale | null;
  sourceText?: string | null;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType | null;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  calendarUnit?: CalendarUnit | null;
  estimatedMinutes?: number | null;
  sortOrder?: number | null;
  isActive?: boolean;
}

export interface StructuredCandidate {
  itemKey: string;
  sectionName: string | null;
  siteRoomId: string | null;
  roomLabel: string | null;
  floor: number | null;
  sourceLanguage: SupportedLocale;
  sourceText: string;
  instructions: string | null;
  prerequisites: string | null;
  frequencyType: FrequencyType;
  cadenceInterval: number | null;
  cadenceOffset: number | null;
  calendarUnit: CalendarUnit | null;
  estimatedMinutes: number;
  rawSortOrder: number;
  origin: ChecklistItemOrigin;
  sourceTemplateItemId: string | null;
  sourceRoomBlockItemId: string | null;
  sourceOverrideId: string | null;
  addonId: string | null;
}

export function findMatchingOverride(
  overrides: readonly StructuredOverrideInput[],
  candidate: StructuredCandidate,
): StructuredOverrideInput | undefined {
  return overrides.find((ov) => {
    if (ov.siteRoomId && ov.siteRoomId !== candidate.siteRoomId) return false;
    if (candidate.sourceTemplateItemId && ov.targetTemplateItemId === candidate.sourceTemplateItemId) {
      return true;
    }
    if (candidate.sourceRoomBlockItemId && ov.targetRoomBlockItemId === candidate.sourceRoomBlockItemId) {
      return true;
    }
    return false;
  });
}

export function applyModifyOverride(
  candidate: StructuredCandidate,
  ov: StructuredOverrideInput,
): StructuredCandidate {
  return {
    ...candidate,
    sectionName: ov.sectionName !== undefined ? ov.sectionName?.trim() || null : candidate.sectionName,
    sourceLanguage: ov.sourceLanguage ?? candidate.sourceLanguage,
    sourceText: ov.sourceText ?? candidate.sourceText,
    instructions: ov.instructions !== undefined ? ov.instructions : candidate.instructions,
    prerequisites: ov.prerequisites !== undefined ? ov.prerequisites : candidate.prerequisites,
    frequencyType: ov.frequencyType ?? candidate.frequencyType,
    cadenceInterval: ov.cadenceInterval !== undefined ? ov.cadenceInterval : candidate.cadenceInterval,
    cadenceOffset: ov.cadenceOffset !== undefined ? ov.cadenceOffset : candidate.cadenceOffset,
    calendarUnit: ov.calendarUnit !== undefined ? ov.calendarUnit : candidate.calendarUnit,
    estimatedMinutes: ov.estimatedMinutes ?? candidate.estimatedMinutes,
    rawSortOrder: ov.sortOrder ?? candidate.rawSortOrder,
    sourceOverrideId: ov.id,
  };
}

export function expandTemplateBlocks(
  layeredBlocks: readonly TemplateBlockDto[],
  roomBlocksById: ReadonlyMap<string, RoomBlockDto & { items: RoomBlockItemDto[] }>,
  activeSiteRooms: readonly SiteRoomDto[],
): { candidates: StructuredCandidate[]; roomBaseMinutes: number } {
  const candidates: StructuredCandidate[] = [];
  let roomBaseMinutes = 0;

  const roomsByBlockId = new Map<string, SiteRoomDto[]>();
  for (const room of activeSiteRooms) {
    const arr = roomsByBlockId.get(room.roomBlockId) ?? [];
    arr.push(room);
    roomsByBlockId.set(room.roomBlockId, arr);
  }

  const activeBlocks = layeredBlocks
    .filter((b) => b.isActive !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const tplBlock of activeBlocks) {
    const block = roomBlocksById.get(tplBlock.roomBlockId);
    if (!block || block.isActive === false) continue;

    const configuredRooms = roomsByBlockId.get(block.id) ?? [];
    const instances =
      configuredRooms.length > 0
        ? [...configuredRooms]
            .sort((a, b) => (a.floor ?? 0) - (b.floor ?? 0) || a.sortOrder - b.sortOrder)
            .map((r, idx) => ({
              siteRoomId: r.id,
              label: r.label,
              floor: r.floor ?? 0,
              extraMinutes: r.extraMinutes ?? 0,
              sortBase: tplBlock.sortOrder * 1000 + idx * 100,
            }))
        : Array.from({ length: Math.max(1, tplBlock.defaultQuantity) }, (_, idx) => ({
            siteRoomId: null,
            label: tplBlock.defaultQuantity > 1 ? `${block.name} ${idx + 1}` : block.name,
            floor: null as number | null,
            extraMinutes: 0,
            sortBase: tplBlock.sortOrder * 1000 + idx * 100,
          }));

    for (const [instIdx, inst] of instances.entries()) {
      roomBaseMinutes += (block.baseMinutes ?? 0) + inst.extraMinutes;
      const roomSlug = inst.siteRoomId ?? `${block.code}_${instIdx + 1}`;
      for (const bItem of block.items.filter((i) => i.isActive !== false)) {
        candidates.push({
          itemKey:
            instances.length > 1 || inst.siteRoomId ? `${roomSlug}__${bItem.itemKey}` : bItem.itemKey,
          sectionName: block.name,
          siteRoomId: inst.siteRoomId,
          roomLabel: inst.label,
          floor: inst.floor,
          sourceLanguage: bItem.sourceLanguage,
          sourceText: bItem.sourceText,
          instructions: bItem.instructions ?? block.instructions ?? null,
          prerequisites: bItem.prerequisites ?? block.prerequisites ?? null,
          frequencyType: bItem.frequencyType,
          cadenceInterval: bItem.cadenceInterval,
          cadenceOffset: bItem.cadenceOffset,
          calendarUnit: bItem.calendarUnit,
          estimatedMinutes: bItem.estimatedMinutes ?? 0,
          rawSortOrder: inst.sortBase + bItem.sortOrder,
          origin: 'block',
          sourceTemplateItemId: null,
          sourceRoomBlockItemId: bItem.id,
          sourceOverrideId: null,
          addonId: null,
        });
      }
    }
  }

  return { candidates, roomBaseMinutes };
}

export function buildAddonCandidates(
  activeAddons: ReadonlyMap<
    string,
    { addon: ChecklistAddonDto; quantity: number; customMinutes?: number | null }
  >,
): { candidates: StructuredCandidate[]; addonMinutes: number } {
  const candidates: StructuredCandidate[] = [];
  let addonMinutes = 0;

  for (const { addon, quantity, customMinutes } of activeAddons.values()) {
    const qty = Math.max(1, quantity);
    const addonUnitMins = customMinutes ?? addon.estimatedMinutes ?? 0;
    addonMinutes += addonUnitMins * qty;
    const subItems = (addon.items ?? []).filter((i) => i.isActive !== false);

    if (subItems.length > 0) {
      for (const aItem of subItems) {
        candidates.push({
          itemKey: `addon_${addon.code}__${aItem.itemKey}`,
          sectionName: addon.name,
          siteRoomId: null,
          roomLabel: addon.name,
          floor: null,
          sourceLanguage: aItem.sourceLanguage,
          sourceText: qty > 1 ? `${aItem.sourceText} (×${qty})` : aItem.sourceText,
          instructions: aItem.instructions ?? addon.instructions ?? null,
          prerequisites: addon.prerequisites ?? null,
          frequencyType: 'addon',
          cadenceInterval: null,
          cadenceOffset: null,
          calendarUnit: null,
          estimatedMinutes: (aItem.estimatedMinutes ?? 0) * qty,
          rawSortOrder: 90_000 + aItem.sortOrder,
          origin: 'addon',
          sourceTemplateItemId: null,
          sourceRoomBlockItemId: null,
          sourceOverrideId: null,
          addonId: addon.id,
        });
      }
    } else {
      candidates.push({
        itemKey: `addon_${addon.code}`,
        sectionName: addon.name,
        siteRoomId: null,
        roomLabel: addon.name,
        floor: null,
        sourceLanguage: addon.sourceLanguage,
        sourceText: qty > 1 ? `${addon.name} (×${qty})` : addon.name,
        instructions: addon.instructions ?? null,
        prerequisites: addon.prerequisites ?? null,
        frequencyType: 'addon',
        cadenceInterval: null,
        cadenceOffset: null,
        calendarUnit: null,
        estimatedMinutes: addonUnitMins * qty,
        rawSortOrder: 90_000,
        origin: 'addon',
        sourceTemplateItemId: null,
        sourceRoomBlockItemId: null,
        sourceOverrideId: null,
        addonId: addon.id,
      });
    }
  }

  return { candidates, addonMinutes };
}
