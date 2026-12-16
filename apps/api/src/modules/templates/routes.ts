import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  SUPPORTED_LOCALES,
  createTemplateRequestSchema,
  setTemplateJobTypesRequestSchema,
  templateItemInputSchema,
  updateTemplateRequestSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { registerTemplateImportRoute } from './import-route.js';
import { registerSiteOverrideRoutes } from './overrides-route.js';

const updateTemplateItemSchema = z.object({
  sectionName: z.string().trim().min(1).max(120).nullable().optional(),
  sourceLanguage: z.enum(SUPPORTED_LOCALES).optional(),
  sourceText: z.string().trim().min(1).max(500).optional(),
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  isActive: z.boolean().optional(),
});

async function assertJobTypesExist(
  ctx: ApiContext,
  tenantId: string,
  links: ReadonlyArray<{ jobTypeId: string; isDefault: boolean }>,
): Promise<void> {
  for (const link of links) {
    const found = await ctx.repos.master.findJobTypeById(tenantId, link.jobTypeId);
    if (!found) throw notFound('Job type not found');
  }
}

export async function registerTemplateRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/templates',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const [templates, allLinks, allItems] = await Promise.all([
        ctx.repos.template.listTemplates(actor.tenantId),
        ctx.repos.template.listTemplateJobTypes(actor.tenantId),
        ctx.repos.template.listAllTemplateItems(actor.tenantId),
      ]);

      const linksByTpl = new Map<string, Array<{ jobTypeId: string; isDefault: boolean }>>();
      for (const link of allLinks) {
        const arr = linksByTpl.get(link.templateId) ?? [];
        arr.push({ jobTypeId: link.jobTypeId, isDefault: link.isDefault });
        linksByTpl.set(link.templateId, arr);
      }

      const countByTpl = new Map<string, number>();
      for (const item of allItems) {
        countByTpl.set(item.templateId, (countByTpl.get(item.templateId) ?? 0) + 1);
      }

      return {
        templates: templates.map((tpl) => ({
          ...tpl,
          jobTypes: linksByTpl.get(tpl.id) ?? [],
          itemCount: countByTpl.get(tpl.id) ?? 0,
        })),
      };
    },
  );

  app.post(
    '/api/v1/templates',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createTemplateRequestSchema, request.body);

      const links =
        body.jobTypeLinks ??
        (body.jobTypeId ? [{ jobTypeId: body.jobTypeId, isDefault: true }] : []);
      await assertJobTypesExist(ctx, actor.tenantId, links);

      const useLegacyUpsert = !body.jobTypeLinks && Boolean(body.jobTypeId);
      const template = useLegacyUpsert
        ? await ctx.repos.template.upsertTemplate(actor.tenantId, {
            jobTypeId: body.jobTypeId!,
            name: body.name,
            description: body.description,
            defaultSourceLanguage: body.defaultSourceLanguage,
          })
        : await ctx.repos.template.createTemplate(actor.tenantId, {
            name: body.name,
            description: body.description ?? null,
            defaultSourceLanguage: body.defaultSourceLanguage,
            jobTypeLinks: links,
          });

      const items = [];
      for (const item of body.items) {
        items.push(
          await ctx.repos.template.addTemplateItem(actor.tenantId, {
            templateId: template.id,
            itemKey: item.itemKey,
            sectionName: item.sectionName ?? null,
            sourceLanguage: item.sourceLanguage,
            sourceText: item.sourceText,
            sortOrder: item.sortOrder,
          }),
        );
      }

      const jobTypes = await ctx.repos.template.listTemplateJobTypes(actor.tenantId, template.id);
      return reply.status(201).send({
        template,
        jobTypes: jobTypes.map((l) => ({ jobTypeId: l.jobTypeId, isDefault: l.isDefault })),
        items,
      });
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
      const [items, links] = await Promise.all([
        ctx.repos.template.listTemplateItems(actor.tenantId, templateId, false),
        ctx.repos.template.listTemplateJobTypes(actor.tenantId, templateId),
      ]);
      return {
        template,
        jobTypes: links.map((l) => ({ jobTypeId: l.jobTypeId, isDefault: l.isDefault })),
        items,
      };
    },
  );

  app.patch(
    '/api/v1/templates/:templateId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { templateId } = request.params as { templateId: string };
      assertUuid(templateId, 'templateId');
      const body = parseOrThrow(updateTemplateRequestSchema, request.body);

      const existing = await ctx.repos.template.findTemplateById(actor.tenantId, templateId);
      if (!existing) throw notFound('Template not found');

      if (body.jobTypeLinks) {
        await assertJobTypesExist(ctx, actor.tenantId, body.jobTypeLinks);
        await ctx.repos.template.setTemplateJobTypes(actor.tenantId, templateId, body.jobTypeLinks);
      }

      const updated = await ctx.repos.template.updateTemplate(actor.tenantId, templateId, {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.defaultSourceLanguage !== undefined
          ? { defaultSourceLanguage: body.defaultSourceLanguage }
          : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      });

      const items = body.items
        ? await ctx.repos.template.replaceTemplateItems(
            actor.tenantId,
            templateId,
            body.items.map((item) => ({
              itemKey: item.itemKey,
              sectionName: item.sectionName ?? null,
              sourceLanguage: item.sourceLanguage,
              sourceText: item.sourceText,
              sortOrder: item.sortOrder,
            })),
          )
        : await ctx.repos.template.listTemplateItems(actor.tenantId, templateId, false);

      const links = await ctx.repos.template.listTemplateJobTypes(actor.tenantId, templateId);
      return {
        template: updated ?? existing,
        jobTypes: links.map((l) => ({ jobTypeId: l.jobTypeId, isDefault: l.isDefault })),
        items,
      };
    },
  );

  app.put(
    '/api/v1/templates/:templateId/job-types',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { templateId } = request.params as { templateId: string };
      assertUuid(templateId, 'templateId');
      const body = parseOrThrow(setTemplateJobTypesRequestSchema, request.body);

      const existing = await ctx.repos.template.findTemplateById(actor.tenantId, templateId);
      if (!existing) throw notFound('Template not found');

      await assertJobTypesExist(ctx, actor.tenantId, body.jobTypeLinks);
      const links = await ctx.repos.template.setTemplateJobTypes(
        actor.tenantId,
        templateId,
        body.jobTypeLinks,
      );
      const template = await ctx.repos.template.findTemplateById(actor.tenantId, templateId);

      return {
        template: template ?? existing,
        jobTypes: links.map((l) => ({ jobTypeId: l.jobTypeId, isDefault: l.isDefault })),
      };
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
        sectionName: body.sectionName ?? null,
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

  await registerSiteOverrideRoutes(app, ctx);
  await registerTemplateImportRoute(app, ctx);
}
