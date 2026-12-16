import { and, asc, eq } from 'drizzle-orm';
import type { CalendarUnit, FrequencyType } from '@checklist/shared';
import type { ChecklistDb } from '../client.js';
import { templateItems } from '../schema/checklist.js';

export interface CreateTemplateItemInput {
  templateId: string;
  itemKey: string;
  sectionName?: string | null;
  sourceLanguage: string;
  sourceText: string;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  calendarUnit?: CalendarUnit | null;
  estimatedMinutes?: number;
  sortOrder?: number;
}

export interface ReplaceTemplateItemInput {
  itemKey: string;
  sectionName?: string | null;
  sourceLanguage: string;
  sourceText: string;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  calendarUnit?: CalendarUnit | null;
  estimatedMinutes?: number;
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
          instructions: input.instructions ?? null,
          prerequisites: input.prerequisites ?? null,
          frequencyType: input.frequencyType ?? 'every_visit',
          cadenceInterval: input.cadenceInterval ?? null,
          cadenceOffset: input.cadenceOffset ?? null,
          calendarUnit: input.calendarUnit ?? null,
          estimatedMinutes: input.estimatedMinutes ?? 0,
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
        instructions: string | null;
        prerequisites: string | null;
        frequencyType: FrequencyType;
        cadenceInterval: number | null;
        cadenceOffset: number | null;
        calendarUnit: CalendarUnit | null;
        estimatedMinutes: number;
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
              instructions: item.instructions ?? null,
              prerequisites: item.prerequisites ?? null,
              frequencyType: item.frequencyType ?? 'every_visit',
              cadenceInterval: item.cadenceInterval ?? null,
              cadenceOffset: item.cadenceOffset ?? null,
              calendarUnit: item.calendarUnit ?? null,
              estimatedMinutes: item.estimatedMinutes ?? 0,
              sortOrder: item.sortOrder ?? idx,
            })),
          )
          .returning();
      });
    },
  };
}
