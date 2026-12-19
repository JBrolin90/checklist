import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { checklistTemplates, templateBlocks, type UpsertTranslationInput } from '@checklist/db';
import { hashSourceText } from '@checklist/llm';
import type { SupportedLocale } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

export interface CanonicalTemplateTexts {
  defaultSourceLanguage: string;
  name: string;
  description: string | null;
}

export function buildTemplateManualTranslations(
  existing: CanonicalTemplateTexts,
  editingLanguage: SupportedLocale,
  edited: { name?: string; description?: string | null },
): UpsertTranslationInput[] {
  const entries: UpsertTranslationInput[] = [];
  const srcLang = existing.defaultSourceLanguage || 'sv';
  if (edited.name && edited.name.trim().length > 0) {
    entries.push({
      contextType: 'checklist_section',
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

export async function getActiveTemplateBlockCounts(
  ctx: ApiContext,
  tenantId: string,
): Promise<Map<string, number>> {
  const rows = await ctx.db
    .select({ templateId: templateBlocks.templateId, isActive: templateBlocks.isActive })
    .from(templateBlocks)
    .where(eq(templateBlocks.tenantId, tenantId));
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.isActive) continue;
    counts.set(row.templateId, (counts.get(row.templateId) ?? 0) + 1);
  }
  return counts;
}

export async function hydrateTemplateTranslations<
  T extends { id: string; name: string; description: string | null; defaultSourceLanguage: string },
>(
  ctx: ApiContext,
  tenantId: string,
  viewerLang: SupportedLocale,
  templates: T[],
): Promise<Array<T & { translatedName: string; translatedDescription: string | null }>> {
  if (templates.length === 0) return [];
  const [trNames, trDescs] = await Promise.all([
    ctx.translationOrchestrator.translateEntries(
      tenantId,
      'checklist_section',
      viewerLang,
      templates.map((tpl) => ({
        key: tpl.id,
        sourceLanguage: tpl.defaultSourceLanguage || 'sv',
        sourceText: tpl.name,
      })),
    ),
    ctx.translationOrchestrator.translateEntries(
      tenantId,
      'checklist_instruction',
      viewerLang,
      templates
        .filter((tpl) => tpl.description)
        .map((tpl) => ({
          key: tpl.id,
          sourceLanguage: tpl.defaultSourceLanguage || 'sv',
          sourceText: tpl.description!,
        })),
    ),
  ]);
  return templates.map((tpl) => ({
    ...tpl,
    translatedName: trNames.get(tpl.id)?.translatedText ?? tpl.name,
    translatedDescription: tpl.description
      ? (trDescs.get(tpl.id)?.translatedText ?? tpl.description)
      : null,
  }));
}

export async function registerDeleteTemplateRoute(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.delete(
    '/api/v1/templates/:templateId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { templateId } = request.params as { templateId: string };
      assertUuid(templateId, 'templateId');

      const [updated] = await ctx.db
        .update(checklistTemplates)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(checklistTemplates.tenantId, actor.tenantId), eq(checklistTemplates.id, templateId)))
        .returning();
      if (!updated) throw notFound('Template not found');

      return { deleted: true, templateId };
    },
  );
}
