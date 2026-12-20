import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  USER_ROLES,
  normalizeUserRoles,
  updateOwnProfileRequestSchema,
  updatePreferencesRequestSchema,
  updateUserLinksSchema,
  updateUserRolesRequestSchema,
} from '@checklist/shared';
import type { users } from '@checklist/db';
import type { ApiContext } from '../../types.js';
import { assertUuid, badRequest, conflict, forbidden, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, hasRole, requireRole } from '../auth/guard.js';
import { registerMasterDataUserAdminRoutes } from './user-admin-routes.js';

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
      const targetIsAdmin = existing.roles.includes('sys_admin') || existing.role === 'sys_admin';
      if (targetIsAdmin && !hasRole(actor, 'sys_admin')) {
        throw forbidden('Only sys_admin may modify links of a sys_admin user');
      }
      if (body.customerId) {
        const customer = await ctx.repos.master.findCustomerById(actor.tenantId, body.customerId);
        if (!customer) throw notFound('Customer not found');
      }
      if (body.employeeId) {
        const emp = await ctx.repos.library.findEmployeeRecordById(actor.tenantId, body.employeeId);
        if (!emp) throw notFound('Employee record not found');
        const existingOwner = await ctx.repos.auth.findUserByEmployeeId(actor.tenantId, body.employeeId);
        if (existingOwner && existingOwner.id !== userId) {
          throw conflict(
            `This employee already has a linked user account (${existingOwner.username}). Only one account per employee is allowed.`,
          );
        }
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

  app.patch('/api/v1/users/me/profile', async (request) => {
    const actor = getAuthUser(request);
    const body = parseOrThrow(updateOwnProfileRequestSchema, request.body);
    const updated = await ctx.repos.auth.updateUserProfile(actor.tenantId, actor.userId, body);
    if (!updated) throw notFound('User not found');
    if (updated.employeeId) {
      const empPatch: Record<string, string | null> = {};
      if (body.displayName !== undefined) empPatch.displayName = body.displayName;
      if (body.givenName !== undefined) empPatch.givenName = body.givenName;
      if (body.familyName !== undefined) empPatch.familyName = body.familyName;
      if (body.email !== undefined) empPatch.email = body.email;
      if (body.phone !== undefined) empPatch.phone = body.phone;
      if (Object.keys(empPatch).length > 0) {
        await ctx.repos.library.updateEmployeeRecord(actor.tenantId, updated.employeeId, empPatch);
      }
    }
    return { user: serializeUserRow(updated) };
  });

  app.delete(
    '/api/v1/users/:userId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { userId } = request.params as { userId: string };
      assertUuid(userId, 'userId');
      if (userId === actor.userId) {
        throw badRequest('Cannot delete your own account');
      }
      const existing = await ctx.repos.auth.findUserById(actor.tenantId, userId);
      if (!existing) throw notFound('User not found');
      const targetIsAdmin = existing.roles.includes('sys_admin') || existing.role === 'sys_admin';
      if (targetIsAdmin && !hasRole(actor, 'sys_admin')) {
        throw forbidden('Only sys_admin may delete a sys_admin user');
      }
      if (targetIsAdmin && existing.isActive) {
        const admins = await ctx.repos.auth.listUsers(actor.tenantId, 'sys_admin');
        const activeAdmins = admins.filter((u) => u.isActive);
        if (activeAdmins.length <= 1) {
          throw badRequest('Cannot delete the last active sys_admin account');
        }
      }
      await ctx.repos.auth.revokeAllUserSessions(actor.tenantId, userId);
      try {
        await ctx.repos.auth.deleteUser(actor.tenantId, userId);
      } catch (err) {
        const code = (err as { code?: string; cause?: { code?: string } }).code ??
          (err as { cause?: { code?: string } }).cause?.code;
        if (code === '23503') {
          throw conflict(
            'Cannot delete user with historical job activity; deactivate the account instead.',
          );
        }
        throw err;
      }
      return { deleted: true, userId };
    },
  );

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

  await registerMasterDataUserAdminRoutes(app, ctx, serializeUserRow);
}
