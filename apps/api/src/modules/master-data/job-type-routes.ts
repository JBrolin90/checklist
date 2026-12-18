import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createJobTypeRequestSchema, updateJobTypeRequestSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { resolveViewerLanguage } from '../translations/service.js';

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
    const items = await ctx.repos.master.listJobTypes(actor.tenantId);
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
      const jobType = await ctx.repos.master.createJobType(actor.tenantId, {
        code: body.code,
        name: body.name,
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
      const updated = await ctx.repos.master.updateJobType(actor.tenantId, jobTypeId, body);
      if (!updated) throw notFound('Job type not found');
      return { jobType: updated };
    },
  );
}
