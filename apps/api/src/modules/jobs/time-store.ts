import type { ExecutionRepo } from '@checklist/db';
import type { ClockEventMetadata, TimeEntry, TimeEntryStore } from '@checklist/time-tracking';

const DEFAULT_META: ClockEventMetadata = { source: 'manual_mobile' };

function mapRowToTimeEntry(row: {
  id: string;
  tenantId: string;
  jobId: string;
  employeeUserId: string;
  startedAt: Date;
  stoppedAt: Date | null;
  startMetadata: ClockEventMetadata | null;
  stopMetadata: ClockEventMetadata | null;
}): TimeEntry {
  return {
    id: row.id,
    tenantId: row.tenantId,
    jobId: row.jobId,
    employeeUserId: row.employeeUserId,
    startedAt: row.startedAt.toISOString(),
    stoppedAt: row.stoppedAt ? row.stoppedAt.toISOString() : null,
    startMeta: row.startMetadata ?? DEFAULT_META,
    stopMeta: row.stopMetadata ?? null,
  };
}

export class DbTimeEntryStore implements TimeEntryStore {
  private readonly repo: ExecutionRepo;

  constructor(repo: ExecutionRepo) {
    this.repo = repo;
  }

  async findActive(
    tenantId: string,
    jobId: string,
    employeeUserId: string,
  ): Promise<TimeEntry | null> {
    const row = await this.repo.findOpenTimeEntry(tenantId, jobId, employeeUserId);
    return row ? mapRowToTimeEntry(row) : null;
  }

  async create(entry: TimeEntry): Promise<TimeEntry> {
    const row = await this.repo.startTimeEntry(entry.tenantId, {
      jobId: entry.jobId,
      employeeUserId: entry.employeeUserId,
      startedAt: new Date(entry.startedAt),
      metadata: entry.startMeta,
    });
    return mapRowToTimeEntry(row);
  }

  async update(entry: TimeEntry): Promise<TimeEntry> {
    const row = await this.repo.stopTimeEntry(entry.tenantId, entry.id, {
      stoppedAt: entry.stoppedAt ? new Date(entry.stoppedAt) : new Date(),
      metadata: entry.stopMeta ?? undefined,
    });
    if (!row) {
      throw new Error(`Time entry "${entry.id}" not found`);
    }
    return mapRowToTimeEntry(row);
  }

  async listByJob(tenantId: string, jobId: string): Promise<TimeEntry[]> {
    const rows = await this.repo.listTimeEntries(tenantId, jobId);
    return rows.map(mapRowToTimeEntry);
  }
}
