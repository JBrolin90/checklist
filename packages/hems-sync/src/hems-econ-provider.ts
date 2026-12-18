import { sql } from 'drizzle-orm';
import {
  createMasterDataRepo,
  createSyncRepo,
  customers,
  employees,
  users,
  type ChecklistDb,
} from '@checklist/db';
import { createMssqlHemsReader } from './hems-sql-reader.js';
import {
  HEMS_SOURCE_NAME,
  mapHemsCustomerRow,
  mapHemsEmployeeRow,
  mapHemsJobRow,
  type MappedCustomerAndSite,
  type MappedEmployee,
  type MappedJobType,
} from './mappers.js';
import type {
  HemsDataReader,
  HemsSqlConfig,
  MasterDataSyncProvider,
  SyncOptions,
  SyncSummary,
} from './types.js';

export interface SyncPersistence {
  startSyncRun(tenantId: string, dryRun: boolean): Promise<{ id: string }>;
  finishSyncRun(
    tenantId: string,
    runId: string,
    result: { status: 'succeeded' | 'failed'; summary?: SyncSummary; errorMessage?: string },
  ): Promise<void>;
  upsertJobType(tenantId: string, input: MappedJobType): Promise<void>;
  upsertCustomerAndDefaultSite(tenantId: string, input: MappedCustomerAndSite): Promise<void>;
  upsertEmployee(tenantId: string, input: MappedEmployee): Promise<void>;
}

export function createDrizzleSyncPersistence(db: ChecklistDb): SyncPersistence {
  const masterRepo = createMasterDataRepo(db);
  const syncRepo = createSyncRepo(db);

  return {
    async startSyncRun(tenantId, dryRun) {
      const run = await syncRepo.startSyncRun(tenantId, {
        externalSource: HEMS_SOURCE_NAME,
        dryRun,
      });
      return { id: run.id };
    },

    async finishSyncRun(tenantId, runId, result) {
      await syncRepo.finishSyncRun(tenantId, runId, {
        status: result.status,
        summary: result.summary ? ({ ...result.summary } as Record<string, unknown>) : null,
        errorMessage: result.errorMessage ?? null,
      });
    },

    async upsertJobType(tenantId, input) {
      await masterRepo.upsertJobTypeByExternal(tenantId, input);
    },

    async upsertCustomerAndDefaultSite(tenantId, input) {
      const now = new Date();
      const [customer] = await db
        .insert(customers)
        .values({
          tenantId,
          name: input.customer.name,
          givenName: input.customer.givenName,
          familyName: input.customer.familyName,
          customerType: input.customer.customerType,
          isRutEligible: input.customer.customerType === 'company' ? false : null,
          status: input.customer.status,
          lastSessionAt: input.customer.lastSessionAt,
          externalSource: input.customer.externalSource,
          externalId: input.customer.externalId,
        })
        .onConflictDoUpdate({
          target: [customers.tenantId, customers.externalSource, customers.externalId],
          set: {
            name: input.customer.name,
            givenName: input.customer.givenName,
            familyName: input.customer.familyName,
            // Only populate customerType/isRutEligible when unset so manual UI edits are never overwritten.
            customerType: sql`COALESCE(${customers.customerType}, ${input.customer.customerType})`,
            isRutEligible: sql`CASE WHEN ${customers.customerType} IS NULL AND ${input.customer.customerType} = 'company' THEN false ELSE ${customers.isRutEligible} END`,
            lastSessionAt: sql`GREATEST(${customers.lastSessionAt}, ${input.customer.lastSessionAt})`,
            status: sql`CASE WHEN ${customers.status} = 'purged' THEN ${customers.status} ELSE ${input.customer.status} END`,
            updatedAt: now,
          },
        })
        .returning();

      if (!customer) {
        throw new Error(`Failed to upsert customer externalId=${input.customer.externalId}`);
      }

      await masterRepo.upsertSiteByExternal(tenantId, {
        externalSource: input.defaultSite.externalSource,
        externalId: input.defaultSite.externalId,
        customerId: customer.id,
        name: input.defaultSite.name,
        address: input.defaultSite.address,
      });
    },

    async upsertEmployee(tenantId, input) {
      const now = new Date();
      // Sync into decoupled `employees` domain table first (never forces a login account).
      const [empRecord] = await db
        .insert(employees)
        .values({
          tenantId,
          displayName: input.displayName,
          givenName: input.givenName,
          familyName: input.familyName,
          email: input.email,
          isActive: input.isActive,
          externalSource: input.externalSource,
          externalId: input.externalId,
        })
        .onConflictDoUpdate({
          target: [employees.tenantId, employees.externalSource, employees.externalId],
          set: {
            displayName: input.displayName,
            givenName: input.givenName,
            familyName: input.familyName,
            email: input.email,
            isActive: input.isActive,
            updatedAt: now,
          },
        })
        .returning();

      // Upsert corresponding login user record (preserving existing dual customer/employee links!).
      await db
        .insert(users)
        .values({
          tenantId,
          username: input.username,
          displayName: input.displayName,
          givenName: input.givenName,
          familyName: input.familyName,
          role: 'employee',
          roles: ['employee'],
          employeeId: empRecord?.id ?? null,
          email: input.email,
          isActive: input.isActive,
          externalSource: input.externalSource,
          externalId: input.externalId,
        })
        .onConflictDoUpdate({
          target: [users.tenantId, users.externalSource, users.externalId],
          set: {
            displayName: input.displayName,
            givenName: input.givenName,
            familyName: input.familyName,
            employeeId: sql`COALESCE(${users.employeeId}, ${empRecord?.id ?? null})`,
            roles: sql`CASE WHEN 'employee' = ANY(${users.roles}) THEN ${users.roles} ELSE array_append(${users.roles}, 'employee') END`,
            email: input.email,
            isActive: input.isActive,
            updatedAt: now,
          },
        });
    },
  };
}

export interface HemsEconSyncProviderDeps {
  db?: ChecklistDb;
  hemsConfig?: HemsSqlConfig;
  reader?: HemsDataReader;
  persistence?: SyncPersistence;
}

/**
 * Read-only master-data synchronizer from SQL Server `HEMS_Econ` into PostgreSQL.
 * - Upserts `job_types`, `customers` (+ default `sites` row for 1:N Customer -> Site), and `users` (role='employee').
 * - Strictly excludes sensitive PII/payroll/financial columns.
 * - Never hard-deletes PostgreSQL records and logs every run (including dryRun) to `sync_runs`.
 */
export class HemsEconSyncProvider implements MasterDataSyncProvider {
  private readonly reader: HemsDataReader;
  private readonly persistence: SyncPersistence;

  constructor(deps: HemsEconSyncProviderDeps) {
    if (deps.reader) {
      this.reader = deps.reader;
    } else if (deps.hemsConfig) {
      this.reader = createMssqlHemsReader(deps.hemsConfig);
    } else {
      throw new Error('HemsEconSyncProvider requires either hemsConfig or reader');
    }

    if (deps.persistence) {
      this.persistence = deps.persistence;
    } else if (deps.db) {
      this.persistence = createDrizzleSyncPersistence(deps.db);
    } else {
      throw new Error('HemsEconSyncProvider requires either db or persistence');
    }
  }

  async sync(tenantId: string, options: SyncOptions = {}): Promise<SyncSummary> {
    const dryRun = options.dryRun ?? false;
    const activeWindowDays = options.activeWindowDays ?? 180;
    const run = await this.persistence.startSyncRun(tenantId, dryRun);

    try {
      const dataset = await this.reader.readDataset();
      const referenceDate = dataset.latestScheduleDate ?? new Date();
      const cutoffMs = referenceDate.getTime() - activeWindowDays * 24 * 60 * 60 * 1000;

      const summary: SyncSummary = {
        source: HEMS_SOURCE_NAME,
        dryRun,
        activeWindowDays,
        latestScheduleDate: dataset.latestScheduleDate
          ? dataset.latestScheduleDate.toISOString()
          : null,
        jobTypes: { total: dataset.jobs.length, upserted: 0 },
        customers: {
          total: dataset.customers.length,
          active: 0,
          inactive: 0,
          upserted: 0,
          classifiedPrivate: 0,
          classifiedCompany: 0,
          unclassified: 0,
        },
        sites: { total: dataset.customers.length, upserted: 0 },
        employees: { total: dataset.employees.length, active: 0, inactive: 0, upserted: 0 },
      };

      for (const jobRow of dataset.jobs) {
        const mapped = mapHemsJobRow(jobRow);
        if (!dryRun) {
          await this.persistence.upsertJobType(tenantId, mapped);
        }
        summary.jobTypes.upserted++;
      }

      for (const customerRow of dataset.customers) {
        const mapped = mapHemsCustomerRow(customerRow, cutoffMs);
        if (mapped.isActive) summary.customers.active++;
        else summary.customers.inactive++;
        if (mapped.customer.customerType === 'private') {
          summary.customers.classifiedPrivate = (summary.customers.classifiedPrivate ?? 0) + 1;
        } else if (mapped.customer.customerType === 'company') {
          summary.customers.classifiedCompany = (summary.customers.classifiedCompany ?? 0) + 1;
        } else {
          summary.customers.unclassified = (summary.customers.unclassified ?? 0) + 1;
        }
        if (!dryRun) {
          await this.persistence.upsertCustomerAndDefaultSite(tenantId, mapped);
        }
        summary.customers.upserted++;
        summary.sites.upserted++;
      }

      for (const empRow of dataset.employees) {
        const mapped = mapHemsEmployeeRow(empRow, cutoffMs);
        if (mapped.isActive) summary.employees.active++;
        else summary.employees.inactive++;
        if (!dryRun) {
          await this.persistence.upsertEmployee(tenantId, mapped);
        }
        summary.employees.upserted++;
      }

      await this.persistence.finishSyncRun(tenantId, run.id, { status: 'succeeded', summary });
      return summary;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.persistence.finishSyncRun(tenantId, run.id, {
        status: 'failed',
        errorMessage: message,
      });
      throw err;
    }
  }
}
