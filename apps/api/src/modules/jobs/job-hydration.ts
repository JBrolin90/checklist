import type {
  JobAddonDto,
  JobChecklistItemDto,
  JobNoteDto,
  SupportedLocale,
} from '@checklist/shared';
import type { TranslationOrchestrator } from '../translations/service.js';
import type { ApiRepos } from '../../types.js';

function toLocaleSafe(value: string): SupportedLocale {
  return value === 'sv' || value === 'es' ? value : 'en';
}

export interface SnapshotItemRecord {
  id: string;
  jobId: string;
  itemKey: string;
  sectionName: string | null;
  siteRoomId: string | null;
  roomLabel: string | null;
  floor: number | null;
  sourceLanguage: string;
  sourceText: string;
  instructions: string | null;
  prerequisites: string | null;
  frequencyType: JobChecklistItemDto['frequencyType'];
  estimatedMinutes: number;
  origin: JobChecklistItemDto['origin'];
  addonId: string | null;
  isCompleted: boolean;
  completedByUserId: string | null;
  completedAt: Date | null;
  sortOrder: number;
  version: number;
}

export interface NoteRecord {
  id: string;
  jobId: string;
  jobChecklistItemId: string | null;
  authorUserId: string;
  sourceLanguage: string;
  originalText: string;
  createdAt: Date;
}

export interface JobAddonRecord {
  id: string;
  jobId: string;
  addonId: string;
  quantity: number;
  status: JobAddonDto['status'];
  appliedPriceOre: number | null;
  appliedMinutes: number | null;
}

export async function hydrateJobTranslations(
  repos: ApiRepos,
  translations: TranslationOrchestrator,
  tenantId: string,
  viewerLanguage: SupportedLocale,
  snapshotItems: SnapshotItemRecord[],
  notes: NoteRecord[],
  jobAddons: JobAddonRecord[],
): Promise<{
  items: JobChecklistItemDto[];
  notes: JobNoteDto[];
  addons: JobAddonDto[];
}> {
  const uniqueSections = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();
  const uniqueInstructions = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();
  const uniquePrereqs = new Map<string, { key: string; sourceLanguage: string; sourceText: string }>();

  for (const item of snapshotItems) {
    const secLabel = item.roomLabel ?? item.sectionName;
    if (secLabel) {
      const key = `${item.sourceLanguage}::${secLabel}`;
      if (!uniqueSections.has(key)) {
        uniqueSections.set(key, { key, sourceLanguage: item.sourceLanguage, sourceText: secLabel });
      }
    }
    if (item.instructions) {
      const key = `${item.sourceLanguage}::${item.instructions}`;
      if (!uniqueInstructions.has(key)) {
        uniqueInstructions.set(key, {
          key,
          sourceLanguage: item.sourceLanguage,
          sourceText: item.instructions,
        });
      }
    }
    if (item.prerequisites) {
      const key = `${item.sourceLanguage}::${item.prerequisites}`;
      if (!uniquePrereqs.has(key)) {
        uniquePrereqs.set(key, {
          key,
          sourceLanguage: item.sourceLanguage,
          sourceText: item.prerequisites,
        });
      }
    }
  }

  const allAddons =
    jobAddons.length > 0 ? await repos.catalog.listAddons(tenantId, false) : [];
  const addonById = new Map(allAddons.map((a) => [a.id, a]));
  for (const ja of jobAddons) {
    const ad = addonById.get(ja.addonId);
    if (ad?.prerequisites) {
      const key = `${ad.sourceLanguage}::${ad.prerequisites}`;
      if (!uniquePrereqs.has(key)) {
        uniquePrereqs.set(key, {
          key,
          sourceLanguage: ad.sourceLanguage,
          sourceText: ad.prerequisites,
        });
      }
    }
  }

  const [trItems, trSections, trInstr, trPrereqs, trNotes, trAddonNames] = await Promise.all([
    translations.translateEntries(
      tenantId,
      'checklist_item',
      viewerLanguage,
      snapshotItems.map((item) => ({
        key: item.id,
        sourceLanguage: item.sourceLanguage,
        sourceText: item.sourceText,
      })),
    ),
    translations.translateEntries(
      tenantId,
      'checklist_section',
      viewerLanguage,
      Array.from(uniqueSections.values()),
    ),
    translations.translateEntries(
      tenantId,
      'checklist_instruction',
      viewerLanguage,
      Array.from(uniqueInstructions.values()),
    ),
    translations.translateEntries(
      tenantId,
      'checklist_prerequisite',
      viewerLanguage,
      Array.from(uniquePrereqs.values()),
    ),
    translations.translateEntries(
      tenantId,
      'employee_note',
      viewerLanguage,
      notes.map((n) => ({ key: n.id, sourceLanguage: n.sourceLanguage, sourceText: n.originalText })),
    ),
    translations.translateEntries(
      tenantId,
      'addon_name',
      viewerLanguage,
      jobAddons
        .map((ja) => {
          const ad = addonById.get(ja.addonId);
          return ad ? { key: ad.id, sourceLanguage: ad.sourceLanguage, sourceText: ad.name } : null;
        })
        .filter((x): x is { key: string; sourceLanguage: string; sourceText: string } => Boolean(x)),
    ),
  ]);

  const hydratedItems: JobChecklistItemDto[] = snapshotItems.map((item) => {
    const tr = trItems.get(item.id);
    const secLabel = item.roomLabel ?? item.sectionName;
    const secTr = secLabel ? trSections.get(`${item.sourceLanguage}::${secLabel}`) : undefined;
    const instrTr = item.instructions
      ? trInstr.get(`${item.sourceLanguage}::${item.instructions}`)
      : undefined;
    const prereqTr = item.prerequisites
      ? trPrereqs.get(`${item.sourceLanguage}::${item.prerequisites}`)
      : undefined;
    return {
      id: item.id,
      jobId: item.jobId,
      itemKey: item.itemKey,
      sectionName: item.sectionName ?? null,
      siteRoomId: item.siteRoomId ?? null,
      roomLabel: item.roomLabel ?? null,
      floor: item.floor ?? null,
      sourceLanguage: toLocaleSafe(item.sourceLanguage),
      sourceText: item.sourceText,
      translatedText: tr?.translatedText ?? item.sourceText,
      translated: tr?.translated ?? false,
      translatedSectionName: secTr?.translatedText ?? secLabel ?? null,
      sectionTranslated: secLabel ? (secTr?.translated ?? false) : undefined,
      instructions: item.instructions ?? null,
      translatedInstructions: item.instructions
        ? (instrTr?.translatedText ?? item.instructions)
        : null,
      prerequisites: item.prerequisites ?? null,
      translatedPrerequisites: item.prerequisites
        ? (prereqTr?.translatedText ?? item.prerequisites)
        : null,
      frequencyType: item.frequencyType,
      estimatedMinutes: item.estimatedMinutes,
      origin: item.origin,
      addonId: item.addonId,
      isCompleted: item.isCompleted,
      completedByUserId: item.completedByUserId,
      completedAt: item.completedAt?.toISOString() ?? null,
      sortOrder: item.sortOrder,
      version: item.version,
    };
  });

  const hydratedNotes: JobNoteDto[] = notes.map((note) => {
    const tr = trNotes.get(note.id);
    return {
      id: note.id,
      jobId: note.jobId,
      jobChecklistItemId: note.jobChecklistItemId,
      authorUserId: note.authorUserId,
      sourceLanguage: toLocaleSafe(note.sourceLanguage),
      originalText: note.originalText,
      translatedText: tr?.translatedText ?? note.originalText,
      translated: tr?.translated ?? false,
      createdAt: note.createdAt.toISOString(),
    };
  });

  const hydratedAddons: JobAddonDto[] = jobAddons.map((ja) => {
    const ad = addonById.get(ja.addonId);
    const nameTr = ad ? trAddonNames.get(ad.id) : undefined;
    const preTr = ad?.prerequisites
      ? trPrereqs.get(`${ad.sourceLanguage}::${ad.prerequisites}`)
      : undefined;
    return {
      id: ja.id,
      jobId: ja.jobId,
      addonId: ja.addonId,
      addonCode: ad?.code,
      addonName: ad?.name,
      translatedAddonName: nameTr?.translatedText ?? ad?.name,
      prerequisites: ad?.prerequisites ?? null,
      translatedPrerequisites: ad?.prerequisites
        ? (preTr?.translatedText ?? ad.prerequisites)
        : null,
      quantity: ja.quantity,
      status: ja.status,
      appliedPriceOre: ja.appliedPriceOre,
      appliedMinutes: ja.appliedMinutes,
    };
  });

  return { items: hydratedItems, notes: hydratedNotes, addons: hydratedAddons };
}
