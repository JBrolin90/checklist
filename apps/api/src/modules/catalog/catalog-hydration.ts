import type {
  ChecklistAddonDto,
  RoomBlockDto,
  RoomBlockItemDto,
  SupportedLocale,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { toLocale } from '../jobs/snapshot.js';

type RawRoomBlock = Awaited<ReturnType<ApiContext['repos']['catalog']['listRoomBlocks']>>[number];
type RawRoomBlockItem = Awaited<ReturnType<ApiContext['repos']['catalog']['listRoomBlockItems']>>[number];
type RawAddon = Awaited<ReturnType<ApiContext['repos']['catalog']['listAddons']>>[number];
type RawAddonItem = Awaited<ReturnType<ApiContext['repos']['catalog']['listAddonItems']>>[number];

function pushUnique(
  map: Map<string, { key: string; sourceLanguage: string; sourceText: string }>,
  sourceLanguage: string,
  text: string | null | undefined,
): void {
  if (!text) return;
  const key = `${sourceLanguage}::${text}`;
  if (!map.has(key)) map.set(key, { key, sourceLanguage, sourceText: text });
}

export async function hydrateRoomBlocks(
  ctx: ApiContext,
  tenantId: string,
  viewerLang: SupportedLocale,
  blocks: RawRoomBlock[],
  items: RawRoomBlockItem[],
): Promise<RoomBlockDto[]> {
  const uniqueSections = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();
  const uniqueItems = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();
  const uniqueInstr = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();
  const uniquePrereq = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();

  for (const b of blocks) {
    pushUnique(uniqueSections, b.sourceLanguage, b.name);
    pushUnique(uniqueInstr, b.sourceLanguage, b.description);
    pushUnique(uniqueInstr, b.sourceLanguage, b.instructions);
    pushUnique(uniquePrereq, b.sourceLanguage, b.prerequisites);
  }
  for (const it of items) {
    pushUnique(uniqueItems, it.sourceLanguage, it.sourceText);
    pushUnique(uniqueInstr, it.sourceLanguage, it.instructions);
    pushUnique(uniquePrereq, it.sourceLanguage, it.prerequisites);
  }

  const [trSections, trItems, trInstr, trPrereq] = await Promise.all([
    ctx.translationOrchestrator.translateEntries(
      tenantId,
      'checklist_section',
      viewerLang,
      Array.from(uniqueSections.values()),
    ),
    ctx.translationOrchestrator.translateEntries(
      tenantId,
      'checklist_item',
      viewerLang,
      Array.from(uniqueItems.values()),
    ),
    ctx.translationOrchestrator.translateEntries(
      tenantId,
      'checklist_instruction',
      viewerLang,
      Array.from(uniqueInstr.values()),
    ),
    ctx.translationOrchestrator.translateEntries(
      tenantId,
      'checklist_prerequisite',
      viewerLang,
      Array.from(uniquePrereq.values()),
    ),
  ]);

  const itemsByBlock = new Map<string, RoomBlockItemDto[]>();
  for (const it of items) {
    const tText = trItems.get(`${it.sourceLanguage}::${it.sourceText}`);
    const tInstr = it.instructions ? trInstr.get(`${it.sourceLanguage}::${it.instructions}`) : undefined;
    const tPre = it.prerequisites ? trPrereq.get(`${it.sourceLanguage}::${it.prerequisites}`) : undefined;
    const arr = itemsByBlock.get(it.roomBlockId) ?? [];
    arr.push({
      ...it,
      sourceLanguage: toLocale(it.sourceLanguage),
      translatedText: tText?.translatedText ?? it.sourceText,
      translatedInstructions: it.instructions ? (tInstr?.translatedText ?? it.instructions) : null,
      translatedPrerequisites: it.prerequisites ? (tPre?.translatedText ?? it.prerequisites) : null,
      translated: tText?.translated ?? false,
    });
    itemsByBlock.set(it.roomBlockId, arr);
  }

  return blocks.map((b) => {
    const tName = trSections.get(`${b.sourceLanguage}::${b.name}`);
    const tDesc = b.description ? trInstr.get(`${b.sourceLanguage}::${b.description}`) : undefined;
    const tInstr = b.instructions ? trInstr.get(`${b.sourceLanguage}::${b.instructions}`) : undefined;
    const tPre = b.prerequisites ? trPrereq.get(`${b.sourceLanguage}::${b.prerequisites}`) : undefined;
    return {
      ...b,
      sourceLanguage: toLocale(b.sourceLanguage),
      translatedName: tName?.translatedText ?? b.name,
      translatedDescription: b.description ? (tDesc?.translatedText ?? b.description) : null,
      translatedInstructions: b.instructions ? (tInstr?.translatedText ?? b.instructions) : null,
      translatedPrerequisites: b.prerequisites ? (tPre?.translatedText ?? b.prerequisites) : null,
      translated: tName?.translated ?? false,
      items: itemsByBlock.get(b.id) ?? [],
    };
  });
}

export async function hydrateAddons(
  ctx: ApiContext,
  tenantId: string,
  viewerLang: SupportedLocale,
  addons: RawAddon[],
  items: RawAddonItem[],
  roomBlockLinks: Array<{ addonId: string; roomBlockId: string }>,
): Promise<ChecklistAddonDto[]> {
  const uniqueNames = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();
  const uniqueInstr = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();
  const uniquePrereq = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();

  for (const a of addons) {
    pushUnique(uniqueNames, a.sourceLanguage, a.name);
    pushUnique(uniqueNames, a.sourceLanguage, a.unitLabel);
    pushUnique(uniqueInstr, a.sourceLanguage, a.description);
    pushUnique(uniqueInstr, a.sourceLanguage, a.instructions);
    pushUnique(uniquePrereq, a.sourceLanguage, a.prerequisites);
  }

  const [trNames, trInstr, trPrereq] = await Promise.all([
    ctx.translationOrchestrator.translateEntries(
      tenantId,
      'addon_name',
      viewerLang,
      Array.from(uniqueNames.values()),
    ),
    ctx.translationOrchestrator.translateEntries(
      tenantId,
      'checklist_instruction',
      viewerLang,
      Array.from(uniqueInstr.values()),
    ),
    ctx.translationOrchestrator.translateEntries(
      tenantId,
      'checklist_prerequisite',
      viewerLang,
      Array.from(uniquePrereq.values()),
    ),
  ]);

  const itemsByAddon = new Map<string, RawAddonItem[]>();
  for (const item of items) {
    const arr = itemsByAddon.get(item.addonId) ?? [];
    arr.push(item);
    itemsByAddon.set(item.addonId, arr);
  }

  const blocksByAddon = new Map<string, string[]>();
  for (const link of roomBlockLinks) {
    const arr = blocksByAddon.get(link.addonId) ?? [];
    arr.push(link.roomBlockId);
    blocksByAddon.set(link.addonId, arr);
  }

  return addons.map((a) => {
    const tName = trNames.get(`${a.sourceLanguage}::${a.name}`);
    const tUnit = a.unitLabel ? trNames.get(`${a.sourceLanguage}::${a.unitLabel}`) : undefined;
    const tDesc = a.description ? trInstr.get(`${a.sourceLanguage}::${a.description}`) : undefined;
    const tInstr = a.instructions ? trInstr.get(`${a.sourceLanguage}::${a.instructions}`) : undefined;
    const tPre = a.prerequisites ? trPrereq.get(`${a.sourceLanguage}::${a.prerequisites}`) : undefined;
    return {
      ...a,
      sourceLanguage: toLocale(a.sourceLanguage),
      translatedName: tName?.translatedText ?? a.name,
      translatedDescription: a.description ? (tDesc?.translatedText ?? a.description) : null,
      translatedInstructions: a.instructions ? (tInstr?.translatedText ?? a.instructions) : null,
      translatedPrerequisites: a.prerequisites ? (tPre?.translatedText ?? a.prerequisites) : null,
      translatedUnitLabel: a.unitLabel ? (tUnit?.translatedText ?? a.unitLabel) : null,
      translated: tName?.translated ?? false,
      applicableRoomBlockIds: blocksByAddon.get(a.id) ?? [],
      items: (itemsByAddon.get(a.id) ?? []).map((i) => ({
        ...i,
        sourceLanguage: toLocale(i.sourceLanguage),
      })),
    };
  });
}
