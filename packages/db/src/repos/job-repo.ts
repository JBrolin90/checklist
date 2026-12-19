import { and, asc, eq, inArray, or } from 'drizzle-orm';
import type { ChecklistItemOrigin, FrequencyType, JobPriceSnapshotDto } from '@checklist/shared';
import type { ChecklistDb } from '../client.js';
import {
  jobAssignments,
  jobChecklistItems,
  jobs,
  type JobStatus,
} from '../schema/checklist.js';
import { sites } from '../schema/core.js';

export interface CreateJobInput {
  siteId: string;
  jobTypeId: string;
  templateId?: string | null;
  scheduledDate: string;
  scheduledStartTime?: string | null;
  scheduledStartAt?: Date | null;
  requiresSignoff?: boolean;
  visitNumber?: number;
}

export interface SnapshotItemInput {
  itemKey: string;
  sectionName?: string | null;
  siteRoomId?: string | null;
  roomLabel?: string | null;
  floor?: number | null;
  sourceLanguage: string;
  sourceText: string;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType;
  estimatedMinutes?: number;
  origin?: ChecklistItemOrigin;
  addonId?: string | null;
  sortOrder: number;
}

export interface SnapshotMetadataInput {
  estimatedMinutes?: number;
  priceSnapshot?: JobPriceSnapshotDto | null;
}

export function createJobRepo(db: ChecklistDb) {
  return {
    async createJob(tenantId: string, input: CreateJobInput) {
      const [row] = await db
        .insert(jobs)
        .values({
          tenantId,
          siteId: input.siteId,
          jobTypeId: input.jobTypeId,
          templateId: input.templateId ?? null,
          scheduledDate: input.scheduledDate,
          scheduledStartTime: input.scheduledStartTime ?? null,
          scheduledStartAt: input.scheduledStartAt ?? null,
          requiresSignoff: input.requiresSignoff ?? false,
          visitNumber: input.visitNumber ?? 1,
        })
        .returning();
      return row!;
    },

    async findJobById(tenantId: string, jobId: string) {
      const [row] = await db
        .select()
        .from(jobs)
        .where(and(eq(jobs.tenantId, tenantId), eq(jobs.id, jobId)))
        .limit(1);
      return row ?? null;
    },

    async findDuplicateActiveJob(
      tenantId: string,
      params: {
        siteId: string;
        jobTypeId: string;
        scheduledDate: string;
        scheduledStartTime: string;
      },
    ) {
      const [row] = await db
        .select()
        .from(jobs)
        .where(
          and(
            eq(jobs.tenantId, tenantId),
            eq(jobs.siteId, params.siteId),
            eq(jobs.jobTypeId, params.jobTypeId),
            eq(jobs.scheduledDate, params.scheduledDate),
            eq(jobs.scheduledStartTime, params.scheduledStartTime),
            inArray(jobs.status, ['scheduled', 'in_progress', 'awaiting_signoff']),
          ),
        )
        .limit(1);
      return row ?? null;
    },

    async deleteJob(tenantId: string, jobId: string): Promise<boolean> {
      const [row] = await db
        .delete(jobs)
        .where(and(eq(jobs.tenantId, tenantId), eq(jobs.id, jobId)))
        .returning({ id: jobs.id });
      return Boolean(row);
    },

    async listJobsByDate(tenantId: string, scheduledDate: string) {
      return db
        .select()
        .from(jobs)
        .where(and(eq(jobs.tenantId, tenantId), eq(jobs.scheduledDate, scheduledDate)))
        .orderBy(asc(jobs.scheduledStartTime), asc(jobs.createdAt));
    },

    async listActiveAndTodayJobs(tenantId: string, todayIso: string) {
      return db
        .select()
        .from(jobs)
        .where(
          and(
            eq(jobs.tenantId, tenantId),
            or(
              inArray(jobs.status, ['scheduled', 'in_progress', 'awaiting_signoff']),
              and(eq(jobs.status, 'completed'), eq(jobs.scheduledDate, todayIso)),
            ),
          ),
        )
        .orderBy(asc(jobs.scheduledDate), asc(jobs.scheduledStartTime), asc(jobs.createdAt));
    },

    async listJobsForEmployeeOnDate(tenantId: string, employeeUserId: string, scheduledDate: string) {
      const rows = await db
        .select({ job: jobs })
        .from(jobs)
        .innerJoin(jobAssignments, eq(jobAssignments.jobId, jobs.id))
        .where(
          and(
            eq(jobs.tenantId, tenantId),
            eq(jobAssignments.tenantId, tenantId),
            eq(jobAssignments.employeeUserId, employeeUserId),
            eq(jobs.scheduledDate, scheduledDate),
          ),
        )
        .orderBy(asc(jobs.scheduledStartTime), asc(jobs.createdAt));
      return rows.map((r) => r.job);
    },

    async listJobsForCustomer(tenantId: string, customerId: string) {
      const customerSites = await db
        .select({ id: sites.id })
        .from(sites)
        .where(and(eq(sites.tenantId, tenantId), eq(sites.customerId, customerId)));
      const siteIds = customerSites.map((s) => s.id);
      if (siteIds.length === 0) return [];
      return db
        .select()
        .from(jobs)
        .where(and(eq(jobs.tenantId, tenantId), inArray(jobs.siteId, siteIds)))
        .orderBy(asc(jobs.scheduledDate), asc(jobs.createdAt));
    },

    async assignEmployees(tenantId: string, jobId: string, employeeUserIds: string[]) {
      if (employeeUserIds.length === 0) return [];
      return db
        .insert(jobAssignments)
        .values(employeeUserIds.map((employeeUserId) => ({ tenantId, jobId, employeeUserId })))
        .onConflictDoNothing()
        .returning();
    },

    async listJobAssignments(tenantId: string, jobId: string) {
      return db
        .select()
        .from(jobAssignments)
        .where(and(eq(jobAssignments.tenantId, tenantId), eq(jobAssignments.jobId, jobId)));
    },

    async isEmployeeAssigned(tenantId: string, jobId: string, employeeUserId: string) {
      const [row] = await db
        .select({ id: jobAssignments.id })
        .from(jobAssignments)
        .where(
          and(
            eq(jobAssignments.tenantId, tenantId),
            eq(jobAssignments.jobId, jobId),
            eq(jobAssignments.employeeUserId, employeeUserId),
          ),
        )
        .limit(1);
      return Boolean(row);
    },

    async updateJobStatus(
      tenantId: string,
      jobId: string,
      status: JobStatus,
      timestamps?: Partial<{ startedAt: Date; completedAt: Date }>,
    ) {
      const [row] = await db
        .update(jobs)
        .set({ status, ...timestamps, updatedAt: new Date() })
        .where(and(eq(jobs.tenantId, tenantId), eq(jobs.id, jobId)))
        .returning();
      return row ?? null;
    },

    async recordCustomerSignoff(tenantId: string, jobId: string, customerUserId: string) {
      const now = new Date();
      const [row] = await db
        .update(jobs)
        .set({
          status: 'completed',
          signedOffByUserId: customerUserId,
          signedOffAt: now,
          completedAt: now,
          updatedAt: now,
        })
        .where(and(eq(jobs.tenantId, tenantId), eq(jobs.id, jobId)))
        .returning();
      return row ?? null;
    },

    async createChecklistSnapshot(
      tenantId: string,
      jobId: string,
      items: SnapshotItemInput[],
      meta?: SnapshotMetadataInput,
    ) {
      return db.transaction(async (tx) => {
        const now = new Date();
        const inserted =
          items.length === 0
            ? []
            : await tx
                .insert(jobChecklistItems)
                .values(
                  items.map((item) => ({
                    tenantId,
                    jobId,
                    itemKey: item.itemKey,
                    sectionName: item.sectionName ?? null,
                    siteRoomId: item.siteRoomId ?? null,
                    roomLabel: item.roomLabel ?? null,
                    floor: item.floor ?? null,
                    sourceLanguage: item.sourceLanguage,
                    sourceText: item.sourceText,
                    instructions: item.instructions ?? null,
                    prerequisites: item.prerequisites ?? null,
                    frequencyType: item.frequencyType ?? 'every_visit',
                    estimatedMinutes: item.estimatedMinutes ?? 0,
                    origin: item.origin ?? 'base',
                    addonId: item.addonId ?? null,
                    sortOrder: item.sortOrder,
                  })),
                )
                .returning();

        await tx
          .update(jobs)
          .set({
            snapshotGeneratedAt: now,
            ...(meta?.estimatedMinutes !== undefined ? { estimatedMinutes: meta.estimatedMinutes } : {}),
            ...(meta?.priceSnapshot !== undefined ? { priceSnapshot: meta.priceSnapshot } : {}),
            updatedAt: now,
          })
          .where(and(eq(jobs.tenantId, tenantId), eq(jobs.id, jobId)));

        return inserted;
      });
    },

    async listChecklistItems(tenantId: string, jobId: string) {
      return db
        .select()
        .from(jobChecklistItems)
        .where(and(eq(jobChecklistItems.tenantId, tenantId), eq(jobChecklistItems.jobId, jobId)))
        .orderBy(asc(jobChecklistItems.sortOrder));
    },
  };
}

export type JobRepo = ReturnType<typeof createJobRepo>;
