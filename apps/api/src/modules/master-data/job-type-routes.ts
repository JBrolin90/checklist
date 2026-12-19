import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createJobTypeRequestSchema, updateJobTypeRequestSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { resolveViewerLanguage } from '../translations/service.js';
import {
  assertValidJobTypeParent,
  buildJobTypeManualTranslations,
  getActiveJobTypeTemplateCounts,
  normalizeAliases,
  registerDeleteJobTypeRoute,
} from './job-type-edit.js';

const jobTypeListQuerySchema = z.object({
  lang: z.string().optional(),
  locale: z.string().optional(),
});

export async function registerJobTypeRoutes(app: FastifyInstance, ctx: ApiContext): Promise<void> {
  app.get('/api/v1/job-types', async (request) => {
    const actor = getAuthUser(request);
    const query = parseOrThrow(jobTypeListQuerySchema, request.query ?? {});
    const viewerLang = resolveViewerLanguage(
      query.lang ?? query.locale,
      actor.preferredLanguage,
      request.headers['accept-language'],
    );
    const [items, tplCounts] = await Promise.all([
      ctx.repos.master.listJobTypes(actor.tenantId),
      getActiveJobTypeTemplateCounts(ctx, actor.tenantId),
    ]);
    const [translated, trDescriptions] = await Promise.all([
      ctx.translationOrchestrator.translateJobTypes(actor.tenantId, items, viewerLang),
      ctx.translationOrchestrator.translateEntries(
        actor.tenantId,
        'checklist_instruction',
        viewerLang,
        items
          .filter((jt) => jt.description)
          .map((jt) => ({
            key: jt.id,
            sourceLanguage: jt.sourceLanguage,
            sourceText: jt.description!,
          })),
      ),
    ]);
    return {
      viewerLanguage: viewerLang,
      jobTypes: translated.map((jt) => ({
        ...jt,
        linkedTemplateCount: tplCounts.get(jt.id) ?? 0,
        translatedDescription: jt.description
          ? (trDescriptions.get(jt.id)?.translatedText ?? jt.description)
          : null,
      })),
    };
  });

  app.post(
    '/api/v1/job-types',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createJobTypeRequestSchema, request.body);
      await assertValidJobTypeParent(ctx, actor.tenantId, null, body.parentJobTypeId);
      const jobType = await ctx.repos.master.createJobType(actor.tenantId, {
        code: body.code,
        name: body.name,
        parentJobTypeId: body.parentJobTypeId ?? null,
        aliases: normalizeAliases(body.aliases),
        sourceLanguage: body.sourceLanguage,
        description: body.description ?? null,
        pricingMode: body.pricingMode,
        defaultHourlyRateOre: body.defaultHourlyRateOre ?? null,
        defaultPerSqmRateOre: body.defaultPerSqmRateOre ?? null,
        defaultIsRutEligible: body.defaultIsRutEligible,
        vatRateBps: body.vatRateBps,
        category: body.category ?? null,
      });
      return reply.status(201).send({ jobType });
    },
  );

  app.patch(
    '/api/v1/job-types/:jobTypeId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { jobTypeId } = request.params as { jobTypeId: string };
      assertUuid(jobTypeId, 'jobTypeId');
      const body = parseOrThrow(updateJobTypeRequestSchema, request.body);

      const existing = await ctx.repos.master.findJobTypeById(actor.tenantId, jobTypeId);
      if (!existing) throw notFound('Job type not found');

      if (body.parentJobTypeId !== undefined) {
        await assertValidJobTypeParent(ctx, actor.tenantId, jobTypeId, body.parentJobTypeId);
      }

      const srcLang = existing.sourceLanguage || 'sv';
      const isNonSourceEdit =
        body.editingLanguage !== undefined && body.editingLanguage !== srcLang;

      if (isNonSourceEdit && body.editingLanguage) {
        const manualEntries = buildJobTypeManualTranslations(existing, body.editingLanguage, {
          name: body.name,
          description: body.description,
        });
        if (manualEntries.length > 0) {
          await ctx.repos.translation.upsertBatch(actor.tenantId, manualEntries);
        }
      }

      const patch: Parameters<typeof ctx.repos.master.updateJobType>[2] = {
        ...(!isNonSourceEdit && body.name !== undefined ? { name: body.name } : {}),
        ...(!isNonSourceEdit && body.description !== undefined
          ? { description: body.description }
          : {}),
        ...(body.sourceLanguage !== undefined ? { sourceLanguage: body.sourceLanguage } : {}),
        ...(body.parentJobTypeId !== undefined ? { parentJobTypeId: body.parentJobTypeId } : {}),
        ...(body.aliases !== undefined ? { aliases: normalizeAliases(body.aliases) } : {}),
        ...(body.pricingMode !== undefined ? { pricingMode: body.pricingMode } : {}),
        ...(body.defaultHourlyRateOre !== undefined
          ? { defaultHourlyRateOre: body.defaultHourlyRateOre }
          : {}),
        ...(body.defaultPerSqmRateOre !== undefined
          ? { defaultPerSqmRateOre: body.defaultPerSqmRateOre }
          : {}),
        ...(body.defaultIsRutEligible !== undefined
          ? { defaultIsRutEligible: body.defaultIsRutEligible }
          : {}),
        ...(body.vatRateBps !== undefined ? { vatRateBps: body.vatRateBps } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      };

      const updated =
        Object.keys(patch).length > 0
          ? await ctx.repos.master.updateJobType(actor.tenantId, jobTypeId, patch)
          : existing;
      return { jobType: updated ?? existing };
    },
  );

  await registerDeleteJobTypeRoute(app, ctx);
}
