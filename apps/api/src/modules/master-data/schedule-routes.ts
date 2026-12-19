import type { FastifyInstance } from 'fastify';
import { and, asc, eq } from 'drizzle-orm';
import { employees, siteSchedules, sites } from '@checklist/db';
import {
  createSiteScheduleSchema,
  updateSiteScheduleSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

function mapScheduleRow(
  row: typeof siteSchedules.$inferSelect,
  empNameById: Map<string, string>,
) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    siteId: row.siteId,
    scheduleKind: row.scheduleKind,
    intervalValue: row.intervalValue,
    visitsPerCycle: row.visitsPerCycle ?? null,
    weekdays: row.weekdays ?? [],
    weekOfMonth: row.weekOfMonth ?? null,
    dayOfMonth: row.dayOfMonth ?? null,
    anchorDate: row.anchorDate ?? null,
    defaultStartTime: row.defaultStartTime ?? null,
    defaultDurationMinutes: row.defaultDurationMinutes ?? null,
    defaultEmployeeId: row.defaultEmployeeId ?? null,
    defaultEmployeeName: row.defaultEmployeeId
      ? (empNameById.get(row.defaultEmployeeId) ?? null)
      : null,
    label: row.label ?? null,
    source: row.source,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function registerSiteScheduleRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/site-schedules',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const [rows, empRows] = await Promise.all([
        ctx.db
          .select()
          .from(siteSchedules)
          .where(eq(siteSchedules.tenantId, actor.tenantId))
          .orderBy(asc(siteSchedules.siteId), asc(siteSchedules.createdAt)),
        ctx.db
          .select({ id: employees.id, displayName: employees.displayName })
          .from(employees)
          .where(eq(employees.tenantId, actor.tenantId)),
      ]);
      const empNameById = new Map(empRows.map((e) => [e.id, e.displayName]));
      return { schedules: rows.map((r) => mapScheduleRow(r, empNameById)) };
    },
  );

  app.get(
    '/api/v1/sites/:siteId/schedules',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId } = request.params as { siteId: string };
      assertUuid(siteId, 'siteId');
      const [rows, empRows] = await Promise.all([
        ctx.db
          .select()
          .from(siteSchedules)
          .where(
            and(eq(siteSchedules.tenantId, actor.tenantId), eq(siteSchedules.siteId, siteId)),
          )
          .orderBy(asc(siteSchedules.createdAt)),
        ctx.db
          .select({ id: employees.id, displayName: employees.displayName })
          .from(employees)
          .where(eq(employees.tenantId, actor.tenantId)),
      ]);
      const empNameById = new Map(empRows.map((e) => [e.id, e.displayName]));
      return { schedules: rows.map((r) => mapScheduleRow(r, empNameById)) };
    },
  );

  app.post(
    '/api/v1/sites/:siteId/schedules',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { siteId } = request.params as { siteId: string };
      assertUuid(siteId, 'siteId');
      const body = parseOrThrow(createSiteScheduleSchema, request.body);

      const [site] = await ctx.db
        .select({ id: sites.id })
        .from(sites)
        .where(and(eq(sites.tenantId, actor.tenantId), eq(sites.id, siteId)))
        .limit(1);
      if (!site) throw notFound('Site not found');

      if (body.defaultEmployeeId) {
        const [emp] = await ctx.db
          .select({ id: employees.id })
          .from(employees)
          .where(
            and(eq(employees.tenantId, actor.tenantId), eq(employees.id, body.defaultEmployeeId)),
          )
          .limit(1);
        if (!emp) throw notFound('Default employee not found');
      }

      const [created] = await ctx.db
        .insert(siteSchedules)
        .values({
          tenantId: actor.tenantId,
          siteId,
          scheduleKind: body.scheduleKind,
          intervalValue: body.intervalValue,
          visitsPerCycle: body.visitsPerCycle ?? null,
          weekdays: [...new Set(body.weekdays)].sort((a, b) => a - b),
          weekOfMonth: body.weekOfMonth ?? null,
          dayOfMonth: body.dayOfMonth ?? null,
          anchorDate: body.anchorDate ?? null,
          defaultStartTime: body.defaultStartTime ?? null,
          defaultDurationMinutes: body.defaultDurationMinutes ?? null,
          defaultEmployeeId: body.defaultEmployeeId ?? null,
          label: body.label ?? null,
          source: 'manual',
          isActive: body.isActive,
        })
        .returning();

      const empRows = await ctx.db
        .select({ id: employees.id, displayName: employees.displayName })
        .from(employees)
        .where(eq(employees.tenantId, actor.tenantId));
      return reply
        .status(201)
        .send({ schedule: mapScheduleRow(created!, new Map(empRows.map((e) => [e.id, e.displayName]))) });
    },
  );

  app.patch(
    '/api/v1/site-schedules/:scheduleId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { scheduleId } = request.params as { scheduleId: string };
      assertUuid(scheduleId, 'scheduleId');
      const body = parseOrThrow(updateSiteScheduleSchema, request.body);

      if (body.defaultEmployeeId) {
        const [emp] = await ctx.db
          .select({ id: employees.id })
          .from(employees)
          .where(
            and(eq(employees.tenantId, actor.tenantId), eq(employees.id, body.defaultEmployeeId)),
          )
          .limit(1);
        if (!emp) throw notFound('Default employee not found');
      }

      const [updated] = await ctx.db
        .update(siteSchedules)
        .set({
          ...(body.scheduleKind !== undefined ? { scheduleKind: body.scheduleKind } : {}),
          ...(body.intervalValue !== undefined ? { intervalValue: body.intervalValue } : {}),
          ...(body.visitsPerCycle !== undefined ? { visitsPerCycle: body.visitsPerCycle } : {}),
          ...(body.weekdays !== undefined
            ? { weekdays: [...new Set(body.weekdays)].sort((a, b) => a - b) }
            : {}),
          ...(body.weekOfMonth !== undefined ? { weekOfMonth: body.weekOfMonth } : {}),
          ...(body.dayOfMonth !== undefined ? { dayOfMonth: body.dayOfMonth } : {}),
          ...(body.anchorDate !== undefined ? { anchorDate: body.anchorDate } : {}),
          ...(body.defaultStartTime !== undefined ? { defaultStartTime: body.defaultStartTime } : {}),
          ...(body.defaultDurationMinutes !== undefined
            ? { defaultDurationMinutes: body.defaultDurationMinutes }
            : {}),
          ...(body.defaultEmployeeId !== undefined ? { defaultEmployeeId: body.defaultEmployeeId } : {}),
          ...(body.label !== undefined ? { label: body.label } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
          source: 'manual',
          updatedAt: new Date(),
        })
        .where(and(eq(siteSchedules.tenantId, actor.tenantId), eq(siteSchedules.id, scheduleId)))
        .returning();
      if (!updated) throw notFound('Schedule not found');

      const empRows = await ctx.db
        .select({ id: employees.id, displayName: employees.displayName })
        .from(employees)
        .where(eq(employees.tenantId, actor.tenantId));
      return {
        schedule: mapScheduleRow(updated, new Map(empRows.map((e) => [e.id, e.displayName]))),
      };
    },
  );

  app.delete(
    '/api/v1/site-schedules/:scheduleId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { scheduleId } = request.params as { scheduleId: string };
      assertUuid(scheduleId, 'scheduleId');
      const [deleted] = await ctx.db
        .delete(siteSchedules)
        .where(and(eq(siteSchedules.tenantId, actor.tenantId), eq(siteSchedules.id, scheduleId)))
        .returning({ id: siteSchedules.id });
      if (!deleted) throw notFound('Schedule not found');
      return { deleted: true, scheduleId: deleted.id };
    },
  );
}
