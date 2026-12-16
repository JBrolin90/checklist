import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { seedSwedishCatalog } from '@checklist/db';
import { triggerSyncRequestSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { parseOrThrow, serviceUnavailable } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

export async function registerAdminRoutes(app: FastifyInstance, ctx: ApiContext): Promise<void> {
  app.get(
    '/api/v1/admin/overview',
    { preHandler: requireRole('sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const [users, customers, sites, jobTypes, templates, syncRuns] = await Promise.all([
        ctx.repos.auth.listUsers(actor.tenantId),
        ctx.repos.master.listCustomers(actor.tenantId),
        ctx.repos.master.listSites(actor.tenantId),
        ctx.repos.master.listJobTypes(actor.tenantId),
        ctx.repos.template.listTemplates(actor.tenantId),
        ctx.repos.sync.listSyncRuns(actor.tenantId, 10),
      ]);

      return {
        tenantId: actor.tenantId,
        serverTimestamp: ctx.clock.now().toISOString(),
        counts: {
          users: users.length,
          activeUsers: users.filter((u) => u.isActive).length,
          customers: customers.length,
          sites: sites.length,
          jobTypes: jobTypes.length,
          templates: templates.length,
        },
        hemsSyncConfigured: Boolean(ctx.masterDataSyncProvider),
        recentSyncRuns: syncRuns,
      };
    },
  );

  app.post(
    '/api/v1/sync/hems',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      if (!ctx.masterDataSyncProvider) {
        throw serviceUnavailable('HEMS master-data sync provider is not configured');
      }

      const body = parseOrThrow(triggerSyncRequestSchema, request.body ?? {});
      const result = await ctx.masterDataSyncProvider.sync(actor.tenantId, {
        dryRun: body.dryRun,
        activeWindowDays: body.activeWindowDays,
      });
      return { result };
    },
  );

  app.get(
    '/api/v1/sync/runs',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const runs = await ctx.repos.sync.listSyncRuns(actor.tenantId, 50);
      return { runs };
    },
  );

  app.post(
    '/api/v1/admin/seed-catalog',
    { preHandler: requireRole('sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(z.object({ dryRun: z.boolean().default(false) }), request.body ?? {});
      const summary = await seedSwedishCatalog(ctx.db, actor.tenantId, { dryRun: body.dryRun });
      return { summary };
    },
  );
}
