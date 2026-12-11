import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { USER_ROLES, updatePreferencesRequestSchema } from '@checklist/shared';
import type { users } from '@checklist/db';
import type { ApiContext } from '../../types.js';
import { assertUuid, forbidden, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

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
    customerId: u.customerId,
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
