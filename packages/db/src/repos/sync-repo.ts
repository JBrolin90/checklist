import { and, desc, eq } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import { syncRuns, type SyncRunStatus } from '../schema/system.js';

export function createSyncRepo(db: ChecklistDb) {
  return {
    async startSyncRun(
      tenantId: string,
      input: { externalSource: string; dryRun: boolean },
    ) {
      const [row] = await db
        .insert(syncRuns)
        .values({
          tenantId,
          externalSource: input.externalSource,
          dryRun: input.dryRun,
          status: 'running',
        })
        .returning();
      return row!;
    },

    async finishSyncRun(
      tenantId: string,
      runId: string,
      input: {
        status: Exclude<SyncRunStatus, 'running'>;
        summary?: Record<string, unknown> | null;
        errorMessage?: string | null;
      },
    ) {
      const [row] = await db
        .update(syncRuns)
        .set({
          status: input.status,
          summary: input.summary ?? null,
          errorMessage: input.errorMessage ?? null,
          finishedAt: new Date(),
        })
        .where(and(eq(syncRuns.tenantId, tenantId), eq(syncRuns.id, runId)))
        .returning();
      return row ?? null;
    },

    async listSyncRuns(tenantId: string, limit = 20) {
      return db
        .select()
        .from(syncRuns)
        .where(eq(syncRuns.tenantId, tenantId))
        .orderBy(desc(syncRuns.startedAt))
        .limit(limit);
    },
  };
}

export type SyncRepo = ReturnType<typeof createSyncRepo>;
