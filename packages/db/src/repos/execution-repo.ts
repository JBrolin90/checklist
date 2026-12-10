import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import {
  jobChecklistItems,
  jobItemEvents,
  jobNotes,
  jobPhotos,
  jobTimeEntries,
  type TimeClockMetadata,
} from '../schema/checklist.js';

export interface AddJobNoteInput {
  jobId: string;
  jobChecklistItemId?: string | null;
  authorUserId: string;
  sourceLanguage: string;
  originalText: string;
}

export interface AddJobPhotoInput {
  jobId: string;
  jobChecklistItemId?: string | null;
  uploadedByUserId: string;
  storageKey: string;
  mimeType?: string;
  sizeBytes: number;
  sha256: string;
}

export function createExecutionRepo(db: ChecklistDb) {
  return {
    async toggleChecklistItem(
      tenantId: string,
      input: { jobId: string; itemId: string; actorUserId: string; isCompleted: boolean },
    ) {
      return db.transaction(async (tx) => {
        const now = new Date();
        const [updated] = await tx
          .update(jobChecklistItems)
          .set({
            isCompleted: input.isCompleted,
            completedByUserId: input.isCompleted ? input.actorUserId : null,
            completedAt: input.isCompleted ? now : null,
            version: sql`${jobChecklistItems.version} + 1`,
            updatedAt: now,
          })
          .where(
            and(
              eq(jobChecklistItems.tenantId, tenantId),
              eq(jobChecklistItems.jobId, input.jobId),
              eq(jobChecklistItems.id, input.itemId),
            ),
          )
          .returning();

        if (!updated) return null;

        const [event] = await tx
          .insert(jobItemEvents)
          .values({
            tenantId,
            jobId: input.jobId,
            jobChecklistItemId: input.itemId,
            actorUserId: input.actorUserId,
            action: input.isCompleted ? 'completed' : 'uncompleted',
            occurredAt: now,
          })
          .returning();

        return { item: updated, event: event! };
      });
    },

    async listItemEvents(tenantId: string, jobId: string) {
      return db
        .select()
        .from(jobItemEvents)
        .where(and(eq(jobItemEvents.tenantId, tenantId), eq(jobItemEvents.jobId, jobId)))
        .orderBy(asc(jobItemEvents.occurredAt));
    },

    async findOpenTimeEntry(tenantId: string, jobId: string, employeeUserId: string) {
      const [row] = await db
        .select()
        .from(jobTimeEntries)
        .where(
          and(
            eq(jobTimeEntries.tenantId, tenantId),
            eq(jobTimeEntries.jobId, jobId),
            eq(jobTimeEntries.employeeUserId, employeeUserId),
            isNull(jobTimeEntries.stoppedAt),
          ),
        )
        .orderBy(desc(jobTimeEntries.startedAt))
        .limit(1);
      return row ?? null;
    },

    async startTimeEntry(
      tenantId: string,
      input: { jobId: string; employeeUserId: string; startedAt?: Date; metadata?: TimeClockMetadata },
    ) {
      const [row] = await db
        .insert(jobTimeEntries)
        .values({
          tenantId,
          jobId: input.jobId,
          employeeUserId: input.employeeUserId,
          startedAt: input.startedAt ?? new Date(),
          startMetadata: input.metadata ?? null,
        })
        .returning();
      return row!;
    },

    async stopTimeEntry(
      tenantId: string,
      entryId: string,
      input: { stoppedAt?: Date; metadata?: TimeClockMetadata },
    ) {
      const now = input.stoppedAt ?? new Date();
      const [row] = await db
        .update(jobTimeEntries)
        .set({
          stoppedAt: now,
          stopMetadata: input.metadata ?? null,
          updatedAt: now,
        })
        .where(and(eq(jobTimeEntries.tenantId, tenantId), eq(jobTimeEntries.id, entryId)))
        .returning();
      return row ?? null;
    },

    async listTimeEntries(tenantId: string, jobId: string) {
      return db
        .select()
        .from(jobTimeEntries)
        .where(and(eq(jobTimeEntries.tenantId, tenantId), eq(jobTimeEntries.jobId, jobId)))
        .orderBy(asc(jobTimeEntries.startedAt));
    },

    async addJobNote(tenantId: string, input: AddJobNoteInput) {
      const [row] = await db
        .insert(jobNotes)
        .values({
          tenantId,
          jobId: input.jobId,
          jobChecklistItemId: input.jobChecklistItemId ?? null,
          authorUserId: input.authorUserId,
          sourceLanguage: input.sourceLanguage,
          originalText: input.originalText,
        })
        .returning();
      return row!;
    },

    async listJobNotes(tenantId: string, jobId: string) {
      return db
        .select()
        .from(jobNotes)
        .where(and(eq(jobNotes.tenantId, tenantId), eq(jobNotes.jobId, jobId)))
        .orderBy(asc(jobNotes.createdAt));
    },

    async addJobPhoto(tenantId: string, input: AddJobPhotoInput) {
      const [row] = await db
        .insert(jobPhotos)
        .values({
          tenantId,
          jobId: input.jobId,
          jobChecklistItemId: input.jobChecklistItemId ?? null,
          uploadedByUserId: input.uploadedByUserId,
          storageKey: input.storageKey,
          mimeType: input.mimeType ?? 'image/jpeg',
          sizeBytes: input.sizeBytes,
          sha256: input.sha256,
        })
        .returning();
      return row!;
    },

    async listJobPhotos(tenantId: string, jobId: string) {
      return db
        .select()
        .from(jobPhotos)
        .where(and(eq(jobPhotos.tenantId, tenantId), eq(jobPhotos.jobId, jobId)))
        .orderBy(asc(jobPhotos.createdAt));
    },
  };
}

export type ExecutionRepo = ReturnType<typeof createExecutionRepo>;
