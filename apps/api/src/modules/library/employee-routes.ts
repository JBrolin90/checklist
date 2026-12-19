import type { FastifyInstance } from 'fastify';
import { and, desc, eq } from 'drizzle-orm';
import {
  customers,
  employeeCustomerLinks,
  jobAssignments,
  jobs,
  sites,
} from '@checklist/db';
import {
  createEmployeeRecordSchema,
  updateEmployeeRecordSchema,
  type EmployeeCustomerSummaryDto,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

export async function registerEmployeeRecordRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/employee-records',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const [records, allUsers, linkRows] = await Promise.all([
        ctx.repos.library.listEmployeeRecords(actor.tenantId),
        ctx.repos.auth.listUsers(actor.tenantId),
        ctx.db
          .select({
            employeeId: employeeCustomerLinks.employeeId,
            customerId: employeeCustomerLinks.customerId,
          })
          .from(employeeCustomerLinks)
          .where(eq(employeeCustomerLinks.tenantId, actor.tenantId)),
      ]);

      const usersByEmp = new Map<string, string[]>();
      const empByUser = new Map<string, string>();
      for (const u of allUsers) {
        if (u.employeeId) {
          empByUser.set(u.id, u.employeeId);
          const arr = usersByEmp.get(u.employeeId) ?? [];
          arr.push(u.id);
          usersByEmp.set(u.employeeId, arr);
        }
      }

      const customersByEmp = new Map<string, Set<string>>();
      for (const l of linkRows) {
        const set = customersByEmp.get(l.employeeId) ?? new Set<string>();
        set.add(l.customerId);
        customersByEmp.set(l.employeeId, set);
      }

      // Augment with any live jobs assigned to linked users
      const liveRows = await ctx.db
        .select({
          employeeUserId: jobAssignments.employeeUserId,
          customerId: sites.customerId,
          scheduledDate: jobs.scheduledDate,
          estimatedMinutes: jobs.estimatedMinutes,
        })
        .from(jobAssignments)
        .innerJoin(jobs, eq(jobAssignments.jobId, jobs.id))
        .innerJoin(sites, eq(jobs.siteId, sites.id))
        .where(eq(jobAssignments.tenantId, actor.tenantId));

      const liveLastDate = new Map<string, Date>();
      const liveHours30d = new Map<string, number>();
      const cutoff30dMs = Date.now() - 30 * 24 * 60 * 60 * 1000;

      for (const row of liveRows) {
        const empId = empByUser.get(row.employeeUserId);
        if (!empId) continue;
        if (row.customerId) {
          const set = customersByEmp.get(empId) ?? new Set<string>();
          set.add(row.customerId);
          customersByEmp.set(empId, set);
        }
        const dt = row.scheduledDate ? new Date(`${row.scheduledDate}T00:00:00.000Z`) : null;
        if (dt && Number.isFinite(dt.getTime())) {
          const prev = liveLastDate.get(empId);
          if (!prev || dt > prev) liveLastDate.set(empId, dt);
          if (dt.getTime() >= cutoff30dMs) {
            liveHours30d.set(empId, (liveHours30d.get(empId) ?? 0) + (row.estimatedMinutes ?? 0) / 60);
          }
        }
      }

      return {
        employees: records.map((r) => {
          const syncDate = r.lastJobDate ?? null;
          const liveDate = liveLastDate.get(r.id) ?? null;
          const effectiveLastDate =
            syncDate && liveDate ? (liveDate > syncDate ? liveDate : syncDate) : (liveDate ?? syncDate);
          const syncHours = Number(r.hoursPerMonth ?? 0);
          const extraHours = liveHours30d.get(r.id) ?? 0;
          const effectiveHours = Math.round(Math.max(syncHours, extraHours) * 100) / 100;

          return {
            ...r,
            lastJobDate: effectiveLastDate ? effectiveLastDate.toISOString() : null,
            hoursPerMonth: effectiveHours,
            customerCount: customersByEmp.get(r.id)?.size ?? 0,
            linkedUserIds: usersByEmp.get(r.id) ?? [],
            createdAt: r.createdAt.toISOString(),
          };
        }),
      };
    },
  );

  app.get(
    '/api/v1/employee-records/:employeeId/customers',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { employeeId } = request.params as { employeeId: string };
      assertUuid(employeeId, 'employeeId');
      const emp = await ctx.repos.library.findEmployeeRecordById(actor.tenantId, employeeId);
      if (!emp) throw notFound('Employee record not found');

      const [linkRows, allUsers] = await Promise.all([
        ctx.db
          .select({
            customerId: customers.id,
            customerName: customers.name,
            customerStatus: customers.status,
            lastJobDate: employeeCustomerLinks.lastJobDate,
            visitCount: employeeCustomerLinks.visitCount,
            hoursLast30d: employeeCustomerLinks.hoursLast30d,
          })
          .from(employeeCustomerLinks)
          .innerJoin(customers, eq(employeeCustomerLinks.customerId, customers.id))
          .where(
            and(
              eq(employeeCustomerLinks.tenantId, actor.tenantId),
              eq(employeeCustomerLinks.employeeId, employeeId),
            ),
          )
          .orderBy(desc(employeeCustomerLinks.lastJobDate), customers.name),
        ctx.repos.auth.listUsers(actor.tenantId),
      ]);

      const merged = new Map<string, EmployeeCustomerSummaryDto>();
      for (const row of linkRows) {
        merged.set(row.customerId, {
          customerId: row.customerId,
          customerName: row.customerName,
          customerStatus: row.customerStatus,
          lastJobDate: row.lastJobDate ? row.lastJobDate.toISOString() : null,
          visitCount: row.visitCount,
          hoursLast30d: Number(row.hoursLast30d ?? 0),
        });
      }

      const empUserIds = new Set(
        allUsers.filter((u) => u.employeeId === employeeId).map((u) => u.id),
      );
      if (empUserIds.size > 0) {
        const liveRows = await ctx.db
          .select({
            employeeUserId: jobAssignments.employeeUserId,
            customerId: customers.id,
            customerName: customers.name,
            customerStatus: customers.status,
            scheduledDate: jobs.scheduledDate,
            estimatedMinutes: jobs.estimatedMinutes,
          })
          .from(jobAssignments)
          .innerJoin(jobs, eq(jobAssignments.jobId, jobs.id))
          .innerJoin(sites, eq(jobs.siteId, sites.id))
          .innerJoin(customers, eq(sites.customerId, customers.id))
          .where(eq(jobAssignments.tenantId, actor.tenantId));

        for (const row of liveRows) {
          if (!empUserIds.has(row.employeeUserId) || !row.customerId) continue;
          const prev = merged.get(row.customerId);
          const iso = row.scheduledDate ? `${row.scheduledDate}T00:00:00.000Z` : null;
          if (!prev) {
            merged.set(row.customerId, {
              customerId: row.customerId,
              customerName: row.customerName,
              customerStatus: row.customerStatus,
              lastJobDate: iso,
              visitCount: 1,
              hoursLast30d: Math.round(((row.estimatedMinutes ?? 0) / 60) * 100) / 100,
            });
          } else if (iso && (!prev.lastJobDate || iso > prev.lastJobDate)) {
            prev.lastJobDate = iso;
          }
        }
      }

      const list = [...merged.values()].sort((a, b) => {
        if (a.lastJobDate && b.lastJobDate) return b.lastJobDate.localeCompare(a.lastJobDate);
        if (a.lastJobDate) return -1;
        if (b.lastJobDate) return 1;
        return a.customerName.localeCompare(b.customerName, 'sv');
      });
      return { customers: list };
    },
  );

  app.post(
    '/api/v1/employee-records',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createEmployeeRecordSchema, request.body);
      const record = await ctx.repos.library.createEmployeeRecord(actor.tenantId, body);
      return reply.status(201).send({
        employee: {
          ...record,
          lastJobDate: record.lastJobDate ? record.lastJobDate.toISOString() : null,
          hoursPerMonth: Number(record.hoursPerMonth ?? 0),
          customerCount: 0,
          linkedUserIds: [],
          createdAt: record.createdAt.toISOString(),
        },
      });
    },
  );

  app.patch(
    '/api/v1/employee-records/:employeeId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { employeeId } = request.params as { employeeId: string };
      assertUuid(employeeId, 'employeeId');
      const body = parseOrThrow(updateEmployeeRecordSchema, request.body);
      const updated = await ctx.repos.library.updateEmployeeRecord(actor.tenantId, employeeId, body);
      if (!updated) throw notFound('Employee record not found');
      return {
        employee: {
          ...updated,
          lastJobDate: updated.lastJobDate ? updated.lastJobDate.toISOString() : null,
          hoursPerMonth: Number(updated.hoursPerMonth ?? 0),
          createdAt: updated.createdAt.toISOString(),
        },
      };
    },
  );
}
