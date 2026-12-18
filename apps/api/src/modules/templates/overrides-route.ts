import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createSiteOverrideRequestSchema,
  resolveJobTemplateChoice,
  updateSiteOverrideRequestSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { resolveSiteStructuredEstimate } from './structured-loader.js';

const listOverridesQuerySchema = z.object({
  siteId: z.string().uuid(),
  templateId: z.string().uuid(),
});

const resolvedChecklistQuerySchema = z.object({
  templateId: z.string().uuid().optional(),
  visitNumber: z.coerce.number().int().min(1).max(100_000).optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  addonIds: z.string().optional(),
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
        targetRoomBlockItemId: body.targetRoomBlockItemId ?? null,
        siteRoomId: body.siteRoomId ?? null,
        sectionName: body.sectionName ?? null,
        sourceLanguage: body.sourceLanguage ?? null,
        sourceText: body.sourceText ?? null,
        instructions: 'instructions' in body ? (body.instructions ?? null) : null,
        prerequisites: 'prerequisites' in body ? (body.prerequisites ?? null) : null,
        frequencyType: 'frequencyType' in body ? (body.frequencyType ?? null) : null,
        calendarUnit: 'calendarUnit' in body ? (body.calendarUnit ?? null) : null,
        estimatedMinutes: 'estimatedMinutes' in body ? (body.estimatedMinutes ?? null) : null,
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
            areaSqm: site.areaSqm,
            isRutEligible: site.isRutEligible,
            occupantCount: site.occupantCount,
            petCount: site.petCount,
          },
          customer: {
            id: customer.id,
            name: customer.name,
            defaultJobTypeId: customer.defaultJobTypeId,
            baseTemplateId: customer.baseTemplateId,
            customerType: customer.customerType,
            isRutEligible: customer.isRutEligible,
          },
          effectiveTemplate: null,
          templateSource: 'none' as const,
          baseItems: [],
          overrides: [],
          siteRooms: [],
          resolvedItems: [],
          estimatedMinutes: 0,
          occupancyExtraMinutes: 0,
          priceEstimate: null,
        };
      }

      const explicitAddons = (query.addonIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
        .map((addonId) => ({ addonId, quantity: 1 }));

      const [baseItems, overrides, structured] = await Promise.all([
        ctx.repos.template.listTemplateItems(actor.tenantId, effectiveTemplate.id, true),
        ctx.repos.template.listSiteOverrides(actor.tenantId, site.id, effectiveTemplate.id, true),
        resolveSiteStructuredEstimate({
          repos: ctx.repos,
          tenantId: actor.tenantId,
          siteId: site.id,
          templateId: effectiveTemplate.id,
          jobTypeId: effectiveJobTypeId,
          visitNumber: query.visitNumber,
          scheduledDate: query.scheduledDate,
          explicitAddons,
        }),
      ]);

      return {
        site: {
          id: site.id,
          customerId: site.customerId,
          name: site.name,
          defaultJobTypeId: site.defaultJobTypeId,
          baseTemplateId: site.baseTemplateId,
          areaSqm: site.areaSqm,
          isRutEligible: site.isRutEligible,
          occupantCount: site.occupantCount,
          petCount: site.petCount,
        },
        customer: {
          id: customer.id,
          name: customer.name,
          defaultJobTypeId: customer.defaultJobTypeId,
          baseTemplateId: customer.baseTemplateId,
          customerType: customer.customerType,
          isRutEligible: customer.isRutEligible,
        },
        effectiveTemplate,
        templateSource: resolution.source,
        baseItems,
        overrides,
        siteRooms: structured.siteRooms,
        resolvedItems: structured.resolved.items,
        estimatedMinutes: structured.resolved.totalEstimatedMinutes,
        occupancyExtraMinutes: structured.resolved.occupancyExtraMinutes,
        priceEstimate: structured.priceEstimate,
      };
    },
  );
}
