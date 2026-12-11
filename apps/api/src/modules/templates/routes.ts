import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  SUPPORTED_LOCALES,
  createSiteOverrideRequestSchema,
  createTemplateRequestSchema,
  templateItemInputSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { registerTemplateImportRoute } from './import-route.js';

const updateTemplateItemSchema = z.object({
  sourceLanguage: z.enum(SUPPORTED_LOCALES).optional(),
  sourceText: z.string().trim().min(1).max(500).optional(),
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  isActive: z.boolean().optional(),
});

const listOverridesQuerySchema = z.object({
  siteId: z.string().uuid(),
  templateId: z.string().uuid(),
});

export async function registerTemplateRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/templates',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const templates = await ctx.repos.template.listTemplates(actor.tenantId);
      return { templates };
    },
  );

  app.post(
    '/api/v1/templates',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createTemplateRequestSchema, request.body);

      const jobType = await ctx.repos.master.findJobTypeById(actor.tenantId, body.jobTypeId);
      if (!jobType) throw notFound('Job type not found');

      const template = await ctx.repos.template.upsertTemplate(actor.tenantId, {
        jobTypeId: body.jobTypeId,
        name: body.name,
      });

      const items = [];
      for (const item of body.items) {
        items.push(
          await ctx.repos.template.addTemplateItem(actor.tenantId, {
            templateId: template.id,
            itemKey: item.itemKey,
            sourceLanguage: item.sourceLanguage,
            sourceText: item.sourceText,
            sortOrder: item.sortOrder,
          }),
        );
      }

      return reply.status(201).send({ template, items });
    },
  );

  app.get(
    '/api/v1/templates/:templateId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { templateId } = request.params as { templateId: string };
      assertUuid(templateId, 'templateId');

      const template = await ctx.repos.template.findTemplateById(actor.tenantId, templateId);
      if (!template) throw notFound('Template not found');
      const items = await ctx.repos.template.listTemplateItems(actor.tenantId, templateId, false);
      return { template, items };
    },
  );

  app.post(
    '/api/v1/templates/:templateId/items',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { templateId } = request.params as { templateId: string };
      assertUuid(templateId, 'templateId');
      const body = parseOrThrow(templateItemInputSchema, request.body);

      const template = await ctx.repos.template.findTemplateById(actor.tenantId, templateId);
      if (!template) throw notFound('Template not found');

      const item = await ctx.repos.template.addTemplateItem(actor.tenantId, {
        templateId,
        itemKey: body.itemKey,
        sourceLanguage: body.sourceLanguage,
        sourceText: body.sourceText,
        sortOrder: body.sortOrder,
      });
      return reply.status(201).send({ item });
    },
  );

  app.patch(
    '/api/v1/templates/:templateId/items/:itemId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { templateId, itemId } = request.params as { templateId: string; itemId: string };
      assertUuid(templateId, 'templateId');
      assertUuid(itemId, 'itemId');
      const body = parseOrThrow(updateTemplateItemSchema, request.body);

      const updated = await ctx.repos.template.updateTemplateItem(actor.tenantId, itemId, body);
      if (!updated) throw notFound('Template item not found');
      return { item: updated };
    },
  );

  app.get(
    '/api/v1/site-overrides',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const query = parseOrThrow(listOverridesQuerySchema, request.query ?? {});
      const overrides = await ctx.repos.template.listSiteOverrides(
        actor.tenantId,
        query.siteId,
        query.templateId,
      );
      return { overrides };
    },
  );

  app.post(
    '/api/v1/site-overrides',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createSiteOverrideRequestSchema, request.body);

      const site = await ctx.repos.master.findSiteById(actor.tenantId, body.siteId);
      if (!site) throw notFound('Site not found');
      const template = await ctx.repos.template.findTemplateById(actor.tenantId, body.templateId);
      if (!template) throw notFound('Template not found');

      const override = await ctx.repos.template.createSiteOverride(actor.tenantId, {
        siteId: body.siteId,
        templateId: body.templateId,
        overrideType: body.overrideType,
        targetTemplateItemId: body.targetTemplateItemId ?? null,
        sourceLanguage: body.sourceLanguage ?? null,
        sourceText: body.sourceText ?? null,
        sortOrder: body.sortOrder ?? 1000,
        cadenceInterval: body.cadenceInterval ?? null,
        cadenceOffset: body.cadenceOffset ?? null,
      });

      return reply.status(201).send({ override });
    },
  );

  app.delete(
    '/api/v1/site-overrides/:overrideId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { overrideId } = request.params as { overrideId: string };
      assertUuid(overrideId, 'overrideId');

      const deactivated = await ctx.repos.template.deactivateSiteOverride(
        actor.tenantId,
        overrideId,
      );
      if (!deactivated) throw notFound('Site override not found');
      return { override: deactivated };
    },
  );

  await registerTemplateImportRoute(app, ctx);
}
