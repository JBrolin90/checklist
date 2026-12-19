import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import {
  checklistTemplates,
  jobTypes,
  templateJobTypes,
  type UpsertTranslationInput,
} from '@checklist/db';
import { hashSourceText } from '@checklist/llm';
import type { SupportedLocale } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, badRequest, notFound } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

export function normalizeAliases(aliases: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of aliases) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase('sv');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export async function assertValidJobTypeParent(
  ctx: ApiContext,
  tenantId: string,
  jobTypeId: string | null,
  parentJobTypeId: string | null | undefined,
): Promise<void> {
  if (!parentJobTypeId) return;
  if (jobTypeId && parentJobTypeId === jobTypeId) {
    throw badRequest('A job type cannot inherit from itself');
  }
  const all = await ctx.db
    .select({ id: jobTypes.id, parentJobTypeId: jobTypes.parentJobTypeId })
    .from(jobTypes)
    .where(eq(jobTypes.tenantId, tenantId));
  const parentById = new Map(all.map((r) => [r.id, r.parentJobTypeId]));
  if (!parentById.has(parentJobTypeId)) {
    throw notFound('Parent job type not found');
  }
  if (!jobTypeId) return;

  let cursor: string | null | undefined = parentJobTypeId;
  const visited = new Set<string>();
  while (cursor) {
    if (cursor === jobTypeId) {
      throw badRequest('Job type inheritance cannot contain a cycle');
    }
    if (visited.has(cursor)) break;
    visited.add(cursor);
    cursor = parentById.get(cursor);
  }
}

export function buildJobTypeManualTranslations(
  existing: { sourceLanguage: string; name: string; description: string | null },
  editingLanguage: SupportedLocale,
  edited: { name?: string; description?: string | null },
): UpsertTranslationInput[] {
  const entries: UpsertTranslationInput[] = [];
  const srcLang = existing.sourceLanguage || 'sv';
  if (edited.name && edited.name.trim().length > 0) {
    entries.push({
      contextType: 'job_type',
      sourceLanguage: srcLang,
      targetLanguage: editingLanguage,
      sourceTextSha256: hashSourceText(existing.name),
      sourceText: existing.name,
      translatedText: edited.name.trim(),
      modelName: 'manual-edit',
      source: 'manual',
    });
  }
  if (existing.description && edited.description && edited.description.trim().length > 0) {
    entries.push({
      contextType: 'checklist_instruction',
      sourceLanguage: srcLang,
      targetLanguage: editingLanguage,
      sourceTextSha256: hashSourceText(existing.description),
      sourceText: existing.description,
      translatedText: edited.description.trim(),
      modelName: 'manual-edit',
      source: 'manual',
    });
  }
  return entries;
}

export async function getActiveJobTypeTemplateCounts(
  ctx: ApiContext,
  tenantId: string,
): Promise<Map<string, number>> {
  const rows = await ctx.db
    .select({
      jobTypeId: templateJobTypes.jobTypeId,
      tplActive: checklistTemplates.isActive,
    })
    .from(templateJobTypes)
    .innerJoin(checklistTemplates, eq(templateJobTypes.templateId, checklistTemplates.id))
    .where(eq(templateJobTypes.tenantId, tenantId));

  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.tplActive) continue;
    counts.set(row.jobTypeId, (counts.get(row.jobTypeId) ?? 0) + 1);
  }
  return counts;
}

export async function registerDeleteJobTypeRoute(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.delete(
    '/api/v1/job-types/:jobTypeId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { jobTypeId } = request.params as { jobTypeId: string };
      assertUuid(jobTypeId, 'jobTypeId');

      const [updated] = await ctx.db
        .update(jobTypes)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(jobTypes.tenantId, actor.tenantId), eq(jobTypes.id, jobTypeId)))
        .returning();
      if (!updated) throw notFound('Job type not found');
      return { deleted: true, jobTypeId };
    },
  );
}
