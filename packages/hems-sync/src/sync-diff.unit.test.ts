import { describe, expect, it, vi } from 'vitest';
import {
  HemsEconSyncProvider,
  diffCustomer,
  diffEmployee,
  diffJobType,
  diffSite,
  type ExistingSyncSnapshot,
  type HemsDataReader,
  type SyncPersistence,
} from './index.js';

describe('hems-sync diff engine', () => {
  it('detects creates, updates, and preserves COALESCE/GREATEST/purged rules', () => {
    expect(
      diffJobType(undefined, {
        externalSource: 'hems_econ',
        externalId: '1',
        code: 'hems-1',
        name: 'Hemstädning',
        description: 'HEMS_Econ (RUT)',
        sourceLanguage: 'sv',
      }),
    ).toEqual({ externalId: '1', name: 'Hemstädning', action: 'create' });

    expect(
      diffJobType(
        { externalId: '1', name: 'Hemstädning', description: 'HEMS_Econ (RUT)' },
        {
          externalSource: 'hems_econ',
          externalId: '1',
          code: 'hems-1',
          name: 'Hemstädning',
          description: 'HEMS_Econ (RUT)',
          sourceLanguage: 'sv',
        },
      ),
    ).toBeNull();

    // Existing manual email/customerType and purged status MUST NOT show false updates
    const noCustDiff = diffCustomer(
      {
        externalId: '10',
        name: 'Anna Berg',
        givenName: 'Anna',
        familyName: 'Berg',
        email: 'manual@override.se',
        phone: '070-999',
        customerType: 'private',
        status: 'purged',
        lastSessionAt: new Date('2026-12-10T00:00:00Z'),
      },
      {
        externalSource: 'hems_econ',
        externalId: '10',
        name: 'Anna Berg',
        givenName: 'Anna',
        familyName: 'Berg',
        email: 'hems@old.se',
        phone: '070-111',
        customerType: 'company',
        status: 'inactive',
        lastSessionAt: new Date('2026-12-01T00:00:00Z'),
      },
    );
    expect(noCustDiff).toBeNull();

    const custFill = diffCustomer(
      {
        externalId: '10',
        name: 'Anna Berg',
        givenName: 'Anna',
        familyName: 'Berg',
        email: null,
        phone: null,
        customerType: null,
        status: 'inactive',
        lastSessionAt: new Date('2026-12-01T00:00:00Z'),
      },
      {
        externalSource: 'hems_econ',
        externalId: '10',
        name: 'Anna Berg',
        givenName: 'Anna',
        familyName: 'Berg',
        email: 'anna@example.se',
        phone: null,
        customerType: 'private',
        status: 'active',
        lastSessionAt: new Date('2026-12-15T00:00:00Z'),
      },
    );
    expect(custFill?.action).toBe('update');
    expect(custFill?.fields?.map((f) => f.field)).toEqual([
      'email',
      'customerType',
      'status',
      'lastSessionAt',
    ]);

    expect(
      diffSite(
        { externalId: 'customer-10-default', name: 'Storgatan 1, Stockholm', address: 'Storgatan 1' },
        { externalSource: 'hems_econ', externalId: 'customer-10-default', name: 'Storgatan 2, Stockholm', address: 'Storgatan 2' },
      )?.fields,
    ).toEqual([
      { field: 'name', from: 'Storgatan 1, Stockholm', to: 'Storgatan 2, Stockholm' },
      { field: 'address', from: 'Storgatan 1', to: 'Storgatan 2' },
    ]);

    expect(
      diffEmployee(
        {
          externalId: '33',
          displayName: 'Sugey Brolin',
          givenName: 'Sugey',
          familyName: 'Brolin',
          email: 'sugey@brolin.org',
          isActive: true,
          lastJobDate: new Date('2026-12-10T00:00:00Z'),
          hoursPerMonth: 10,
        },
        {
          externalSource: 'hems_econ',
          externalId: '33',
          username: 'sugey-33',
          displayName: 'Sugey Brolin',
          givenName: 'Sugey',
          familyName: 'Brolin',
          email: 'sugey@brolin.org',
          isActive: true,
          lastJobDate: new Date('2026-12-10T00:00:00Z'),
          hoursPerMonth: 15.5,
        },
      )?.fields,
    ).toEqual([{ field: 'hoursPerMonth', from: '10.00', to: '15.50' }]);
  });

  it('populates summary.changes identically during dryRun and live sync', async () => {
    const snapshot: ExistingSyncSnapshot = {
      jobTypes: new Map([['1', { externalId: '1', name: 'Old Name', description: null }]]),
      customers: new Map(),
      sites: new Map(),
      employees: new Map(),
    };
    const reader: HemsDataReader = {
      readDataset: vi.fn().mockResolvedValue({
        latestScheduleDate: new Date('2026-12-19T10:00:00Z'),
        jobs: [{ ID: 1, JobName: 'New Name', RUT: true, ROT: false }],
        customers: [],
        employees: [],
      }),
    };
    const persistence: SyncPersistence = {
      startSyncRun: vi.fn().mockResolvedValue({ id: 'run-1' }),
      finishSyncRun: vi.fn().mockResolvedValue(undefined),
      upsertJobType: vi.fn().mockResolvedValue(undefined),
      upsertCustomerAndDefaultSite: vi.fn().mockResolvedValue(undefined),
      upsertEmployee: vi.fn().mockResolvedValue(undefined),
      loadExistingSnapshot: vi.fn().mockResolvedValue(snapshot),
    };
    const provider = new HemsEconSyncProvider({ reader, persistence });

    const dry = await provider.sync('t1', { dryRun: true });
    expect(dry.changes?.jobTypes.updated).toHaveLength(1);
    expect(dry.changes?.jobTypes.updated[0]?.name).toBe('New Name');
    expect(persistence.upsertJobType).not.toHaveBeenCalled();

    const live = await provider.sync('t1', { dryRun: false });
    expect(live.changes?.jobTypes.updated).toHaveLength(1);
    expect(persistence.upsertJobType).toHaveBeenCalledTimes(1);
  });
});
