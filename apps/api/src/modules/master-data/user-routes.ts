import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  USER_ROLES,
  normalizeUserRoles,
  updatePreferencesRequestSchema,
  updateUserLinksSchema,
  updateUserRolesRequestSchema,
} from '@checklist/shared';
import type { users } from '@checklist/db';
import type { ApiContext } from '../../types.js';
import { assertUuid, badRequest, forbidden, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, hasRole, requireRole } from '../auth/guard.js';

const userListQuerySchema = z.object({ role: z.enum(USER_ROLES).optional() });

function serializeUserRow(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    tenantId: u.tenantId,
    username: u.username,
    displayName: u.displayName,
    givenName: u.givenName,
    familyName: u.familyName,
    role: u.role,
    roles: u.roles && u.roles.length > 0 ? u.roles : [u.role],
    customerId: u.customerId,
    employeeId: u.employeeId ?? null,
    preferredLanguage: u.preferredLanguage,
    email: u.email,
    phone: u.phone,
    isActive: u.isActive,
    activatedAt: u.activatedAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
  };
}

export async function registerMasterDataUserRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/employees',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const rows = await ctx.repos.auth.listUsers(actor.tenantId, 'employee');
      return {
        employees: rows.map(serializeUserRow),
      };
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
        users: rows.map(serializeUserRow),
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

  app.patch(
    '/api/v1/users/:userId/roles',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { userId } = request.params as { userId: string };
      assertUuid(userId, 'userId');
      const body = parseOrThrow(updateUserRolesRequestSchema, request.body);

      const existing = await ctx.repos.auth.findUserById(actor.tenantId, userId);
      if (!existing) throw notFound('User not found');

      const { role, roles } = normalizeUserRoles(undefined, body.roles);
      const existingHasAdmin = existing.roles.includes('sys_admin') || existing.role === 'sys_admin';
      const nextHasAdmin = roles.includes('sys_admin');
      if ((existingHasAdmin || nextHasAdmin) && !hasRole(actor, 'sys_admin')) {
        throw forbidden('Only sys_admin may grant or revoke the sys_admin role');
      }

      const resolvedCustomerId =
        body.customerId !== undefined ? body.customerId : existing.customerId;
      if (roles.includes('customer') && !resolvedCustomerId) {
        throw badRequest('customerId is required when assigning the customer role');
      }
      if (body.customerId) {
        const customer = await ctx.repos.master.findCustomerById(actor.tenantId, body.customerId);
        if (!customer) throw notFound('Customer not found');
      }

      const updated = await ctx.repos.auth.updateUserRoles(actor.tenantId, userId, {
        role,
        roles,
        ...(body.customerId !== undefined ? { customerId: body.customerId } : {}),
      });
      if (!updated) throw notFound('User not found');
      return { user: serializeUserRow(updated) };
    },
  );

  app.patch(
    '/api/v1/users/:userId/links',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { userId } = request.params as { userId: string };
      assertUuid(userId, 'userId');
      const body = parseOrThrow(updateUserLinksSchema, request.body);
      const existing = await ctx.repos.auth.findUserById(actor.tenantId, userId);
      if (!existing) throw notFound('User not found');
      if (body.customerId) {
        const customer = await ctx.repos.master.findCustomerById(actor.tenantId, body.customerId);
        if (!customer) throw notFound('Customer not found');
      }
      if (body.employeeId) {
        const emp = await ctx.repos.library.findEmployeeRecordById(actor.tenantId, body.employeeId);
        if (!emp) throw notFound('Employee record not found');
      }
      const updated = await ctx.repos.library.updateUserLinks(actor.tenantId, userId, body);
      if (!updated) throw notFound('User not found');
      return { user: serializeUserRow(updated) };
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
    if (actor.userId !== userId && !hasRole(actor, 'ops_lead', 'sys_admin')) {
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
