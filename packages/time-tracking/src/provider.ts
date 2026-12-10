import { randomUUID } from 'node:crypto';
import type {
  ClockEventMetadata,
  TimeEntry,
  TimeEntryStore,
  TimeTrackingProvider,
} from './types.js';

export class ActiveTimeSessionExistsError extends Error {
  readonly code = 'ACTIVE_TIME_SESSION_EXISTS';

  constructor(jobId: string, employeeUserId: string) {
    super(`Employee "${employeeUserId}" already has an active time session for job "${jobId}"`);
    this.name = 'ActiveTimeSessionExistsError';
  }
}

export class NoActiveTimeSessionError extends Error {
  readonly code = 'NO_ACTIVE_TIME_SESSION';

  constructor(jobId: string, employeeUserId: string) {
    super(`No active time session found for employee "${employeeUserId}" on job "${jobId}"`);
    this.name = 'NoActiveTimeSessionError';
  }
}

function cloneMetadata(meta: ClockEventMetadata): ClockEventMetadata {
  return {
    source: meta.source,
    ...(meta.location ? { location: { ...meta.location } } : {}),
    ...(meta.note !== undefined ? { note: meta.note } : {}),
  };
}

function cloneEntry(entry: TimeEntry): TimeEntry {
  return {
    ...entry,
    startMeta: cloneMetadata(entry.startMeta),
    stopMeta: entry.stopMeta ? cloneMetadata(entry.stopMeta) : null,
  };
}

export class InMemoryTimeEntryStore implements TimeEntryStore {
  private readonly entries = new Map<string, TimeEntry>();

  async findActive(
    tenantId: string,
    jobId: string,
    employeeUserId: string,
  ): Promise<TimeEntry | null> {
    for (const entry of this.entries.values()) {
      if (
        entry.tenantId === tenantId &&
        entry.jobId === jobId &&
        entry.employeeUserId === employeeUserId &&
        entry.stoppedAt === null
      ) {
        return cloneEntry(entry);
      }
    }
    return null;
  }

  async create(entry: TimeEntry): Promise<TimeEntry> {
    const copy = cloneEntry(entry);
    this.entries.set(copy.id, copy);
    return cloneEntry(copy);
  }

  async update(entry: TimeEntry): Promise<TimeEntry> {
    if (!this.entries.has(entry.id)) {
      throw new Error(`TimeEntry "${entry.id}" does not exist`);
    }
    const copy = cloneEntry(entry);
    this.entries.set(copy.id, copy);
    return cloneEntry(copy);
  }

  async listByJob(tenantId: string, jobId: string): Promise<TimeEntry[]> {
    const matched: TimeEntry[] = [];
    for (const entry of this.entries.values()) {
      if (entry.tenantId === tenantId && entry.jobId === jobId) {
        matched.push(cloneEntry(entry));
      }
    }
    matched.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    return matched;
  }
}

export interface DefaultTimeTrackingOptions {
  now?: () => Date;
  generateId?: () => string;
}

export class DefaultTimeTrackingProvider implements TimeTrackingProvider {
  private readonly store: TimeEntryStore;
  private readonly now: () => Date;
  private readonly generateId: () => string;

  constructor(store: TimeEntryStore, options?: DefaultTimeTrackingOptions) {
    this.store = store;
    this.now = options?.now ?? (() => new Date());
    this.generateId = options?.generateId ?? (() => randomUUID());
  }

  async startSession(
    tenantId: string,
    jobId: string,
    employeeUserId: string,
    meta: ClockEventMetadata,
  ): Promise<TimeEntry> {
    const existing = await this.store.findActive(tenantId, jobId, employeeUserId);
    if (existing) {
      throw new ActiveTimeSessionExistsError(jobId, employeeUserId);
    }

    const entry: TimeEntry = {
      id: this.generateId(),
      tenantId,
      jobId,
      employeeUserId,
      startedAt: this.now().toISOString(),
      stoppedAt: null,
      startMeta: cloneMetadata(meta),
      stopMeta: null,
    };

    return this.store.create(entry);
  }

  async stopSession(
    tenantId: string,
    jobId: string,
    employeeUserId: string,
    meta: ClockEventMetadata,
  ): Promise<TimeEntry> {
    const active = await this.store.findActive(tenantId, jobId, employeeUserId);
    if (!active) {
      throw new NoActiveTimeSessionError(jobId, employeeUserId);
    }

    const updated: TimeEntry = {
      ...active,
      stoppedAt: this.now().toISOString(),
      stopMeta: cloneMetadata(meta),
    };

    return this.store.update(updated);
  }

  async listEntries(tenantId: string, jobId: string): Promise<TimeEntry[]> {
    return this.store.listByJob(tenantId, jobId);
  }
}
