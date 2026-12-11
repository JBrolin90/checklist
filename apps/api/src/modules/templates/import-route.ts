import type { FastifyInstance } from 'fastify';
import { templateImportRequestSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

export async function registerTemplateImportRoute(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.post(
    '/api/v1/templates/import',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { payload, dryRun } = parseOrThrow(templateImportRequestSchema, request.body);

      const jobType = payload.jobTypeId
        ? await ctx.repos.master.findJobTypeById(actor.tenantId, payload.jobTypeId)
        : payload.jobTypeCode
          ? await ctx.repos.master.findJobTypeByCode(actor.tenantId, payload.jobTypeCode)
          : null;

      if (!jobType) {
        throw notFound('Job type not found');
      }

      const existing = await ctx.repos.template.findTemplateByJobTypeId(
        actor.tenantId,
        jobType.id,
      );
      const action = existing ? 'update' : 'create';

      if (dryRun) {
        return reply.status(200).send({
          dryRun: true,
          action,
          jobType,
          templateName: payload.templateName,
          itemCount: payload.items.length,
          items: payload.items,
        });
      }

      const template = await ctx.repos.template.upsertTemplate(actor.tenantId, {
        jobTypeId: jobType.id,
        name: payload.templateName,
      });

      const items = await ctx.repos.template.replaceTemplateItems(
        actor.tenantId,
        template.id,
        payload.items.map((item) => ({
          itemKey: item.itemKey,
          sourceLanguage: item.sourceLanguage,
          sourceText: item.sourceText,
          sortOrder: item.sortOrder,
        })),
      );

      return reply.status(action === 'create' ? 201 : 200).send({
        dryRun: false,
        action,
        template,
        items,
      });
    },
  );
}
