import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  CUSTOMER_STATUSES,
  USER_ROLES,
  createCustomerRequestSchema,
  createJobTypeRequestSchema,
  createSiteRequestSchema,
  updateCustomerRequestSchema,
  updatePreferencesRequestSchema,
  updateSiteRequestSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, forbidden, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

const customerListQuerySchema = z.object({ status: z.enum(CUSTOMER_STATUSES).optional() });
const userListQuerySchema = z.object({ role: z.enum(USER_ROLES).optional() });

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
      const customer = await ctx.repos.master.createCustomer(actor.tenantId, {
        name: body.name,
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

    if (actor.role === 'customer' && actor.customerId !== customerId) {
      throw forbidden('Cannot access another customer');
    }
    if (actor.role === 'employee') {
      throw forbidden('Employees cannot access customer master records');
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
      const updated = await ctx.repos.master.updateCustomer(actor.tenantId, customerId, body);
      if (!updated) throw notFound('Customer not found');
      return { customer: updated };
    },
  );

  app.get('/api/v1/sites', async (request) => {
    const actor = getAuthUser(request);
    if (actor.role === 'ops_lead' || actor.role === 'sys_admin') {
      const sites = await ctx.repos.master.listSites(actor.tenantId);
      return { sites };
    }
    if (actor.role === 'customer' && actor.customerId) {
      const sites = await ctx.repos.master.listSitesByCustomer(actor.tenantId, actor.customerId);
      return { sites };
    }
    throw forbidden('Insufficient permissions to list sites');
  });

  app.get('/api/v1/customers/:customerId/sites', async (request) => {
    const actor = getAuthUser(request);
    const { customerId } = request.params as { customerId: string };
    assertUuid(customerId, 'customerId');

    if (actor.role === 'customer' && actor.customerId !== customerId) {
      throw forbidden('Cannot access another customer sites');
    }
    if (actor.role === 'employee') {
      throw forbidden('Employees cannot list customer sites');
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
      const customer = await ctx.repos.master.findCustomerById(actor.tenantId, body.customerId);
      if (!customer) throw notFound('Customer not found');

      const site = await ctx.repos.master.createSite(actor.tenantId, {
        customerId: body.customerId,
        name: body.name,
        address: body.address ?? '',
        requiresSignoffOverride: body.requiresSignoffOverride ?? null,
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
      const updated = await ctx.repos.master.updateSite(actor.tenantId, siteId, {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.address !== undefined ? { address: body.address ?? '' } : {}),
        ...(body.requiresSignoffOverride !== undefined
          ? { requiresSignoffOverride: body.requiresSignoffOverride }
          : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      });
      if (!updated) throw notFound('Site not found');
      return { site: updated };
    },
  );

  app.get('/api/v1/job-types', async (request) => {
    const actor = getAuthUser(request);
    const items = await ctx.repos.master.listJobTypes(actor.tenantId);
    return { jobTypes: items };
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
        description: body.description ?? null,
      });
      return reply.status(201).send({ jobType });
    },
  );

  app.get(
    '/api/v1/users',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const query = parseOrThrow(userListQuerySchema, request.query ?? {});
      const rows = await ctx.repos.auth.listUsers(actor.tenantId, query.role);
      return {
        users: rows.map((u) => ({
          id: u.id,
          tenantId: u.tenantId,
          username: u.username,
          displayName: u.displayName,
          role: u.role,
          customerId: u.customerId,
          preferredLanguage: u.preferredLanguage,
          email: u.email,
          phone: u.phone,
          isActive: u.isActive,
          activatedAt: u.activatedAt?.toISOString() ?? null,
          createdAt: u.createdAt.toISOString(),
        })),
      };
    },
  );

  app.post(
    '/api/v1/users/:userId/deactivate',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { userId } = request.params as { userId: string };
      assertUuid(userId, 'userId');
      const updated = await ctx.repos.auth.deactivateUser(actor.tenantId, userId);
      if (!updated) throw notFound('User not found');
      await ctx.repos.auth.revokeAllUserSessions(actor.tenantId, userId);
      return { user: { id: updated.id, username: updated.username, isActive: updated.isActive } };
    },
  );

  app.patch('/api/v1/users/me/preferences', async (request) => {
    const actor = getAuthUser(request);
    const body = parseOrThrow(updatePreferencesRequestSchema, request.body);
    const updated = await ctx.repos.auth.updatePreferredLanguage(
      actor.tenantId,
      actor.userId,
      body.preferredLanguage,
    );
    if (!updated) throw notFound('User not found');
    return { preferredLanguage: updated.preferredLanguage };
  });

  app.patch('/api/v1/users/:userId/preferences', async (request) => {
    const actor = getAuthUser(request);
    const { userId } = request.params as { userId: string };
    assertUuid(userId, 'userId');
    if (actor.userId !== userId && actor.role !== 'ops_lead' && actor.role !== 'sys_admin') {
      throw forbidden('Cannot update preferences for another user');
    }
    const body = parseOrThrow(updatePreferencesRequestSchema, request.body);
    const updated = await ctx.repos.auth.updatePreferredLanguage(
      actor.tenantId,
      userId,
      body.preferredLanguage,
    );
    if (!updated) throw notFound('User not found');
    return { preferredLanguage: updated.preferredLanguage };
  });
}
