import { describe, expect, it } from 'vitest';
import {
  computePurgePlan,
  PHOTO_RETENTION_MS,
  type PhotoManifestEntry,
} from './services/photo-sandbox';

const HOUR_MS = 60 * 60 * 1000;

function makeEntry(overrides: Partial<PhotoManifestEntry>): PhotoManifestEntry {
  return {
    photoId: 'p-1',
    localUri: 'file:///sandbox/checklist_photos/p-1.jpg',
    jobId: 'job-1',
    jobChecklistItemId: null,
    capturedAt: '2026-06-01T08:00:00.000Z',
    syncedAt: null,
    ...overrides,
  };
}

describe('BYOD photo sandbox computePurgePlan', () => {
  const nowMs = Date.parse('2026-06-05T12:00:00.000Z');

  it('NEVER deletes unsynced photos (syncedAt === null) even when older than 48 hours', () => {
    const oldUnsynced = makeEntry({
      photoId: 'unsynced-old',
      capturedAt: new Date(nowMs - 10 * 24 * HOUR_MS).toISOString(),
      syncedAt: null,
    });
    const recentUnsynced = makeEntry({
      photoId: 'unsynced-new',
      capturedAt: new Date(nowMs - 2 * HOUR_MS).toISOString(),
      syncedAt: null,
    });

    const plan = computePurgePlan([oldUnsynced, recentUnsynced], nowMs);

    expect(plan.toDelete).toHaveLength(0);
    expect(plan.toKeep.map((e) => e.photoId)).toEqual(['unsynced-old', 'unsynced-new']);
    expect(plan.pendingUnsyncedCount).toBe(2);
  });

  it('purges confirmed-synced photos older than 48h and keeps recent synced photos', () => {
    const expiredSynced = makeEntry({
      photoId: 'synced-50h',
      capturedAt: new Date(nowMs - 51 * HOUR_MS).toISOString(),
      syncedAt: new Date(nowMs - 50 * HOUR_MS).toISOString(),
    });
    const boundarySynced = makeEntry({
      photoId: 'synced-48h',
      capturedAt: new Date(nowMs - 49 * HOUR_MS).toISOString(),
      syncedAt: new Date(nowMs - PHOTO_RETENTION_MS).toISOString(),
    });
    const freshSynced = makeEntry({
      photoId: 'synced-12h',
      capturedAt: new Date(nowMs - 13 * HOUR_MS).toISOString(),
      syncedAt: new Date(nowMs - 12 * HOUR_MS).toISOString(),
    });

    const plan = computePurgePlan([expiredSynced, boundarySynced, freshSynced], nowMs);

    expect(plan.toDelete.map((e) => e.photoId)).toEqual(['synced-50h', 'synced-48h']);
    expect(plan.toKeep.map((e) => e.photoId)).toEqual(['synced-12h']);
    expect(plan.pendingUnsyncedCount).toBe(0);
  });

  it('handles mixed synced/unsynced manifest entries and reports exact pendingUnsyncedCount', () => {
    const entries: PhotoManifestEntry[] = [
      makeEntry({
        photoId: 'old-synced',
        syncedAt: new Date(nowMs - 72 * HOUR_MS).toISOString(),
      }),
      makeEntry({
        photoId: 'old-unsynced',
        capturedAt: new Date(nowMs - 72 * HOUR_MS).toISOString(),
        syncedAt: null,
      }),
      makeEntry({
        photoId: 'fresh-synced',
        syncedAt: new Date(nowMs - 6 * HOUR_MS).toISOString(),
      }),
    ];

    const plan = computePurgePlan(entries, nowMs);

    expect(plan.toDelete.map((e) => e.photoId)).toEqual(['old-synced']);
    expect(plan.toKeep.map((e) => e.photoId)).toEqual(['old-unsynced', 'fresh-synced']);
    expect(plan.pendingUnsyncedCount).toBe(1);
  });
});
