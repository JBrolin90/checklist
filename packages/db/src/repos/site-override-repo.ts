import { and, asc, eq } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import { siteItemOverrides, type OverrideType } from '../schema/checklist.js';

export interface CreateSiteOverrideInput {
  siteId: string;
  templateId: string;
  overrideType: OverrideType;
  targetTemplateItemId?: string | null;
  sectionName?: string | null;
  sourceLanguage?: string | null;
  sourceText?: string | null;
  sortOrder?: number;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
}

export interface UpdateSiteOverrideInput {
  sectionName?: string | null;
  sourceLanguage?: string;
  sourceText?: string;
  sortOrder?: number;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  isActive?: boolean;
}

export function createSiteOverrideRepo(db: ChecklistDb) {
  return {
    async createSiteOverride(tenantId: string, input: CreateSiteOverrideInput) {
      const [row] = await db
        .insert(siteItemOverrides)
        .values({
          tenantId,
          siteId: input.siteId,
          templateId: input.templateId,
          overrideType: input.overrideType,
          targetTemplateItemId: input.targetTemplateItemId ?? null,
          sectionName: input.sectionName ?? null,
          sourceLanguage: input.sourceLanguage ?? null,
          sourceText: input.sourceText ?? null,
          sortOrder: input.sortOrder ?? 0,
          cadenceInterval: input.cadenceInterval ?? null,
          cadenceOffset: input.cadenceOffset ?? null,
        })
        .returning();
      return row!;
    },

    async findSiteOverrideById(tenantId: string, overrideId: string) {
      const [row] = await db
        .select()
        .from(siteItemOverrides)
        .where(and(eq(siteItemOverrides.tenantId, tenantId), eq(siteItemOverrides.id, overrideId)))
        .limit(1);
      return row ?? null;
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

    async updateSiteOverride(
      tenantId: string,
      overrideId: string,
      patch: UpdateSiteOverrideInput,
    ) {
      const [row] = await db
        .update(siteItemOverrides)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(siteItemOverrides.tenantId, tenantId), eq(siteItemOverrides.id, overrideId)))
        .returning();
      return row ?? null;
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
