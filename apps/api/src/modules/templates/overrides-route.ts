import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createSiteOverrideRequestSchema,
  resolveJitChecklist,
  resolveJobTemplateChoice,
  updateSiteOverrideRequestSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { toLocale } from '../jobs/snapshot.js';

const listOverridesQuerySchema = z.object({
  siteId: z.string().uuid(),
  templateId: z.string().uuid(),
});

const resolvedChecklistQuerySchema = z.object({
  templateId: z.string().uuid().optional(),
});

export async function registerSiteOverrideRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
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
        sectionName: body.sectionName ?? null,
        sourceLanguage: body.sourceLanguage ?? null,
        sourceText: body.sourceText ?? null,
        sortOrder: body.sortOrder ?? 1000,
        cadenceInterval: body.cadenceInterval ?? null,
        cadenceOffset: body.cadenceOffset ?? null,
      });

      return reply.status(201).send({ override });
    },
  );

  app.patch(
    '/api/v1/site-overrides/:overrideId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { overrideId } = request.params as { overrideId: string };
      assertUuid(overrideId, 'overrideId');
      const body = parseOrThrow(updateSiteOverrideRequestSchema, request.body);

      const existing = await ctx.repos.template.findSiteOverrideById(actor.tenantId, overrideId);
      if (!existing) throw notFound('Site override not found');

      const updated = await ctx.repos.template.updateSiteOverride(actor.tenantId, overrideId, body);
      if (!updated) throw notFound('Site override not found');
      return { override: updated };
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

  app.get(
    '/api/v1/sites/:siteId/resolved-checklist',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId } = request.params as { siteId: string };
      assertUuid(siteId, 'siteId');
      const query = parseOrThrow(resolvedChecklistQuerySchema, request.query ?? {});

      const site = await ctx.repos.master.findSiteById(actor.tenantId, siteId);
      if (!site) throw notFound('Site not found');
      const customer = await ctx.repos.master.findCustomerById(actor.tenantId, site.customerId);
      if (!customer) throw notFound('Customer not found');

      if (query.templateId) {
        const explicit = await ctx.repos.template.findTemplateById(actor.tenantId, query.templateId);
        if (!explicit) throw notFound('Template not found');
      }

      const effectiveJobTypeId = site.defaultJobTypeId ?? customer.defaultJobTypeId;
      const jtDefault = effectiveJobTypeId
        ? await ctx.repos.template.findDefaultTemplateByJobType(actor.tenantId, effectiveJobTypeId)
        : null;
      const jtFallback =
        effectiveJobTypeId && !jtDefault
          ? await ctx.repos.template.findTemplateByJobType(actor.tenantId, effectiveJobTypeId)
          : null;

      const resolution = resolveJobTemplateChoice({
        explicitJobTemplateId: query.templateId,
        siteBaseTemplateId: site.baseTemplateId,
        customerBaseTemplateId: customer.baseTemplateId,
        effectiveDefaultJobTypeId: effectiveJobTypeId,
        jobTypeId: effectiveJobTypeId ?? '',
        jobTypeDefaultTemplateId: jtDefault?.id ?? null,
        firstLinkedJobTypeTemplateId: jtFallback?.id ?? null,
      });

      const effectiveTemplate = resolution.templateId
        ? await ctx.repos.template.findTemplateById(actor.tenantId, resolution.templateId)
        : null;

      if (!effectiveTemplate) {
        return {
          site: {
            id: site.id,
            customerId: site.customerId,
            name: site.name,
            defaultJobTypeId: site.defaultJobTypeId,
            baseTemplateId: site.baseTemplateId,
          },
          customer: {
            id: customer.id,
            name: customer.name,
            defaultJobTypeId: customer.defaultJobTypeId,
            baseTemplateId: customer.baseTemplateId,
          },
          effectiveTemplate: null,
          templateSource: 'none' as const,
          baseItems: [],
          overrides: [],
          resolvedItems: [],
        };
      }

      const [baseItems, overrides] = await Promise.all([
        ctx.repos.template.listTemplateItems(actor.tenantId, effectiveTemplate.id, true),
        ctx.repos.template.listSiteOverrides(actor.tenantId, site.id, effectiveTemplate.id, true),
      ]);

      const resolvedItems = resolveJitChecklist(
        baseItems.map((i) => ({
          id: i.id,
          itemKey: i.itemKey,
          sectionName: i.sectionName,
          sourceLanguage: toLocale(i.sourceLanguage),
          sourceText: i.sourceText,
          sortOrder: i.sortOrder,
          isActive: i.isActive,
        })),
        overrides.map((o) => ({
          id: o.id,
          overrideType: o.overrideType,
          targetTemplateItemId: o.targetTemplateItemId,
          sectionName: o.sectionName,
          sourceLanguage: o.sourceLanguage ? toLocale(o.sourceLanguage) : null,
          sourceText: o.sourceText,
          sortOrder: o.sortOrder,
          cadenceInterval: o.cadenceInterval,
          cadenceOffset: o.cadenceOffset,
          isActive: o.isActive,
        })),
      );

      return {
        site: {
          id: site.id,
          customerId: site.customerId,
          name: site.name,
          defaultJobTypeId: site.defaultJobTypeId,
          baseTemplateId: site.baseTemplateId,
        },
        customer: {
          id: customer.id,
          name: customer.name,
          defaultJobTypeId: customer.defaultJobTypeId,
          baseTemplateId: customer.baseTemplateId,
        },
        effectiveTemplate,
        templateSource: resolution.source,
        baseItems,
        overrides,
        resolvedItems,
      };
    },
  );
}
