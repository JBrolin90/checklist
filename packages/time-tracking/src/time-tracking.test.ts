import { describe, expect, it } from 'vitest';
import {
  ActiveTimeSessionExistsError,
  DefaultTimeTrackingProvider,
  InMemoryTimeEntryStore,
  NoActiveTimeSessionError,
} from './index.js';

describe('@checklist/time-tracking', () => {
  it('starts and stops a session while preserving extensible GPS metadata', async () => {
    let clock = new Date('2026-05-01T08:00:00.000Z');
    const store = new InMemoryTimeEntryStore();
    const provider = new DefaultTimeTrackingProvider(store, {
      now: () => clock,
      generateId: () => 'entry-1',
    });

    const started = await provider.startSession('tenant-1', 'job-1', 'emp-1', {
      source: 'gps_geofence',
      location: { latitude: 59.3293, longitude: 18.0686, accuracyMeters: 12 },
      note: 'Arrived at main entrance',
    });

    expect(started).toEqual({
      id: 'entry-1',
      tenantId: 'tenant-1',
      jobId: 'job-1',
      employeeUserId: 'emp-1',
      startedAt: '2026-05-01T08:00:00.000Z',
      stoppedAt: null,
      startMeta: {
        source: 'gps_geofence',
        location: { latitude: 59.3293, longitude: 18.0686, accuracyMeters: 12 },
        note: 'Arrived at main entrance',
      },
      stopMeta: null,
    });

    clock = new Date('2026-05-01T09:30:00.000Z');
    const stopped = await provider.stopSession('tenant-1', 'job-1', 'emp-1', {
      source: 'manual_mobile',
      location: { latitude: 59.3294, longitude: 18.0687 },
    });

    expect(stopped.stoppedAt).toBe('2026-05-01T09:30:00.000Z');
    expect(stopped.stopMeta).toEqual({
      source: 'manual_mobile',
      location: { latitude: 59.3294, longitude: 18.0687 },
    });
  });

  it('prevents double-start for the same employee and job, while allowing peers or other jobs', async () => {
    const provider = new DefaultTimeTrackingProvider(new InMemoryTimeEntryStore());

    await provider.startSession('tenant-1', 'job-1', 'emp-1', { source: 'manual_mobile' });

    await expect(
      provider.startSession('tenant-1', 'job-1', 'emp-1', { source: 'manual_web' }),
    ).rejects.toBeInstanceOf(ActiveTimeSessionExistsError);

    // Peer employee on same job is allowed
    const peerEntry = await provider.startSession('tenant-1', 'job-1', 'emp-2', {
      source: 'manual_mobile',
    });
    expect(peerEntry.employeeUserId).toBe('emp-2');

    // Same employee on a different job is allowed
    const otherJobEntry = await provider.startSession('tenant-1', 'job-2', 'emp-1', {
      source: 'manual_mobile',
    });
    expect(otherJobEntry.jobId).toBe('job-2');
  });

  it('validates stop against an active session and allows a second session after stopping', async () => {
    let step = 0;
    const timestamps = [
      '2026-05-01T08:00:00.000Z',
      '2026-05-01T09:00:00.000Z',
      '2026-05-01T10:00:00.000Z',
    ];
    const provider = new DefaultTimeTrackingProvider(new InMemoryTimeEntryStore(), {
      now: () => new Date(timestamps[step++] ?? '2026-05-01T11:00:00.000Z'),
    });

    await expect(
      provider.stopSession('tenant-1', 'job-1', 'emp-1', { source: 'manual_mobile' }),
    ).rejects.toBeInstanceOf(NoActiveTimeSessionError);

    await provider.startSession('tenant-1', 'job-1', 'emp-1', { source: 'manual_mobile' });
    await provider.stopSession('tenant-1', 'job-1', 'emp-1', { source: 'manual_mobile' });

    // Stopping again when already stopped must fail
    await expect(
      provider.stopSession('tenant-1', 'job-1', 'emp-1', { source: 'manual_mobile' }),
    ).rejects.toBeInstanceOf(NoActiveTimeSessionError);

    // Starting a new session on the same job after stopping succeeds
    await provider.startSession('tenant-1', 'job-1', 'emp-1', { source: 'manual_web' });

    const entries = await provider.listEntries('tenant-1', 'job-1');
    expect(entries).toHaveLength(2);
    expect(entries[0]?.stoppedAt).toBe('2026-05-01T09:00:00.000Z');
    expect(entries[1]?.stoppedAt).toBeNull();
  });

  it('isolates listEntries by tenant and job', async () => {
    const provider = new DefaultTimeTrackingProvider(new InMemoryTimeEntryStore());

    await provider.startSession('tenant-a', 'job-1', 'emp-1', { source: 'manual_mobile' });
    await provider.startSession('tenant-b', 'job-1', 'emp-2', { source: 'manual_mobile' });

    const tenantAEntries = await provider.listEntries('tenant-a', 'job-1');
    const tenantBEntries = await provider.listEntries('tenant-b', 'job-1');

    expect(tenantAEntries).toHaveLength(1);
    expect(tenantAEntries[0]?.employeeUserId).toBe('emp-1');
    expect(tenantBEntries).toHaveLength(1);
    expect(tenantBEntries[0]?.employeeUserId).toBe('emp-2');
  });
});
