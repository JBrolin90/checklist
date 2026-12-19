import { and, eq } from 'drizzle-orm';
import type { ChecklistDb } from './client.js';
import { createCatalogRepo } from './repos/catalog-repo.js';
import { createMasterDataRepo } from './repos/master-data-repo.js';
import { createTemplateRepo } from './repos/template-repo.js';
import { checklistTemplates } from './schema/checklist.js';
import { SWEDISH_ADDONS, SWEDISH_JOB_TYPES } from './swedish-catalog-data.js';
import { SWEDISH_ROOM_BLOCKS } from './swedish-catalog-rooms.js';
import { SWEDISH_TEMPLATES } from './swedish-catalog-templates.js';
import { seedSwedishCatalogTranslations } from './swedish-catalog-translations.js';

export interface SeedCatalogSummary {
  dryRun: boolean;
  jobTypesCreated: number;
  jobTypesExisting: number;
  roomBlocksCreated: number;
  roomBlocksExisting: number;
  addonsCreated: number;
  addonsExisting: number;
  templatesCreated: number;
  templatesExisting: number;
  translationsSeeded: number;
}

/**
 * Idempotently seeds Swedish cleaning job types, room/zone blocks, add-on packages,
 * and layered starter templates for a tenant. Safe to run multiple times without duplicates.
 */
export async function seedSwedishCatalog(
  db: ChecklistDb,
  tenantId: string,
  options: { dryRun?: boolean } = {},
): Promise<SeedCatalogSummary> {
  const dryRun = options.dryRun ?? false;
  const master = createMasterDataRepo(db);
  const catalog = createCatalogRepo(db);
  const tplRepo = createTemplateRepo(db);

  const summary: SeedCatalogSummary = {
    dryRun,
    jobTypesCreated: 0,
    jobTypesExisting: 0,
    roomBlocksCreated: 0,
    roomBlocksExisting: 0,
    addonsCreated: 0,
    addonsExisting: 0,
    templatesCreated: 0,
    templatesExisting: 0,
    translationsSeeded: 0,
  };

  const jobTypeIdByCode = new Map<string, string>();
  for (const jt of SWEDISH_JOB_TYPES) {
    const existing = await master.findJobTypeByCode(tenantId, jt.code);
    if (existing) {
      summary.jobTypesExisting += 1;
      jobTypeIdByCode.set(jt.code, existing.id);
      if (!dryRun && existing.defaultHourlyRateOre == null && existing.defaultPerSqmRateOre == null) {
        await master.updateJobType(tenantId, existing.id, {
          pricingMode: jt.pricingMode,
          defaultHourlyRateOre: jt.defaultHourlyRateOre,
          defaultPerSqmRateOre: jt.defaultPerSqmRateOre,
          defaultIsRutEligible: jt.defaultIsRutEligible,
          vatRateBps: jt.vatRateBps,
        });
      }
    } else {
      summary.jobTypesCreated += 1;
      if (!dryRun) {
        const created = await master.createJobType(tenantId, {
          code: jt.code,
          name: jt.name,
          description: jt.description,
          category: jt.category,
          aliases: jt.aliases ?? [],
          sourceLanguage: 'sv',
          pricingMode: jt.pricingMode,
          defaultHourlyRateOre: jt.defaultHourlyRateOre,
          defaultPerSqmRateOre: jt.defaultPerSqmRateOre,
          defaultIsRutEligible: jt.defaultIsRutEligible,
          vatRateBps: jt.vatRateBps,
        });
        jobTypeIdByCode.set(jt.code, created.id);
      }
    }
  }

  // Second pass: wire parentJobTypeId for inherited Job Types
  if (!dryRun) {
    for (const jt of SWEDISH_JOB_TYPES) {
      if (!jt.parentJobTypeCode) continue;
      const childId = jobTypeIdByCode.get(jt.code);
      const parentId = jobTypeIdByCode.get(jt.parentJobTypeCode);
      if (!childId || !parentId) continue;
      await master.updateJobType(tenantId, childId, { parentJobTypeId: parentId });
    }
  }

  const blockIdByCode = new Map<string, string>();
  for (const rb of SWEDISH_ROOM_BLOCKS) {
    const existing = await catalog.findRoomBlockByCode(tenantId, rb.code);
    if (existing) {
      summary.roomBlocksExisting += 1;
      blockIdByCode.set(rb.code, existing.id);
    } else {
      summary.roomBlocksCreated += 1;
      if (!dryRun) {
        const created = await catalog.createRoomBlock(tenantId, {
          code: rb.code,
          name: rb.name,
          sourceLanguage: 'sv',
          category: rb.category,
          instructions: rb.instructions ?? null,
          prerequisites: rb.prerequisites ?? null,
          baseMinutes: rb.baseMinutes,
          sortOrder: rb.sortOrder,
        });
        blockIdByCode.set(rb.code, created.id);
        for (const item of rb.items) {
          await catalog.addRoomBlockItem(tenantId, {
            roomBlockId: created.id,
            itemKey: item.itemKey,
            sourceLanguage: 'sv',
            sourceText: item.sourceText,
            instructions: item.instructions ?? null,
            prerequisites: item.prerequisites ?? null,
            frequencyType: item.frequencyType,
            cadenceInterval: item.cadenceInterval ?? null,
            cadenceOffset: item.cadenceOffset ?? null,
            calendarUnit: item.calendarUnit ?? null,
            estimatedMinutes: item.estimatedMinutes,
            sortOrder: item.sortOrder,
          });
        }
      }
    }
  }

  // Second pass: wire parentRoomBlockId for inherited Room Types
  if (!dryRun) {
    for (const rb of SWEDISH_ROOM_BLOCKS) {
      if (!rb.parentRoomBlockCode) continue;
      const childId = blockIdByCode.get(rb.code);
      const parentId = blockIdByCode.get(rb.parentRoomBlockCode);
      if (!childId || !parentId) continue;
      await catalog.updateRoomBlock(tenantId, childId, { parentRoomBlockId: parentId });
    }
  }

  for (const addon of SWEDISH_ADDONS) {
    const existing = await catalog.findAddonByCode(tenantId, addon.code);
    const roomBlockIds = (addon.applicableRoomBlockCodes ?? [])
      .map((code) => blockIdByCode.get(code))
      .filter((id): id is string => Boolean(id));
    if (existing) {
      summary.addonsExisting += 1;
      if (!dryRun && roomBlockIds.length > 0) {
        const currentLinks = await catalog.listAddonRoomBlocks(tenantId, [existing.id]);
        if (currentLinks.length === 0) {
          await catalog.setAddonRoomBlocks(tenantId, existing.id, roomBlockIds);
        }
      }
    } else {
      summary.addonsCreated += 1;
      if (!dryRun) {
        const created = await catalog.createAddon(tenantId, {
          code: addon.code,
          name: addon.name,
          sourceLanguage: 'sv',
          description: addon.description,
          instructions: addon.instructions ?? null,
          prerequisites: addon.prerequisites ?? null,
          estimatedMinutes: addon.estimatedMinutes,
          pricingMode: addon.pricingMode,
          defaultPriceOre: addon.defaultPriceOre,
          unitLabel: addon.unitLabel ?? null,
          isRutEligible: addon.isRutEligible,
          customerBookable: addon.customerBookable,
        });
        if (roomBlockIds.length > 0) {
          await catalog.setAddonRoomBlocks(tenantId, created.id, roomBlockIds);
        }
      }
    }
  }

  const templateIdByName = new Map<string, string>();
  const existingTemplates = await tplRepo.listTemplates(tenantId);
  for (const t of existingTemplates) templateIdByName.set(t.name, t.id);

  for (const tpl of SWEDISH_TEMPLATES) {
    if (templateIdByName.has(tpl.name)) {
      summary.templatesExisting += 1;
      continue;
    }
    summary.templatesCreated += 1;
    if (dryRun) continue;

    const jobTypeId = tpl.jobTypeCode ? jobTypeIdByCode.get(tpl.jobTypeCode) : undefined;
    const parentId = tpl.parentTemplateName ? (templateIdByName.get(tpl.parentTemplateName) ?? null) : null;
    const created = await tplRepo.createTemplate(tenantId, {
      name: tpl.name,
      description: tpl.description,
      category: tpl.category,
      parentTemplateId: parentId,
      defaultSourceLanguage: 'sv',
      jobTypeLinks: jobTypeId ? [{ jobTypeId, isDefault: tpl.isDefaultForJobType }] : [],
    });
    templateIdByName.set(tpl.name, created.id);

    const blocksToAttach = tpl.blockCodes
      .map((bc) => ({
        roomBlockId: blockIdByCode.get(bc.code),
        defaultQuantity: bc.defaultQuantity,
        sortOrder: bc.sortOrder,
      }))
      .filter((b): b is { roomBlockId: string; defaultQuantity: number; sortOrder: number } =>
        Boolean(b.roomBlockId),
      );
    if (blocksToAttach.length > 0) {
      await catalog.setTemplateBlocks(tenantId, created.id, blocksToAttach);
    }

    for (const item of tpl.directItems) {
      await tplRepo.addTemplateItem(tenantId, {
        templateId: created.id,
        itemKey: item.itemKey,
        sectionName: item.sectionName,
        sourceLanguage: 'sv',
        sourceText: item.sourceText,
        instructions: item.instructions ?? null,
        prerequisites: item.prerequisites ?? null,
        frequencyType: item.frequencyType,
        cadenceInterval: item.cadenceInterval ?? null,
        calendarUnit: item.calendarUnit ?? null,
        estimatedMinutes: item.estimatedMinutes,
        sortOrder: item.sortOrder,
      });
    }
  }

  if (!dryRun) {
    // Ensure parent links exist even if templates were partially present
    for (const tpl of SWEDISH_TEMPLATES) {
      if (!tpl.parentTemplateName) continue;
      const childId = templateIdByName.get(tpl.name);
      const parentId = templateIdByName.get(tpl.parentTemplateName);
      if (childId && parentId) {
        await db
          .update(checklistTemplates)
          .set({ parentTemplateId: parentId })
          .where(and(eq(checklistTemplates.tenantId, tenantId), eq(checklistTemplates.id, childId)));
      }
    }
    summary.translationsSeeded = await seedSwedishCatalogTranslations(db, tenantId);
  }

  return summary;
}
