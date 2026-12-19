import type {
  ResolvedChecklistItemDto,
  RoomBlockDto,
  RoomBlockItemDto,
  SiteRoomDto,
  StructuredResolveResult,
} from '@checklist/shared';
import type { catalogItems, roomBlocks, siteRoomItemOverrides } from '@checklist/db';
import type { ApiRepos } from '../../types.js';
import { getAncestorRoomBlocks } from '../catalog/room-block-inheritance.js';
import { toLocale } from '../jobs/snapshot.js';

type CatalogItemRow = typeof catalogItems.$inferSelect;
type RoomBlockRow = typeof roomBlocks.$inferSelect;
type SiteRoomItemOverrideRow = typeof siteRoomItemOverrides.$inferSelect;

export async function loadEffectiveRoomBlocks(
  repos: ApiRepos,
  tenantId: string,
  blocksRaw: RoomBlockRow[],
): Promise<{
  roomBlocksById: Map<string, RoomBlockDto & { items: RoomBlockItemDto[] }>;
  catalogItemById: Map<string, CatalogItemRow>;
}> {
  const [allLegacyItems, allLinks, allCatalogItems] = await Promise.all([
    repos.catalog.listRoomBlockItems(tenantId, undefined, true),
    repos.library.listRoomBlockItemLinks(tenantId),
    repos.library.listCatalogItems(tenantId, false),
  ]);

  const catalogItemById = new Map(allCatalogItems.map((i) => [i.id, i]));
  const legacyItemsByBlock = new Map<string, RoomBlockItemDto[]>();
  for (const bi of allLegacyItems) {
    const arr = legacyItemsByBlock.get(bi.roomBlockId) ?? [];
    arr.push({ ...bi, sourceLanguage: toLocale(bi.sourceLanguage) });
    legacyItemsByBlock.set(bi.roomBlockId, arr);
  }

  const linksByBlock = new Map<string, typeof allLinks>();
  for (const l of allLinks) {
    const arr = linksByBlock.get(l.roomBlockId) ?? [];
    arr.push(l);
    linksByBlock.set(l.roomBlockId, arr);
  }

  const rawById = new Map(blocksRaw.map((b) => [b.id, b]));
  const roomBlocksById = new Map<string, RoomBlockDto & { items: RoomBlockItemDto[] }>();

  for (const blk of blocksRaw) {
    const ownLinks = linksByBlock.get(blk.id) ?? [];
    const seenItemIds = new Set(ownLinks.map((l) => l.itemId));
    const effectiveLinks = ownLinks.filter((l) => l.isActive);
    const ancestors = getAncestorRoomBlocks(blk.id, rawById);

    for (const anc of ancestors) {
      for (const l of linksByBlock.get(anc.id) ?? []) {
        if (!l.isActive || seenItemIds.has(l.itemId)) continue;
        seenItemIds.add(l.itemId);
        effectiveLinks.push(l);
      }
    }

    let mergedItems: RoomBlockItemDto[];
    if (effectiveLinks.length > 0 || ownLinks.length > 0) {
      mergedItems = effectiveLinks
        .map((link): RoomBlockItemDto | null => {
          const cat = catalogItemById.get(link.itemId);
          if (!cat || !cat.isActive) return null;
          return {
            id: link.id,
            roomBlockId: blk.id,
            itemKey: cat.code,
            sourceLanguage: toLocale(cat.sourceLanguage),
            sourceText: cat.sourceText,
            instructions: link.overrideInstructions ?? cat.instructions ?? null,
            prerequisites: cat.prerequisites ?? null,
            frequencyType: link.overrideFrequencyType ?? cat.frequencyType,
            cadenceInterval: link.overrideCadenceInterval ?? cat.cadenceInterval ?? null,
            cadenceOffset: link.overrideCadenceOffset ?? cat.cadenceOffset ?? null,
            calendarUnit: link.overrideCalendarUnit ?? cat.calendarUnit ?? null,
            estimatedMinutes: link.overrideEstimatedMinutes ?? cat.estimatedMinutes,
            sortOrder: link.sortOrder,
            isActive: true,
          };
        })
        .filter((x): x is RoomBlockItemDto => Boolean(x))
        .sort((a, b) => a.sortOrder - b.sortOrder);
    } else {
      const ownLegacy = legacyItemsByBlock.get(blk.id) ?? [];
      const seenKeys = new Set(ownLegacy.map((i) => i.itemKey));
      mergedItems = [...ownLegacy];
      for (const anc of ancestors) {
        for (const item of legacyItemsByBlock.get(anc.id) ?? []) {
          if (seenKeys.has(item.itemKey)) continue;
          seenKeys.add(item.itemKey);
          mergedItems.push(item);
        }
      }
    }

    roomBlocksById.set(blk.id, {
      ...blk,
      sourceLanguage: toLocale(blk.sourceLanguage),
      items: mergedItems,
    });
  }

  return { roomBlocksById, catalogItemById };
}

export function applySiteRoomItemOverridesToResolved(
  resolved: StructuredResolveResult,
  overrides: SiteRoomItemOverrideRow[],
  siteRooms: SiteRoomDto[],
  catalogItemById: Map<string, CatalogItemRow>,
): StructuredResolveResult {
  if (overrides.length === 0) return resolved;

  const roomById = new Map(siteRooms.map((r) => [r.id, r]));
  const excludeKeys = new Set<string>();
  for (const ov of overrides) {
    if (ov.action !== 'exclude') continue;
    const cat = catalogItemById.get(ov.itemId);
    if (cat) excludeKeys.add(`${ov.siteRoomId}:${cat.code}`);
  }

  const normalizeKey = (siteRoomId: string | null | undefined, itemKey: string): string => {
    if (!siteRoomId) return itemKey;
    const prefix = `${siteRoomId}__`;
    return itemKey.startsWith(prefix) ? itemKey.slice(prefix.length) : itemKey;
  };

  let itemMinutes = resolved.itemMinutes;
  let totalEstimatedMinutes = resolved.totalEstimatedMinutes;
  const kept: ResolvedChecklistItemDto[] = [];
  const presentKeys = new Set<string>();

  for (const item of resolved.items) {
    const rawCode = normalizeKey(item.siteRoomId, item.itemKey);
    const key = `${item.siteRoomId ?? ''}:${rawCode}`;
    if (item.siteRoomId && excludeKeys.has(key)) {
      const mins = item.estimatedMinutes ?? 0;
      itemMinutes = Math.max(0, itemMinutes - mins);
      totalEstimatedMinutes = Math.max(0, totalEstimatedMinutes - mins);
      continue;
    }
    kept.push(item);
    presentKeys.add(key);
  }

  for (const ov of overrides) {
    if (ov.action !== 'add') continue;
    const room = roomById.get(ov.siteRoomId);
    const cat = catalogItemById.get(ov.itemId);
    if (!room || !cat) continue;
    const key = `${room.id}:${cat.code}`;
    if (presentKeys.has(key)) continue;
    presentKeys.add(key);
    const mins = ov.overrideEstimatedMinutes ?? cat.estimatedMinutes ?? 0;
    itemMinutes += mins;
    totalEstimatedMinutes += mins;
    kept.push({
      itemKey: `${room.id}__${cat.code}`,
      sectionName: room.label,
      siteRoomId: room.id,
      roomLabel: room.label,
      floor: room.floor ?? 0,
      sourceLanguage: toLocale(cat.sourceLanguage),
      sourceText: cat.sourceText,
      instructions: ov.overrideInstructions ?? cat.instructions ?? null,
      prerequisites: cat.prerequisites ?? null,
      frequencyType: ov.overrideFrequencyType ?? cat.frequencyType,
      estimatedMinutes: mins,
      sortOrder: ov.sortOrder || 2000,
      origin: 'site_add',
      sourceTemplateItemId: null,
      sourceOverrideId: ov.id,
    });
  }

  return {
    ...resolved,
    items: kept,
    itemMinutes,
    totalEstimatedMinutes,
  };
}
