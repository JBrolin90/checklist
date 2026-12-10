import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import { customers, sites } from '../schema/core.js';
import { jobPhotos, jobs } from '../schema/checklist.js';
import { notifications } from '../schema/system.js';

export interface CreateNotificationInput {
  recipientRole?: string | null;
  recipientUserId?: string | null;
  kind: string;
  title: string;
  body: string;
  entityType?: string | null;
  entityId?: string | null;
}

export function createRetentionRepo(db: ChecklistDb) {
  return {
    async findCustomersDueForWarning(tenantId: string, cutoffDate: Date) {
      return db
        .select()
        .from(customers)
        .where(
          and(
            eq(customers.tenantId, tenantId),
            eq(customers.status, 'active'),
            lte(sql`COALESCE(${customers.lastSessionAt}, ${customers.createdAt})`, cutoffDate),
          ),
        );
    },

    async markCustomerWarned(tenantId: string, customerId: string, warnedAt: Date) {
      const [row] = await db
        .update(customers)
        .set({ status: 'inactivity_warned', inactivityWarnedAt: warnedAt, updatedAt: warnedAt })
        .where(and(eq(customers.tenantId, tenantId), eq(customers.id, customerId)))
        .returning();
      return row ?? null;
    },

    async findCustomersDueForInactivation(tenantId: string, cutoffDate: Date) {
      return db
        .select()
        .from(customers)
        .where(
          and(
            eq(customers.tenantId, tenantId),
            inArray(customers.status, ['active', 'inactivity_warned']),
            lte(sql`COALESCE(${customers.lastSessionAt}, ${customers.createdAt})`, cutoffDate),
          ),
        );
    },

    async markCustomerInactive(
      tenantId: string,
      customerId: string,
      inactivatedAt: Date,
      purgeAfterAt: Date,
    ) {
      const [row] = await db
        .update(customers)
        .set({
          status: 'inactive',
          inactivatedAt,
          purgeAfterAt,
          updatedAt: inactivatedAt,
        })
        .where(and(eq(customers.tenantId, tenantId), eq(customers.id, customerId)))
        .returning();
      return row ?? null;
    },

    async reactivateCustomer(tenantId: string, customerId: string, at: Date = new Date()) {
      const [row] = await db
        .update(customers)
        .set({
          status: 'active',
          lastSessionAt: at,
          inactivityWarnedAt: null,
          inactivatedAt: null,
          purgeAfterAt: null,
          updatedAt: at,
        })
        .where(and(eq(customers.tenantId, tenantId), eq(customers.id, customerId)))
        .returning();
      return row ?? null;
    },

    async findCustomersDueForPurge(tenantId: string, now: Date) {
      return db
        .select()
        .from(customers)
        .where(
          and(
            eq(customers.tenantId, tenantId),
            eq(customers.status, 'inactive'),
            lte(customers.purgeAfterAt, now),
          ),
        );
    },

    async listPhotoStorageKeysForCustomer(tenantId: string, customerId: string): Promise<string[]> {
      const rows = await db
        .select({ storageKey: jobPhotos.storageKey })
        .from(jobPhotos)
        .innerJoin(jobs, eq(jobPhotos.jobId, jobs.id))
        .innerJoin(sites, eq(jobs.siteId, sites.id))
        .where(and(eq(jobPhotos.tenantId, tenantId), eq(sites.customerId, customerId)));
      return rows.map((r) => r.storageKey);
    },

    async purgeCustomerData(tenantId: string, customerId: string, purgedAt: Date) {
      return db.transaction(async (tx) => {
        const customerSites = await tx
          .select({ id: sites.id })
          .from(sites)
          .where(and(eq(sites.tenantId, tenantId), eq(sites.customerId, customerId)));
        const siteIds = customerSites.map((s) => s.id);

        if (siteIds.length > 0) {
          await tx
            .delete(jobs)
            .where(and(eq(jobs.tenantId, tenantId), inArray(jobs.siteId, siteIds)));
          await tx
            .update(sites)
            .set({ name: 'Purged Site', address: '', isActive: false, updatedAt: purgedAt })
            .where(and(eq(sites.tenantId, tenantId), inArray(sites.id, siteIds)));
        }

        const [row] = await tx
          .update(customers)
          .set({
            status: 'purged',
            name: `Purged Customer (${customerId.slice(0, 8)})`,
            updatedAt: purgedAt,
          })
          .where(and(eq(customers.tenantId, tenantId), eq(customers.id, customerId)))
          .returning();

        return row ?? null;
      });
    },

    async createNotification(tenantId: string, input: CreateNotificationInput) {
      const [row] = await db
        .insert(notifications)
        .values({
          tenantId,
          recipientRole: input.recipientRole ?? null,
          recipientUserId: input.recipientUserId ?? null,
          kind: input.kind,
          title: input.title,
          body: input.body,
          entityType: input.entityType ?? null,
          entityId: input.entityId ?? null,
        })
        .returning();
      return row!;
    },

    async listNotifications(tenantId: string, recipientRole?: string) {
      const cond = recipientRole
        ? and(eq(notifications.tenantId, tenantId), eq(notifications.recipientRole, recipientRole))
        : eq(notifications.tenantId, tenantId);
      return db.select().from(notifications).where(cond).orderBy(desc(notifications.createdAt));
    },

    async markNotificationRead(tenantId: string, notificationId: string) {
      const [row] = await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.tenantId, tenantId), eq(notifications.id, notificationId)))
        .returning();
      return row ?? null;
    },
  };
}

export type RetentionRepo = ReturnType<typeof createRetentionRepo>;
