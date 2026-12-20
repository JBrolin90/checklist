import type { FastifyInstance } from 'fastify';
import type { users } from '@checklist/db';
import { adminSetPasswordRequestSchema, adminUpdateUserRequestSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, badRequest, forbidden, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, hasRole, requireRole } from '../auth/guard.js';
import { hashPassword } from '../auth/password.js';

export async function registerMasterDataUserAdminRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
  serializeUserRow: (u: typeof users.$inferSelect) => Record<string, unknown>,
): Promise<void> {
  app.patch(
    '/api/v1/users/:userId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { userId } = request.params as { userId: string };
      assertUuid(userId, 'userId');
      const body = parseOrThrow(adminUpdateUserRequestSchema, request.body);

      const existing = await ctx.repos.auth.findUserById(actor.tenantId, userId);
      if (!existing) throw notFound('User not found');

      const targetIsAdmin = existing.roles.includes('sys_admin') || existing.role === 'sys_admin';
      if (targetIsAdmin && !hasRole(actor, 'sys_admin')) {
        throw forbidden('Only sys_admin may edit a sys_admin user');
      }

      if (body.isActive === false) {
        if (userId === actor.userId) {
          throw badRequest('Cannot deactivate your own account');
        }
        if (targetIsAdmin && existing.isActive) {
          const admins = await ctx.repos.auth.listUsers(actor.tenantId, 'sys_admin');
          if (admins.filter((u) => u.isActive).length <= 1) {
            throw badRequest('Cannot deactivate the last active sys_admin account');
          }
        }
      }

      const updated = await ctx.repos.auth.adminUpdateUser(actor.tenantId, userId, body);
      if (!updated) throw notFound('User not found');
      if (body.isActive === false) {
        await ctx.repos.auth.revokeAllUserSessions(actor.tenantId, userId);
      }
      return { user: serializeUserRow(updated) };
    },
  );

  app.patch(
    '/api/v1/users/:userId/password',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { userId } = request.params as { userId: string };
      assertUuid(userId, 'userId');
      const body = parseOrThrow(adminSetPasswordRequestSchema, request.body);

      const existing = await ctx.repos.auth.findUserById(actor.tenantId, userId);
      if (!existing) throw notFound('User not found');

      const targetIsAdmin = existing.roles.includes('sys_admin') || existing.role === 'sys_admin';
      if (targetIsAdmin && !hasRole(actor, 'sys_admin')) {
        throw forbidden('Only sys_admin may change the password of a sys_admin user');
      }

      const passwordHash = await hashPassword(body.newPassword);
      const updated = await ctx.repos.auth.updateUserPassword(actor.tenantId, userId, passwordHash);
      if (!updated) throw notFound('User not found');

      if (userId !== actor.userId) {
        await ctx.repos.auth.revokeAllUserSessions(actor.tenantId, userId);
      }
      return { updated: true, userId };
    },
  );
}
