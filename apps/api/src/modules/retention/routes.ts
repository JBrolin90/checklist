import type { FastifyInstance } from 'fastify';
import { triggerRetentionRequestSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, hasRole, requireRole } from '../auth/guard.js';

export async function registerRetentionRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.post(
    '/api/v1/retention/run',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(triggerRetentionRequestSchema, request.body ?? {});
      const summary = await ctx.retentionService.runForTenant(actor.tenantId, body.dryRun);
      return { summary };
    },
  );

  app.get(
    '/api/v1/notifications',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const roleFilter = hasRole(actor, 'sys_admin') ? undefined : 'ops_lead';
      const notifications = await ctx.repos.retention.listNotifications(actor.tenantId, roleFilter);
      return { notifications };
    },
  );

  app.post(
    '/api/v1/notifications/:notificationId/read',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { notificationId } = request.params as { notificationId: string };
      assertUuid(notificationId, 'notificationId');
      const updated = await ctx.repos.retention.markNotificationRead(
        actor.tenantId,
        notificationId,
      );
      if (!updated) throw notFound('Notification not found');
      return { notification: updated };
    },
  );
}
