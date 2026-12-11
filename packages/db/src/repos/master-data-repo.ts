import { and, eq } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import { customers, jobTypes, sites, type CustomerStatus } from '../schema/core.js';

export interface CreateCustomerInput {
  name: string;
  givenName?: string | null;
  familyName?: string | null;
  defaultJobTypeId?: string | null;
  defaultRequiresSignoff?: boolean;
  externalSource?: string | null;
  externalId?: string | null;
}

export interface CreateSiteInput {
  customerId: string;
  name: string;
  address?: string;
  defaultJobTypeId?: string | null;
  requiresSignoffOverride?: boolean | null;
  externalSource?: string | null;
  externalId?: string | null;
}

export interface CreateJobTypeInput {
  code: string;
  name: string;
  description?: string | null;
  sourceLanguage?: string;
  externalSource?: string | null;
  externalId?: string | null;
}

export function createMasterDataRepo(db: ChecklistDb) {
  return {
    async createCustomer(tenantId: string, input: CreateCustomerInput) {
      const [row] = await db
        .insert(customers)
        .values({
          tenantId,
          name: input.name,
          givenName: input.givenName ?? null,
          familyName: input.familyName ?? null,
          defaultJobTypeId: input.defaultJobTypeId ?? null,
          defaultRequiresSignoff: input.defaultRequiresSignoff ?? false,
          externalSource: input.externalSource ?? null,
          externalId: input.externalId ?? null,
        })
        .returning();
      return row!;
    },

    async findCustomerById(tenantId: string, customerId: string) {
      const [row] = await db
        .select()
        .from(customers)
        .where(and(eq(customers.tenantId, tenantId), eq(customers.id, customerId)))
        .limit(1);
      return row ?? null;
    },

    async listCustomers(tenantId: string, status?: CustomerStatus) {
      const cond = status
        ? and(eq(customers.tenantId, tenantId), eq(customers.status, status))
        : eq(customers.tenantId, tenantId);
      return db.select().from(customers).where(cond).orderBy(customers.name);
    },

    async updateCustomer(
      tenantId: string,
      customerId: string,
      patch: Partial<{
        name: string;
        givenName: string | null;
        familyName: string | null;
        defaultJobTypeId: string | null;
        defaultRequiresSignoff: boolean;
        status: CustomerStatus;
        lastSessionAt: Date | null;
      }>,
    ) {
      const [row] = await db
        .update(customers)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(customers.tenantId, tenantId), eq(customers.id, customerId)))
        .returning();
      return row ?? null;
    },

    async upsertCustomerByExternal(
      tenantId: string,
      input: {
        externalSource: string;
        externalId: string;
        name: string;
        givenName?: string | null;
        familyName?: string | null;
      },
    ) {
      const [row] = await db
        .insert(customers)
        .values({
          tenantId,
          name: input.name,
          givenName: input.givenName ?? null,
          familyName: input.familyName ?? null,
          externalSource: input.externalSource,
          externalId: input.externalId,
        })
        .onConflictDoUpdate({
          target: [customers.tenantId, customers.externalSource, customers.externalId],
          set: {
            name: input.name,
            givenName: input.givenName ?? null,
            familyName: input.familyName ?? null,
            updatedAt: new Date(),
          },
        })
        .returning();
      return row!;
    },

    async createSite(tenantId: string, input: CreateSiteInput) {
      const [row] = await db
        .insert(sites)
        .values({
          tenantId,
          customerId: input.customerId,
          name: input.name,
          address: input.address ?? '',
          defaultJobTypeId: input.defaultJobTypeId ?? null,
          requiresSignoffOverride: input.requiresSignoffOverride ?? null,
          externalSource: input.externalSource ?? null,
          externalId: input.externalId ?? null,
        })
        .returning();
      return row!;
    },

    async findSiteById(tenantId: string, siteId: string) {
      const [row] = await db
        .select()
        .from(sites)
        .where(and(eq(sites.tenantId, tenantId), eq(sites.id, siteId)))
        .limit(1);
      return row ?? null;
    },

    async listSitesByCustomer(tenantId: string, customerId: string) {
      return db
        .select()
        .from(sites)
        .where(and(eq(sites.tenantId, tenantId), eq(sites.customerId, customerId)))
        .orderBy(sites.name);
    },

    async listSites(tenantId: string) {
      return db.select().from(sites).where(eq(sites.tenantId, tenantId)).orderBy(sites.name);
    },

    async updateSite(
      tenantId: string,
      siteId: string,
      patch: Partial<{
        name: string;
        address: string;
        defaultJobTypeId: string | null;
        requiresSignoffOverride: boolean | null;
        isActive: boolean;
      }>,
    ) {
      const [row] = await db
        .update(sites)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(sites.tenantId, tenantId), eq(sites.id, siteId)))
        .returning();
      return row ?? null;
    },

    async upsertSiteByExternal(
      tenantId: string,
      input: { externalSource: string; externalId: string; customerId: string; name: string; address: string },
    ) {
      const [row] = await db
        .insert(sites)
        .values({
          tenantId,
          customerId: input.customerId,
          name: input.name,
          address: input.address,
          externalSource: input.externalSource,
          externalId: input.externalId,
        })
        .onConflictDoUpdate({
          target: [sites.tenantId, sites.externalSource, sites.externalId],
          set: { name: input.name, address: input.address, updatedAt: new Date() },
        })
        .returning();
      return row!;
    },

    async createJobType(tenantId: string, input: CreateJobTypeInput) {
      const [row] = await db
        .insert(jobTypes)
        .values({
          tenantId,
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          sourceLanguage: input.sourceLanguage ?? 'sv',
          externalSource: input.externalSource ?? null,
          externalId: input.externalId ?? null,
        })
        .returning();
      return row!;
    },

    async findJobTypeById(tenantId: string, jobTypeId: string) {
      const [row] = await db
        .select()
        .from(jobTypes)
        .where(and(eq(jobTypes.tenantId, tenantId), eq(jobTypes.id, jobTypeId)))
        .limit(1);
      return row ?? null;
    },

    async findJobTypeByCode(tenantId: string, code: string) {
      const [row] = await db
        .select()
        .from(jobTypes)
        .where(and(eq(jobTypes.tenantId, tenantId), eq(jobTypes.code, code)))
        .limit(1);
      return row ?? null;
    },

    async listJobTypes(tenantId: string) {
      return db.select().from(jobTypes).where(eq(jobTypes.tenantId, tenantId)).orderBy(jobTypes.name);
    },

    async upsertJobTypeByExternal(
      tenantId: string,
      input: {
        externalSource: string;
        externalId: string;
        code: string;
        name: string;
        description?: string | null;
        sourceLanguage?: string;
      },
    ) {
      const sourceLanguage = input.sourceLanguage ?? 'sv';
      const [row] = await db
        .insert(jobTypes)
        .values({
          tenantId,
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          sourceLanguage,
          externalSource: input.externalSource,
          externalId: input.externalId,
        })
        .onConflictDoUpdate({
          target: [jobTypes.tenantId, jobTypes.externalSource, jobTypes.externalId],
          set: {
            name: input.name,
            description: input.description ?? null,
            sourceLanguage,
            updatedAt: new Date(),
          },
        })
        .returning();
      return row!;
    },
  };
}

export type MasterDataRepo = ReturnType<typeof createMasterDataRepo>;
