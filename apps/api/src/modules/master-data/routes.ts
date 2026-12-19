import type { FastifyInstance } from 'fastify';
import {
  CUSTOMER_STATUSES,
  createCustomerRequestSchema,
  createSiteRequestSchema,
  updateCustomerRequestSchema,
  updateSiteRequestSchema,
} from '@checklist/shared';
import { z } from 'zod';
import type { ApiContext } from '../../types.js';
import { assertUuid, forbidden, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, hasRole, requireRole } from '../auth/guard.js';
import { registerJobTypeRoutes } from './job-type-routes.js';
import { registerSiteScheduleRoutes } from './schedule-routes.js';
import { registerMasterDataUserRoutes } from './user-routes.js';

const customerListQuerySchema = z.object({ status: z.enum(CUSTOMER_STATUSES).optional() });

async function assertJobTypeExistsIfSet(
  ctx: ApiContext,
  tenantId: string,
  jobTypeId: string | null | undefined,
): Promise<void> {
  if (!jobTypeId) return;
  const found = await ctx.repos.master.findJobTypeById(tenantId, jobTypeId);
  if (!found) throw notFound('Job type not found');
}

async function assertTemplateExistsIfSet(
  ctx: ApiContext,
  tenantId: string,
  templateId: string | null | undefined,
): Promise<void> {
  if (!templateId) return;
  const found = await ctx.repos.template.findTemplateById(tenantId, templateId);
  if (!found) throw notFound('Template not found');
}

export async function registerMasterDataRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/customers',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const query = parseOrThrow(customerListQuerySchema, request.query ?? {});
      const items = await ctx.repos.master.listCustomers(actor.tenantId, query.status);
      return { customers: items };
    },
  );

  app.post(
    '/api/v1/customers',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createCustomerRequestSchema, request.body);
      await assertJobTypeExistsIfSet(ctx, actor.tenantId, body.defaultJobTypeId);
      await assertTemplateExistsIfSet(ctx, actor.tenantId, body.baseTemplateId);

      let resolvedBaseTemplateId = body.baseTemplateId ?? null;
      if (body.baseTemplateId === undefined && body.defaultJobTypeId) {
        const defaultTpl =
          (await ctx.repos.template.findDefaultTemplateByJobType(
            actor.tenantId,
            body.defaultJobTypeId,
          )) ??
          (await ctx.repos.template.findTemplateByJobType(actor.tenantId, body.defaultJobTypeId));
        resolvedBaseTemplateId = defaultTpl?.id ?? null;
      }

      const customer = await ctx.repos.master.createCustomer(actor.tenantId, {
        name: body.name,
        givenName: body.givenName ?? null,
        familyName: body.familyName ?? null,
        email: body.email ?? null,
        phone: body.phone ?? null,
        defaultJobTypeId: body.defaultJobTypeId ?? null,
        baseTemplateId: resolvedBaseTemplateId,
        customerType: body.customerType ?? null,
        isRutEligible: body.customerType === 'company' ? false : (body.isRutEligible ?? null),
        hourlyRateOverrideOre: body.hourlyRateOverrideOre ?? null,
        perSqmRateOverrideOre: body.perSqmRateOverrideOre ?? null,
        defaultRequiresSignoff: body.defaultRequiresSignoff,
      });

      let defaultSite = null;
      if (body.defaultSiteName) {
        defaultSite = await ctx.repos.master.createSite(actor.tenantId, {
          customerId: customer.id,
          name: body.defaultSiteName,
          address: body.defaultSiteAddress ?? '',
        });
      }

      return reply.status(201).send({ customer, ...(defaultSite ? { site: defaultSite } : {}) });
    },
  );

  app.get('/api/v1/customers/:customerId', async (request) => {
    const actor = getAuthUser(request);
    const { customerId } = request.params as { customerId: string };
    assertUuid(customerId, 'customerId');

    if (!hasRole(actor, 'ops_lead', 'sys_admin')) {
      if (hasRole(actor, 'customer') && actor.customerId === customerId) {
        // allowed for own customer
      } else {
        throw forbidden(
          hasRole(actor, 'customer')
            ? 'Cannot access another customer'
            : 'Employees cannot access customer master records',
        );
      }
    }

    const customer = await ctx.repos.master.findCustomerById(actor.tenantId, customerId);
    if (!customer) throw notFound('Customer not found');
    const sites = await ctx.repos.master.listSitesByCustomer(actor.tenantId, customerId);
    return { customer, sites };
  });

  app.patch(
    '/api/v1/customers/:customerId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { customerId } = request.params as { customerId: string };
      assertUuid(customerId, 'customerId');
      const body = parseOrThrow(updateCustomerRequestSchema, request.body);
      await assertJobTypeExistsIfSet(ctx, actor.tenantId, body.defaultJobTypeId);
      await assertTemplateExistsIfSet(ctx, actor.tenantId, body.baseTemplateId);

      const patch =
        body.customerType === 'company' ? { ...body, isRutEligible: false } : body;
      const updated = await ctx.repos.master.updateCustomer(actor.tenantId, customerId, patch);
      if (!updated) throw notFound('Customer not found');
      return { customer: updated };
    },
  );

  app.get('/api/v1/sites', async (request) => {
    const actor = getAuthUser(request);
    if (hasRole(actor, 'ops_lead', 'sys_admin')) {
      const sites = await ctx.repos.master.listSites(actor.tenantId);
      return { sites };
    }
    if (hasRole(actor, 'customer') && actor.customerId) {
      const sites = await ctx.repos.master.listSitesByCustomer(actor.tenantId, actor.customerId);
      return { sites };
    }
    throw forbidden('Insufficient permissions to list sites');
  });

  app.get('/api/v1/customers/:customerId/sites', async (request) => {
    const actor = getAuthUser(request);
    const { customerId } = request.params as { customerId: string };
    assertUuid(customerId, 'customerId');

    if (!hasRole(actor, 'ops_lead', 'sys_admin')) {
      if (hasRole(actor, 'customer') && actor.customerId === customerId) {
        // allowed for own customer sites
      } else {
        throw forbidden(
          hasRole(actor, 'customer')
            ? 'Cannot access another customer sites'
            : 'Employees cannot list customer sites',
        );
      }
    }

    const sites = await ctx.repos.master.listSitesByCustomer(actor.tenantId, customerId);
    return { sites };
  });

  app.post(
    '/api/v1/sites',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createSiteRequestSchema, request.body);
      if (body.customerId) {
        const customer = await ctx.repos.master.findCustomerById(actor.tenantId, body.customerId);
        if (!customer) throw notFound('Customer not found');
      }
      await assertJobTypeExistsIfSet(ctx, actor.tenantId, body.defaultJobTypeId);
      await assertTemplateExistsIfSet(ctx, actor.tenantId, body.baseTemplateId);

      const site = await ctx.repos.master.createSite(actor.tenantId, {
        customerId: body.customerId ?? null,
        name: body.name,
        address: body.address ?? '',
        defaultJobTypeId: body.defaultJobTypeId ?? null,
        baseTemplateId: body.baseTemplateId ?? null,
        requiresSignoffOverride: body.requiresSignoffOverride ?? null,
        areaSqm: body.areaSqm ?? null,
        defaultVisitFrequency: body.defaultVisitFrequency ?? null,
        isRutEligible: body.isRutEligible ?? null,
        hourlyRateOverrideOre: body.hourlyRateOverrideOre ?? null,
        perSqmRateOverrideOre: body.perSqmRateOverrideOre ?? null,
        travelFeeOre: body.travelFeeOre,
        materialFeeOre: body.materialFeeOre,
        firstVisitExtraMinutes: body.firstVisitExtraMinutes,
        occupantCount: body.occupantCount ?? null,
        petCount: body.petCount,
        dwellingType: body.dwellingType ?? null,
      });
      return reply.status(201).send({ site });
    },
  );

  app.patch(
    '/api/v1/sites/:siteId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId } = request.params as { siteId: string };
      assertUuid(siteId, 'siteId');
      const body = parseOrThrow(updateSiteRequestSchema, request.body);
      await assertJobTypeExistsIfSet(ctx, actor.tenantId, body.defaultJobTypeId);
      await assertTemplateExistsIfSet(ctx, actor.tenantId, body.baseTemplateId);
      if (body.customerId) {
        const nextCustomer = await ctx.repos.master.findCustomerById(actor.tenantId, body.customerId);
        if (!nextCustomer) throw notFound('Customer not found');
      }

      const updated = await ctx.repos.master.updateSite(actor.tenantId, siteId, {
        ...(body.customerId !== undefined ? { customerId: body.customerId } : {}),
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.address !== undefined ? { address: body.address ?? '' } : {}),
        ...(body.defaultJobTypeId !== undefined ? { defaultJobTypeId: body.defaultJobTypeId } : {}),
        ...(body.baseTemplateId !== undefined ? { baseTemplateId: body.baseTemplateId } : {}),
        ...(body.requiresSignoffOverride !== undefined
          ? { requiresSignoffOverride: body.requiresSignoffOverride }
          : {}),
        ...(body.areaSqm !== undefined ? { areaSqm: body.areaSqm } : {}),
        ...(body.defaultVisitFrequency !== undefined
          ? { defaultVisitFrequency: body.defaultVisitFrequency }
          : {}),
        ...(body.isRutEligible !== undefined ? { isRutEligible: body.isRutEligible } : {}),
        ...(body.hourlyRateOverrideOre !== undefined
          ? { hourlyRateOverrideOre: body.hourlyRateOverrideOre }
          : {}),
        ...(body.perSqmRateOverrideOre !== undefined
          ? { perSqmRateOverrideOre: body.perSqmRateOverrideOre }
          : {}),
        ...(body.travelFeeOre !== undefined ? { travelFeeOre: body.travelFeeOre } : {}),
        ...(body.materialFeeOre !== undefined ? { materialFeeOre: body.materialFeeOre } : {}),
        ...(body.firstVisitExtraMinutes !== undefined
          ? { firstVisitExtraMinutes: body.firstVisitExtraMinutes }
          : {}),
        ...(body.occupantCount !== undefined ? { occupantCount: body.occupantCount } : {}),
        ...(body.petCount !== undefined ? { petCount: body.petCount } : {}),
        ...(body.dwellingType !== undefined ? { dwellingType: body.dwellingType } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      });
      if (!updated) throw notFound('Site not found');
      return { site: updated };
    },
  );

  await registerJobTypeRoutes(app, ctx);
  await registerSiteScheduleRoutes(app, ctx);
  await registerMasterDataUserRoutes(app, ctx);
}
