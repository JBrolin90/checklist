import { and, asc, desc, eq } from 'drizzle-orm';
import type { RoomCategory } from '@checklist/shared';
import type { ChecklistDb } from '../client.js';
import { checklistTemplates, templateJobTypes } from '../schema/checklist.js';
import { createSiteOverrideRepo } from './site-override-repo.js';
import { createTemplateItemRepo } from './template-item-repo.js';

export type { CreateSiteOverrideInput, UpdateSiteOverrideInput } from './site-override-repo.js';
export type { CreateTemplateItemInput, ReplaceTemplateItemInput } from './template-item-repo.js';

export interface TemplateJobTypeLinkRecord {
  jobTypeId: string;
  isDefault: boolean;
}

export interface CreateTemplateInput {
  name: string;
  description?: string | null;
  category?: RoomCategory | null;
  parentTemplateId?: string | null;
  defaultSourceLanguage?: string;
  jobTypeLinks?: TemplateJobTypeLinkRecord[];
}

type DbExecutor = Parameters<Parameters<ChecklistDb['transaction']>[0]>[0] | ChecklistDb;

function deduplicateLinks(links: readonly TemplateJobTypeLinkRecord[]): TemplateJobTypeLinkRecord[] {
  const map = new Map<string, boolean>();
  for (const link of links) {
    const prev = map.get(link.jobTypeId) ?? false;
    map.set(link.jobTypeId, prev || link.isDefault);
  }
  return Array.from(map.entries()).map(([jobTypeId, isDefault]) => ({ jobTypeId, isDefault }));
}

async function applyTemplateJobTypeLinks(
  tx: DbExecutor,
  tenantId: string,
  templateId: string,
  links: readonly TemplateJobTypeLinkRecord[],
) {
  const deduped = deduplicateLinks(links);
  await tx
    .delete(templateJobTypes)
    .where(and(eq(templateJobTypes.tenantId, tenantId), eq(templateJobTypes.templateId, templateId)));

  for (const link of deduped) {
    if (link.isDefault) {
      await tx
        .update(templateJobTypes)
        .set({ isDefault: false })
        .where(
          and(
            eq(templateJobTypes.tenantId, tenantId),
            eq(templateJobTypes.jobTypeId, link.jobTypeId),
            eq(templateJobTypes.isDefault, true),
          ),
        );
    }
  }

  const inserted =
    deduped.length === 0
      ? []
      : await tx
          .insert(templateJobTypes)
          .values(
            deduped.map((link) => ({
              tenantId,
              templateId,
              jobTypeId: link.jobTypeId,
              isDefault: link.isDefault,
            })),
          )
          .returning();

  await tx
    .update(checklistTemplates)
    .set({ jobTypeId: deduped[0]?.jobTypeId ?? null, updatedAt: new Date() })
    .where(and(eq(checklistTemplates.tenantId, tenantId), eq(checklistTemplates.id, templateId)));

  return inserted;
}

export function createTemplateRepo(db: ChecklistDb) {
  return {
    async createTemplate(tenantId: string, input: CreateTemplateInput) {
      return db.transaction(async (tx) => {
        const links = deduplicateLinks(input.jobTypeLinks ?? []);
        const [row] = await tx
          .insert(checklistTemplates)
          .values({
            tenantId,
            jobTypeId: links[0]?.jobTypeId ?? null,
            parentTemplateId: input.parentTemplateId ?? null,
            name: input.name,
            description: input.description ?? null,
            category: input.category ?? null,
            defaultSourceLanguage: input.defaultSourceLanguage ?? 'sv',
          })
          .returning();
        if (links.length > 0) {
          await applyTemplateJobTypeLinks(tx, tenantId, row!.id, links);
        }
        return row!;
      });
    },

    async updateTemplate(
      tenantId: string,
      templateId: string,
      patch: Partial<{
        name: string;
        description: string | null;
        category: RoomCategory | null;
        parentTemplateId: string | null;
        defaultSourceLanguage: string;
        isActive: boolean;
        jobTypeId: string | null;
      }>,
    ) {
      const [row] = await db
        .update(checklistTemplates)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(checklistTemplates.tenantId, tenantId), eq(checklistTemplates.id, templateId)))
        .returning();
      return row ?? null;
    },

    async setTemplateJobTypes(
      tenantId: string,
      templateId: string,
      links: TemplateJobTypeLinkRecord[],
    ) {
      return db.transaction((tx) => applyTemplateJobTypeLinks(tx, tenantId, templateId, links));
    },

    async listTemplateJobTypes(tenantId: string, templateId?: string) {
      const cond = templateId
        ? and(eq(templateJobTypes.tenantId, tenantId), eq(templateJobTypes.templateId, templateId))
        : eq(templateJobTypes.tenantId, tenantId);
      return db.select().from(templateJobTypes).where(cond);
    },

    async findDefaultTemplateByJobType(tenantId: string, jobTypeId: string) {
      const [row] = await db
        .select({ template: checklistTemplates })
        .from(templateJobTypes)
        .innerJoin(checklistTemplates, eq(checklistTemplates.id, templateJobTypes.templateId))
        .where(
          and(
            eq(templateJobTypes.tenantId, tenantId),
            eq(templateJobTypes.jobTypeId, jobTypeId),
            eq(templateJobTypes.isDefault, true),
            eq(checklistTemplates.isActive, true),
          ),
        )
        .limit(1);
      return row?.template ?? null;
    },

    async findTemplateByJobType(tenantId: string, jobTypeId: string) {
      const rows = await db
        .select({ template: checklistTemplates })
        .from(templateJobTypes)
        .innerJoin(checklistTemplates, eq(checklistTemplates.id, templateJobTypes.templateId))
        .where(
          and(
            eq(templateJobTypes.tenantId, tenantId),
            eq(templateJobTypes.jobTypeId, jobTypeId),
            eq(checklistTemplates.isActive, true),
          ),
        )
        .orderBy(desc(templateJobTypes.isDefault), asc(checklistTemplates.createdAt))
        .limit(1);
      if (rows[0]?.template) return rows[0].template;

      const [legacy] = await db
        .select()
        .from(checklistTemplates)
        .where(
          and(eq(checklistTemplates.tenantId, tenantId), eq(checklistTemplates.jobTypeId, jobTypeId)),
        )
        .limit(1);
      return legacy ?? null;
    },

    async findTemplateByJobTypeId(tenantId: string, jobTypeId: string) {
      return this.findTemplateByJobType(tenantId, jobTypeId);
    },

    async upsertTemplate(
      tenantId: string,
      input: { jobTypeId: string; name: string; description?: string | null; defaultSourceLanguage?: string },
    ) {
      const existing =
        (await this.findDefaultTemplateByJobType(tenantId, input.jobTypeId)) ??
        (await this.findTemplateByJobType(tenantId, input.jobTypeId));
      if (existing) {
        const updated = await this.updateTemplate(tenantId, existing.id, {
          name: input.name,
          isActive: true,
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.defaultSourceLanguage !== undefined
            ? { defaultSourceLanguage: input.defaultSourceLanguage }
            : {}),
        });
        return updated!;
      }
      return this.createTemplate(tenantId, {
        name: input.name,
        description: input.description,
        defaultSourceLanguage: input.defaultSourceLanguage,
        jobTypeLinks: [{ jobTypeId: input.jobTypeId, isDefault: true }],
      });
    },

    async findTemplateById(tenantId: string, templateId: string) {
      const [row] = await db
        .select()
        .from(checklistTemplates)
        .where(and(eq(checklistTemplates.tenantId, tenantId), eq(checklistTemplates.id, templateId)))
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

    ...createTemplateItemRepo(db),
    ...createSiteOverrideRepo(db),
  };
}

export type TemplateRepo = ReturnType<typeof createTemplateRepo>;
