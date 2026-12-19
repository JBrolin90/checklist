import type { FastifyInstance } from 'fastify';
import { desc, eq } from 'drizzle-orm';
import {
  employeeCustomerLinks,
  employees,
  jobAssignments,
  jobs,
  sites,
} from '@checklist/db';
import type { SiteDispatchHintDto } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

export async function registerDispatchHintsRoute(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/sites/dispatch-hints',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);

      const [siteRows, recentJobs, assignRows, empLinkRows] = await Promise.all([
        ctx.db
          .select({ id: sites.id, customerId: sites.customerId })
          .from(sites)
          .where(eq(sites.tenantId, actor.tenantId)),
        ctx.db
          .select({
            id: jobs.id,
            siteId: jobs.siteId,
            scheduledDate: jobs.scheduledDate,
          })
          .from(jobs)
          .where(eq(jobs.tenantId, actor.tenantId))
          .orderBy(desc(jobs.scheduledDate), desc(jobs.createdAt)),
        ctx.db
          .select({
            jobId: jobAssignments.jobId,
            employeeUserId: jobAssignments.employeeUserId,
          })
          .from(jobAssignments)
          .where(eq(jobAssignments.tenantId, actor.tenantId)),
        ctx.db
          .select({
            customerId: employeeCustomerLinks.customerId,
            employeeId: employeeCustomerLinks.employeeId,
            displayName: employees.displayName,
            lastJobDate: employeeCustomerLinks.lastJobDate,
          })
          .from(employeeCustomerLinks)
          .innerJoin(employees, eq(employeeCustomerLinks.employeeId, employees.id))
          .where(eq(employeeCustomerLinks.tenantId, actor.tenantId))
          .orderBy(desc(employeeCustomerLinks.lastJobDate)),
      ]);

      const usersByJob = new Map<string, string[]>();
      for (const a of assignRows) {
        const list = usersByJob.get(a.jobId) ?? [];
        list.push(a.employeeUserId);
        usersByJob.set(a.jobId, list);
      }

      const lastLiveBySite = new Map<string, { date: string; userIds: string[] }>();
      for (const j of recentJobs) {
        if (lastLiveBySite.has(j.siteId)) continue;
        const userIds = usersByJob.get(j.id) ?? [];
        if (userIds.length > 0) {
          lastLiveBySite.set(j.siteId, { date: j.scheduledDate, userIds });
        }
      }

      const lastHemsByCustomer = new Map<
        string,
        { employeeId: string; displayName: string; date: string | null }
      >();
      for (const row of empLinkRows) {
        if (lastHemsByCustomer.has(row.customerId)) continue;
        lastHemsByCustomer.set(row.customerId, {
          employeeId: row.employeeId,
          displayName: row.displayName,
          date: row.lastJobDate ? row.lastJobDate.toISOString().slice(0, 10) : null,
        });
      }

      const hints: SiteDispatchHintDto[] = siteRows.map((s) => {
        const live = lastLiveBySite.get(s.id);
        const hems = s.customerId ? lastHemsByCustomer.get(s.customerId) : undefined;
        const useLive = live && (!hems?.date || live.date >= hems.date);
        return {
          siteId: s.id,
          lastEmployeeUserIds: useLive ? live.userIds : [],
          lastEmployeeRecordId: useLive ? null : (hems?.employeeId ?? null),
          lastEmployeeName: useLive ? null : (hems?.displayName ?? null),
          lastJobDate: useLive ? live.date : (hems?.date ?? null),
        };
      });

      return { hints };
    },
  );
}
