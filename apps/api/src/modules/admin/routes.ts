import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { seedSwedishCatalog, type syncRuns } from '@checklist/db';
import { HemsEconSyncProvider } from '@checklist/hems-sync';
import {
  triggerSyncRequestSchema,
  updateTenantDurationSettingsSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { parseOrThrow, serviceUnavailable } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { registerAdminHemsRoutes, resolveTenantHemsConfig } from './hems-config.js';

function serializeSyncRun(r: typeof syncRuns.$inferSelect) {
  return {
    id: r.id,
    tenantId: r.tenantId,
    source: r.externalSource,
    externalSource: r.externalSource,
    dryRun: r.dryRun,
    status: r.status,
    summary: r.summary ?? null,
    errorMessage: r.errorMessage ?? null,
    startedAt: r.startedAt.toISOString(),
    finishedAt: r.finishedAt?.toISOString() ?? null,
  };
}

export async function registerAdminRoutes(app: FastifyInstance, ctx: ApiContext): Promise<void> {
  app.get(
    '/api/v1/admin/overview',
    { preHandler: requireRole('sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const [users, customers, employees, sites, jobTypes, templates, runs, hemsResolved] =
        await Promise.all([
          ctx.repos.auth.listUsers(actor.tenantId),
          ctx.repos.master.listCustomers(actor.tenantId),
          ctx.repos.library.listEmployeeRecords(actor.tenantId),
          ctx.repos.master.listSites(actor.tenantId),
          ctx.repos.master.listJobTypes(actor.tenantId),
          ctx.repos.template.listTemplates(actor.tenantId),
          ctx.repos.sync.listSyncRuns(actor.tenantId, 10),
          resolveTenantHemsConfig(ctx, actor.tenantId),
        ]);

      const customerIds = new Set(customers.map((c) => c.id));
      const employeeIds = new Set(employees.map((e) => e.id));
      const connectedCustomers = new Set(
        users.filter((u) => u.customerId && customerIds.has(u.customerId)).map((u) => u.customerId!),
      ).size;
      const connectedEmployees = new Set(
        users.filter((u) => u.employeeId && employeeIds.has(u.employeeId)).map((u) => u.employeeId!),
      ).size;

      return {
        tenantId: actor.tenantId,
        serverTimestamp: ctx.clock.now().toISOString(),
        counts: {
          users: users.length,
          activeUsers: users.filter((u) => u.isActive).length,
          customers: customers.length,
          connectedCustomers,
          employees: employees.length,
          connectedEmployees,
          sites: sites.length,
          jobTypes: jobTypes.length,
          templates: templates.length,
        },
        hemsSyncConfigured: Boolean(hemsResolved.config || ctx.masterDataSyncProvider),
        recentSyncRuns: runs.map(serializeSyncRun),
      };
    },
  );

  app.post(
    '/api/v1/sync/hems',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(triggerSyncRequestSchema, request.body ?? {});
      const resolved = await resolveTenantHemsConfig(ctx, actor.tenantId);

      if (resolved.source === 'db' && resolved.config) {
        const provider = new HemsEconSyncProvider({ db: ctx.db, hemsConfig: resolved.config });
        const summary = await provider.sync(actor.tenantId, {
          dryRun: body.dryRun,
          activeWindowDays: body.activeWindowDays,
        });
        return {
          result: { dryRun: summary.dryRun, summary: summary as unknown as Record<string, unknown> },
        };
      }

      if (ctx.masterDataSyncProvider) {
        const result = await ctx.masterDataSyncProvider.sync(actor.tenantId, {
          dryRun: body.dryRun,
          activeWindowDays: body.activeWindowDays,
        });
        return { result };
      }

      if (resolved.config) {
        const provider = new HemsEconSyncProvider({ db: ctx.db, hemsConfig: resolved.config });
        const summary = await provider.sync(actor.tenantId, {
          dryRun: body.dryRun,
          activeWindowDays: body.activeWindowDays,
        });
        return {
          result: { dryRun: summary.dryRun, summary: summary as unknown as Record<string, unknown> },
        };
      }

      throw serviceUnavailable('HEMS master-data sync provider is not configured');
    },
  );

  app.get(
    '/api/v1/sync/runs',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const runs = await ctx.repos.sync.listSyncRuns(actor.tenantId, 50);
      return { runs: runs.map(serializeSyncRun) };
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

  app.get(
    '/api/v1/admin/settings/duration',
    { preHandler: requireRole('sys_admin', 'ops_lead') },
    async (request) => {
      const actor = getAuthUser(request);
      const tenant = await ctx.repos.auth.findTenantById(actor.tenantId);
      return {
        settings: {
          baselineOccupants: tenant?.baselineOccupants ?? 2,
          extraMinutesPerOccupant: tenant?.extraMinutesPerOccupant ?? 5,
          extraMinutesPerPet: tenant?.extraMinutesPerPet ?? 10,
        },
      };
    },
  );

  app.put(
    '/api/v1/admin/settings/duration',
    { preHandler: requireRole('sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(updateTenantDurationSettingsSchema, request.body);
      const updated = await ctx.repos.auth.updateTenantDurationSettings(actor.tenantId, body);
      return {
        settings: {
          baselineOccupants: updated?.baselineOccupants ?? body.baselineOccupants,
          extraMinutesPerOccupant: updated?.extraMinutesPerOccupant ?? body.extraMinutesPerOccupant,
          extraMinutesPerPet: updated?.extraMinutesPerPet ?? body.extraMinutesPerPet,
        },
      };
    },
  );

  await registerAdminHemsRoutes(app, ctx);
}
