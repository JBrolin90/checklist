import type { FastifyInstance } from 'fastify';
import {
  createTemplateRequestSchema,
  setTemplateJobTypesRequestSchema,
  templateItemInputSchema,
  updateTemplateItemRequestSchema,
  updateTemplateRequestSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, badRequest, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { registerTemplateImportRoute } from './import-route.js';
import { registerSiteOverrideRoutes } from './overrides-route.js';
import { resolveViewerLanguage } from '../translations/service.js';
import {
  buildTemplateManualTranslations,
  getActiveTemplateBlockCounts,
  hydrateTemplateTranslations,
  registerDeleteTemplateRoute,
} from './template-edit.js';

async function assertValidParentTemplate(
  ctx: ApiContext,
  tenantId: string,
  templateId: string | null,
  parentTemplateId: string | null | undefined,
): Promise<void> {
  if (!parentTemplateId) return;
  if (templateId && parentTemplateId === templateId) {
    throw badRequest('Template cannot extend itself');
  }
  const visited = new Set<string>(templateId ? [templateId] : []);
  let cursor: string | null | undefined = parentTemplateId;
  while (cursor) {
    if (visited.has(cursor)) throw badRequest('Template inheritance cycle detected');
    visited.add(cursor);
    const parent = await ctx.repos.template.findTemplateById(tenantId, cursor);
    if (!parent) throw notFound('Parent template not found');
    cursor = parent.parentTemplateId;
  }
}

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
      const query = (request.query ?? {}) as { lang?: string; locale?: string };
      const viewerLang = resolveViewerLanguage(query.lang ?? query.locale, actor.preferredLanguage, request.headers['accept-language']);
      const [templates, allLinks, allItems, blockCounts] = await Promise.all([
        ctx.repos.template.listTemplates(actor.tenantId),
        ctx.repos.template.listTemplateJobTypes(actor.tenantId),
        ctx.repos.template.listAllTemplateItems(actor.tenantId),
        getActiveTemplateBlockCounts(ctx, actor.tenantId),
      ]);
      const hydrated = await hydrateTemplateTranslations(ctx, actor.tenantId, viewerLang, templates);
      const linksByTpl = new Map<string, Array<{ jobTypeId: string; isDefault: boolean }>>();
      for (const link of allLinks) {
        const arr = linksByTpl.get(link.templateId) ?? [];
        arr.push({ jobTypeId: link.jobTypeId, isDefault: link.isDefault });
        linksByTpl.set(link.templateId, arr);
      }
      const countByTpl = new Map<string, number>();
      for (const item of allItems) countByTpl.set(item.templateId, (countByTpl.get(item.templateId) ?? 0) + 1);
      return {
        viewerLanguage: viewerLang,
        templates: hydrated.map((tpl) => ({
          ...tpl,
          jobTypes: linksByTpl.get(tpl.id) ?? [],
          blockCount: blockCounts.get(tpl.id) ?? 0,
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
      await assertValidParentTemplate(ctx, actor.tenantId, null, body.parentTemplateId);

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
            category: body.category ?? null,
            parentTemplateId: body.parentTemplateId ?? null,
            defaultSourceLanguage: body.defaultSourceLanguage,
            jobTypeLinks: links,
          });

      const items = [];
      for (const item of body.items) {
        items.push(
          await ctx.repos.template.addTemplateItem(actor.tenantId, {
            templateId: template.id,
            ...item,
          }),
        );
      }
      const blocks = body.blocks
        ? await ctx.repos.catalog.setTemplateBlocks(actor.tenantId, template.id, body.blocks)
        : [];

      const jobTypes = await ctx.repos.template.listTemplateJobTypes(actor.tenantId, template.id);
      return reply.status(201).send({
        template,
        jobTypes: jobTypes.map((l) => ({ jobTypeId: l.jobTypeId, isDefault: l.isDefault })),
        items,
        blocks,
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
      const [items, links, blocks] = await Promise.all([
        ctx.repos.template.listTemplateItems(actor.tenantId, templateId, false),
        ctx.repos.template.listTemplateJobTypes(actor.tenantId, templateId),
        ctx.repos.catalog.listTemplateBlocks(actor.tenantId, templateId),
      ]);
      return {
        template,
        jobTypes: links.map((l) => ({ jobTypeId: l.jobTypeId, isDefault: l.isDefault })),
        items,
        blocks,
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
      await assertValidParentTemplate(ctx, actor.tenantId, templateId, body.parentTemplateId);

      if (body.jobTypeLinks) {
        await assertJobTypesExist(ctx, actor.tenantId, body.jobTypeLinks);
        await ctx.repos.template.setTemplateJobTypes(actor.tenantId, templateId, body.jobTypeLinks);
      }
      if (body.blocks) {
        await ctx.repos.catalog.setTemplateBlocks(actor.tenantId, templateId, body.blocks);
      }

      const isNonSourceEdit = Boolean(body.editingLanguage) && body.editingLanguage !== existing.defaultSourceLanguage;
      if (isNonSourceEdit && body.editingLanguage) {
        const entries = buildTemplateManualTranslations(existing, body.editingLanguage, { name: body.name, description: body.description });
        if (entries.length > 0) await ctx.repos.translation.upsertBatch(actor.tenantId, entries);
      }
      const updated = await ctx.repos.template.updateTemplate(actor.tenantId, templateId, {
        ...(!isNonSourceEdit && body.name !== undefined ? { name: body.name } : {}),
        ...(!isNonSourceEdit && body.description !== undefined ? { description: body.description } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.parentTemplateId !== undefined ? { parentTemplateId: body.parentTemplateId } : {}),
        ...(body.defaultSourceLanguage !== undefined ? { defaultSourceLanguage: body.defaultSourceLanguage } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      });

      const items = body.items
        ? await ctx.repos.template.replaceTemplateItems(actor.tenantId, templateId, body.items)
        : await ctx.repos.template.listTemplateItems(actor.tenantId, templateId, false);

      const [links, blocks] = await Promise.all([
        ctx.repos.template.listTemplateJobTypes(actor.tenantId, templateId),
        ctx.repos.catalog.listTemplateBlocks(actor.tenantId, templateId),
      ]);
      return {
        template: updated ?? existing,
        jobTypes: links.map((l) => ({ jobTypeId: l.jobTypeId, isDefault: l.isDefault })),
        items,
        blocks,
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
        ...body,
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
      const body = parseOrThrow(updateTemplateItemRequestSchema, request.body);

      const updated = await ctx.repos.template.updateTemplateItem(actor.tenantId, itemId, body);
      if (!updated) throw notFound('Template item not found');
      return { item: updated };
    },
  );

  await registerSiteOverrideRoutes(app, ctx);
  await registerTemplateImportRoute(app, ctx);
  await registerDeleteTemplateRoute(app, ctx);
}
