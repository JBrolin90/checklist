import { describe, expect, it, vi } from 'vitest';
import { usernameSchema } from '@checklist/shared';
import {
  EXCLUDED_SENSITIVE_COLUMNS,
  HEMS_QUERIES,
  HEMS_SOURCE_NAME,
  HemsEconSyncProvider,
  buildEmployeeUsername,
  classifyHemsCustomerType,
  formatAddress,
  formatDisplayName,
  mapHemsCustomerRow,
  mapHemsEmployeeRow,
  mapHemsJobRow,
  type HemsDataReader,
  type HemsDataset,
  type SyncPersistence,
} from './index.js';

describe('hems-sync pure mappers', () => {
  it('formats display name preferring First+Last then PopularName then fallback', () => {
    expect(formatDisplayName('Kalle', 'Karl', 'Svensson', 'Fallback')).toBe('Karl Svensson');
    expect(formatDisplayName('  Kalle AB ', null, '', 'Fallback')).toBe('Kalle AB');
    expect(formatDisplayName('', 'Åsa', 'Lindström', 'Fallback')).toBe('Åsa Lindström');
    expect(formatDisplayName(null, null, '  ', 'Customer #9')).toBe('Customer #9');
  });

  it('formats Swedish addresses including apartment number and zip/city', () => {
    expect(
      formatAddress({
        Street: 'Storgatan',
        StreetNumber: '12B',
        AptNr: '1102',
        Zip: '111 22',
        City: 'Stockholm',
      }),
    ).toBe('Storgatan 12B lgh 1102, 111 22 Stockholm');

    expect(formatAddress({ Street: null, City: null })).toBe('');
  });

  it('builds deterministic unique usernames compliant with usernameSchema', () => {
    const u1 = buildEmployeeUsername(42, 'Åsa.Lindström@Example.SE', 'Åsa', 'Lindström');
    const u2 = buildEmployeeUsername(43, 'Åsa.Lindström@Example.SE', 'Åsa', 'Lindström');
    const u3 = buildEmployeeUsername(7, null, 'José María', 'García');
    const u4 = buildEmployeeUsername(99, null, null, null);

    expect(u1).toBe('asa.lindstrom-42');
    expect(u2).toBe('asa.lindstrom-43');
    expect(u1).not.toBe(u2);
    expect(u3).toBe('jose-maria.garcia-7');
    expect(u4).toBe('hems-emp-99');

    for (const candidate of [u1, u2, u3, u4]) {
      expect(usernameSchema.safeParse(candidate).success).toBe(true);
    }
  });

  it('excludes all sensitive PII, payroll, bank, and pricing columns from SQL queries and mapped records', () => {
    const allSql = Object.values(HEMS_QUERIES).join('\n').toLowerCase();
    for (const col of EXCLUDED_SENSITIVE_COLUMNS) {
      expect(allSql).not.toContain(col.toLowerCase());
    }

    const pollutedCustomer = {
      ID: 10,
      FirstName: 'Anna',
      LastName: 'Berg',
      PopularName: null,
      Street: 'Sveavägen',
      StreetNumber: '1',
      AptNr: null,
      Zip: '11157',
      City: 'Stockholm',
      email: 'anna@example.com',
      phone: '0701234567',
      PlanLabel: 'Weekly',
      LatestWorkDate: new Date('2026-03-01T10:00:00Z'),
      PersonalNumber: '19800101-1234',
      PriceLow: 250,
      PriceHigh: 400,
      CreditDays: 30,
      InvoiceFolder: 'C:\\Invoices',
    };
    const mappedCust = mapHemsCustomerRow(pollutedCustomer, Date.parse('2026-01-01T00:00:00Z'));
    expect(JSON.stringify(mappedCust)).not.toContain('19800101');
    expect(JSON.stringify(mappedCust)).not.toContain('InvoiceFolder');
    expect(mappedCust.customer.name).toBe('Anna Berg');
    expect(mappedCust.customer.givenName).toBe('Anna');
    expect(mappedCust.customer.familyName).toBe('Berg');
    expect(mappedCust.defaultSite.externalId).toBe('customer-10-default');
    expect(mappedCust.defaultSite.address).toBe('Sveavägen 1, 11157 Stockholm');

    const pollutedEmp = {
      ID: 5,
      FirstName: 'Maria',
      LastName: 'Lopez',
      PopularName: null,
      Mail: 'MARIA@clean.se',
      LatestWorkDate: new Date('2026-03-02T08:00:00Z'),
      PersonalNumber: '19900202-9999',
      SalaryPerHour: 185,
      PayDay: 25,
      TaxTable: 32,
      SocialFee: 31.42,
      Bank: 'SEB',
      Account: '5000-1234567',
    };
    const mappedEmp = mapHemsEmployeeRow(pollutedEmp, Date.parse('2026-01-01T00:00:00Z'));
    expect(JSON.stringify(mappedEmp)).not.toContain('19900202');
    expect(JSON.stringify(mappedEmp)).not.toContain('5000-1234567');
    expect(mappedEmp.displayName).toBe('Maria Lopez');
    expect(mappedEmp.givenName).toBe('Maria');
    expect(mappedEmp.familyName).toBe('Lopez');
    expect(mappedEmp.email).toBe('maria@clean.se');
    expect(mappedEmp.isActive).toBe(true);
  });

  it('maps HEMS job types with RUT/ROT flags and sv sourceLanguage', () => {
    const mapped = mapHemsJobRow({ ID: 3, JobName: 'Hemstädning', RUT: true, ROT: false });
    expect(mapped.externalSource).toBe(HEMS_SOURCE_NAME);
    expect(mapped.externalId).toBe('3');
    expect(mapped.code).toBe('hems-hemstadning-3');
    expect(mapped.description).toBe('HEMS_Econ (RUT)');
    expect(mapped.sourceLanguage).toBe('sv');
  });
});

function createMockDataset(): HemsDataset {
  return {
    latestScheduleDate: new Date('2026-03-10T12:00:00Z'),
    jobs: [{ ID: 1, JobName: 'Kontorsstäd', RUT: false, ROT: false }],
    customers: [
      {
        ID: 100,
        FirstName: 'Nordic',
        LastName: 'Tech AB',
        PopularName: 'Nordic Tech',
        Street: 'Kungsgatan',
        StreetNumber: '5',
        AptNr: null,
        Zip: '11143',
        City: 'Stockholm',
        email: null,
        phone: null,
        PlanLabel: 'Biweekly',
        LatestWorkDate: new Date('2026-03-01T12:00:00Z'),
      },
      {
        ID: 101,
        FirstName: 'Old',
        LastName: 'Client',
        PopularName: null,
        Street: null,
        StreetNumber: null,
        AptNr: null,
        Zip: null,
        City: null,
        email: null,
        phone: null,
        PlanLabel: null,
        LatestWorkDate: new Date('2024-01-01T12:00:00Z'),
      },
    ],
    employees: [
      {
        ID: 20,
        FirstName: 'Elena',
        LastName: 'Ruiz',
        PopularName: null,
        Mail: 'elena@clean.se',
        LatestWorkDate: new Date('2026-03-09T09:00:00Z'),
      },
    ],
  };
}

function createMockPersistence(): SyncPersistence {
  return {
    startSyncRun: vi.fn().mockResolvedValue({ id: 'run-1' }),
    finishSyncRun: vi.fn().mockResolvedValue(undefined),
    upsertJobType: vi.fn().mockResolvedValue(undefined),
    upsertCustomerAndDefaultSite: vi.fn().mockResolvedValue(undefined),
    upsertEmployee: vi.fn().mockResolvedValue(undefined),
  };
}

describe('HemsEconSyncProvider', () => {
  it('upserts job types, customers + default sites, and employees, logging to sync_runs', async () => {
    const reader: HemsDataReader = { readDataset: vi.fn().mockResolvedValue(createMockDataset()) };
    const persistence = createMockPersistence();
    const provider = new HemsEconSyncProvider({ reader, persistence });

    const summary = await provider.sync('tenant-1', { dryRun: false, activeWindowDays: 180 });

    expect(summary.source).toBe('hems_econ');
    expect(summary.dryRun).toBe(false);
    expect(summary.jobTypes).toEqual({ total: 1, upserted: 1 });
    expect(summary.customers).toEqual({
      total: 2,
      active: 1,
      inactive: 1,
      upserted: 2,
      classifiedPrivate: 0,
      classifiedCompany: 1,
      unclassified: 1,
    });
    expect(summary.sites).toEqual({ total: 2, upserted: 2 });
    expect(summary.employees).toEqual({ total: 1, active: 1, inactive: 0, upserted: 1 });

    expect(persistence.upsertJobType).toHaveBeenCalledTimes(1);
    expect(persistence.upsertCustomerAndDefaultSite).toHaveBeenCalledTimes(2);
    expect(persistence.upsertEmployee).toHaveBeenCalledTimes(1);
    expect(persistence.finishSyncRun).toHaveBeenCalledWith('tenant-1', 'run-1', {
      status: 'succeeded',
      summary,
    });
  });

  it('skips mutations during dryRun while still logging the run to sync_runs', async () => {
    const reader: HemsDataReader = { readDataset: vi.fn().mockResolvedValue(createMockDataset()) };
    const persistence = createMockPersistence();
    const provider = new HemsEconSyncProvider({ reader, persistence });

    const summary = await provider.sync('tenant-1', { dryRun: true });

    expect(summary.dryRun).toBe(true);
    expect(persistence.upsertJobType).not.toHaveBeenCalled();
    expect(persistence.upsertCustomerAndDefaultSite).not.toHaveBeenCalled();
    expect(persistence.upsertEmployee).not.toHaveBeenCalled();
    expect(persistence.startSyncRun).toHaveBeenCalledWith('tenant-1', true);
    expect(persistence.finishSyncRun).toHaveBeenCalledWith('tenant-1', 'run-1', {
      status: 'succeeded',
      summary,
    });
  });

  it('marks sync_runs as failed when reading from SQL Server throws', async () => {
    const reader: HemsDataReader = {
      readDataset: vi.fn().mockRejectedValue(new Error('SQL Server unreachable')),
    };
    const persistence = createMockPersistence();
    const provider = new HemsEconSyncProvider({ reader, persistence });

    await expect(provider.sync('tenant-1')).rejects.toThrow('SQL Server unreachable');
    expect(persistence.finishSyncRun).toHaveBeenCalledWith('tenant-1', 'run-1', {
      status: 'failed',
      errorMessage: 'SQL Server unreachable',
    });
  });

  it('classifies customers via Swedish company suffixes and RUT/ROT booking signals', () => {
    expect(classifyHemsCustomerType({ nameCandidates: ['Nordic Tech AB'] })).toBe('company');
    expect(classifyHemsCustomerType({ nameCandidates: ['BRF Solbacken'] })).toBe('company');
    expect(classifyHemsCustomerType({ nameCandidates: ['Norr HB'] })).toBe('company');
    expect(classifyHemsCustomerType({ nameCandidates: ['Syd KB'] })).toBe('company');
    expect(classifyHemsCustomerType({ nameCandidates: ['Exempel Ek. för.'] })).toBe('company');
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Firma AB'],
        totalBookings: 4,
        hasRutOrRotBooking: true,
      }),
    ).toBe('company');
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Jakob Svensson'],
        totalBookings: 10,
        hasRutOrRotBooking: true,
      }),
    ).toBe('private');
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Babar Ali'],
        totalBookings: 5,
        hasRutOrRotBooking: false,
      }),
    ).toBe('company');
    expect(
      classifyHemsCustomerType({
        nameCandidates: ['Anna Berg'],
        totalBookings: 0,
        hasRutOrRotBooking: null,
      }),
    ).toBeNull();
  });
});
