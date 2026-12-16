import { and, asc, eq } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import { templateItems } from '../schema/checklist.js';

export interface CreateTemplateItemInput {
  templateId: string;
  itemKey: string;
  sectionName?: string | null;
  sourceLanguage: string;
  sourceText: string;
  sortOrder?: number;
}

export interface ReplaceTemplateItemInput {
  itemKey: string;
  sectionName?: string | null;
  sourceLanguage: string;
  sourceText: string;
  sortOrder?: number;
}

export function createTemplateItemRepo(db: ChecklistDb) {
  return {
    async addTemplateItem(tenantId: string, input: CreateTemplateItemInput) {
      const [row] = await db
        .insert(templateItems)
        .values({
          tenantId,
          templateId: input.templateId,
          itemKey: input.itemKey,
          sectionName: input.sectionName ?? null,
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

    async listAllTemplateItems(tenantId: string) {
      return db
        .select({ templateId: templateItems.templateId, id: templateItems.id })
        .from(templateItems)
        .where(and(eq(templateItems.tenantId, tenantId), eq(templateItems.isActive, true)));
    },

    async updateTemplateItem(
      tenantId: string,
      itemId: string,
      patch: Partial<{
        sectionName: string | null;
        sourceLanguage: string;
        sourceText: string;
        sortOrder: number;
        isActive: boolean;
      }>,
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
          .where(and(eq(templateItems.tenantId, tenantId), eq(templateItems.templateId, templateId)));
        if (items.length === 0) return [];
        return tx
          .insert(templateItems)
          .values(
            items.map((item, idx) => ({
              tenantId,
              templateId,
              itemKey: item.itemKey,
              sectionName: item.sectionName ?? null,
              sourceLanguage: item.sourceLanguage,
              sourceText: item.sourceText,
              sortOrder: item.sortOrder ?? idx,
            })),
          )
          .returning();
      });
    },
  };
}
