import { and, asc, eq } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import {
  checklistTemplates,
  siteItemOverrides,
  templateItems,
  type OverrideType,
} from '../schema/checklist.js';

export interface CreateTemplateItemInput {
  templateId: string;
  itemKey: string;
  sourceLanguage: string;
  sourceText: string;
  sortOrder?: number;
}

export interface ReplaceTemplateItemInput {
  itemKey: string;
  sourceLanguage: string;
  sourceText: string;
  sortOrder?: number;
}

export interface CreateSiteOverrideInput {
  siteId: string;
  templateId: string;
  overrideType: OverrideType;
  targetTemplateItemId?: string | null;
  sourceLanguage?: string | null;
  sourceText?: string | null;
  sortOrder?: number;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
}

export function createTemplateRepo(db: ChecklistDb) {
  return {
    async upsertTemplate(tenantId: string, input: { jobTypeId: string; name: string }) {
      const [row] = await db
        .insert(checklistTemplates)
        .values({
          tenantId,
          jobTypeId: input.jobTypeId,
          name: input.name,
        })
        .onConflictDoUpdate({
          target: [checklistTemplates.tenantId, checklistTemplates.jobTypeId],
          set: { name: input.name, isActive: true, updatedAt: new Date() },
        })
        .returning();
      return row!;
    },

    async findTemplateByJobType(tenantId: string, jobTypeId: string) {
      const [row] = await db
        .select()
        .from(checklistTemplates)
        .where(
          and(
            eq(checklistTemplates.tenantId, tenantId),
            eq(checklistTemplates.jobTypeId, jobTypeId),
          ),
        )
        .limit(1);
      return row ?? null;
    },

    async findTemplateByJobTypeId(tenantId: string, jobTypeId: string) {
      return this.findTemplateByJobType(tenantId, jobTypeId);
    },

    async findTemplateById(tenantId: string, templateId: string) {
      const [row] = await db
        .select()
        .from(checklistTemplates)
        .where(
          and(eq(checklistTemplates.tenantId, tenantId), eq(checklistTemplates.id, templateId)),
        )
        .limit(1);
      return row ?? null;
    },

    async listTemplates(tenantId: string) {
      return db
        .select()
        .from(checklistTemplates)
        .where(eq(checklistTemplates.tenantId, tenantId))
        .orderBy(asc(checklistTemplates.name));
    },

    async addTemplateItem(tenantId: string, input: CreateTemplateItemInput) {
      const [row] = await db
        .insert(templateItems)
        .values({
          tenantId,
          templateId: input.templateId,
          itemKey: input.itemKey,
          sourceLanguage: input.sourceLanguage,
          sourceText: input.sourceText,
          sortOrder: input.sortOrder ?? 0,
        })
        .returning();
      return row!;
    },

    async listTemplateItems(tenantId: string, templateId: string, activeOnly = true) {
      const cond = activeOnly
        ? and(
            eq(templateItems.tenantId, tenantId),
            eq(templateItems.templateId, templateId),
            eq(templateItems.isActive, true),
          )
        : and(eq(templateItems.tenantId, tenantId), eq(templateItems.templateId, templateId));
      return db.select().from(templateItems).where(cond).orderBy(asc(templateItems.sortOrder));
    },

    async updateTemplateItem(
      tenantId: string,
      itemId: string,
      patch: Partial<{ sourceLanguage: string; sourceText: string; sortOrder: number; isActive: boolean }>,
    ) {
      const [row] = await db
        .update(templateItems)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(templateItems.tenantId, tenantId), eq(templateItems.id, itemId)))
        .returning();
      return row ?? null;
    },

    async replaceTemplateItems(
      tenantId: string,
      templateId: string,
      items: ReplaceTemplateItemInput[],
    ) {
      return db.transaction(async (tx) => {
        await tx
          .delete(templateItems)
          .where(
            and(eq(templateItems.tenantId, tenantId), eq(templateItems.templateId, templateId)),
          );
        if (items.length === 0) return [];
        return tx
          .insert(templateItems)
          .values(
            items.map((item, idx) => ({
              tenantId,
              templateId,
              itemKey: item.itemKey,
              sourceLanguage: item.sourceLanguage,
              sourceText: item.sourceText,
              sortOrder: item.sortOrder ?? idx,
            })),
          )
          .returning();
      });
    },

    async createSiteOverride(tenantId: string, input: CreateSiteOverrideInput) {
      const [row] = await db
        .insert(siteItemOverrides)
        .values({
          tenantId,
          siteId: input.siteId,
          templateId: input.templateId,
          overrideType: input.overrideType,
          targetTemplateItemId: input.targetTemplateItemId ?? null,
          sourceLanguage: input.sourceLanguage ?? null,
          sourceText: input.sourceText ?? null,
          sortOrder: input.sortOrder ?? 0,
          cadenceInterval: input.cadenceInterval ?? null,
          cadenceOffset: input.cadenceOffset ?? null,
        })
        .returning();
      return row!;
    },

    async listSiteOverrides(
      tenantId: string,
      siteId: string,
      templateId: string,
      activeOnly = true,
    ) {
      const cond = activeOnly
        ? and(
            eq(siteItemOverrides.tenantId, tenantId),
            eq(siteItemOverrides.siteId, siteId),
            eq(siteItemOverrides.templateId, templateId),
            eq(siteItemOverrides.isActive, true),
          )
        : and(
            eq(siteItemOverrides.tenantId, tenantId),
            eq(siteItemOverrides.siteId, siteId),
            eq(siteItemOverrides.templateId, templateId),
          );
      return db
        .select()
        .from(siteItemOverrides)
        .where(cond)
        .orderBy(asc(siteItemOverrides.sortOrder));
    },

    async deactivateSiteOverride(tenantId: string, overrideId: string) {
      const [row] = await db
        .update(siteItemOverrides)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(siteItemOverrides.tenantId, tenantId), eq(siteItemOverrides.id, overrideId)))
        .returning();
      return row ?? null;
    },
  };
}

export type TemplateRepo = ReturnType<typeof createTemplateRepo>;
