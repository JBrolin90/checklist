import { and, eq } from 'drizzle-orm';
import type { CustomerType } from '@checklist/shared';
import type { ChecklistDb } from '../client.js';
import { customers, sites, type CustomerStatus } from '../schema/core.js';
import { createJobTypeRepo } from './job-type-repo.js';

export type { CreateJobTypeInput } from './job-type-repo.js';

export interface CreateCustomerInput {
  name: string;
  givenName?: string | null;
  familyName?: string | null;
  email?: string | null;
  phone?: string | null;
  defaultJobTypeId?: string | null;
  baseTemplateId?: string | null;
  customerType?: CustomerType | null;
  isRutEligible?: boolean | null;
  hourlyRateOverrideOre?: number | null;
  perSqmRateOverrideOre?: number | null;
  defaultRequiresSignoff?: boolean;
  externalSource?: string | null;
  externalId?: string | null;
}

export interface CreateSiteInput {
  customerId?: string | null;
  name: string;
  address?: string;
  defaultJobTypeId?: string | null;
  baseTemplateId?: string | null;
  requiresSignoffOverride?: boolean | null;
  areaSqm?: number | null;
  defaultVisitFrequency?: string | null;
  isRutEligible?: boolean | null;
  hourlyRateOverrideOre?: number | null;
  perSqmRateOverrideOre?: number | null;
  travelFeeOre?: number;
  materialFeeOre?: number;
  firstVisitExtraMinutes?: number;
  occupantCount?: number | null;
  petCount?: number;
  dwellingType?: 'apartment' | 'townhouse' | 'villa' | 'cabin' | 'guest_house' | null;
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
          email: input.email ?? null,
          phone: input.phone ?? null,
          defaultJobTypeId: input.defaultJobTypeId ?? null,
          baseTemplateId: input.baseTemplateId ?? null,
          customerType: input.customerType ?? null,
          isRutEligible: input.isRutEligible ?? null,
          hourlyRateOverrideOre: input.hourlyRateOverrideOre ?? null,
          perSqmRateOverrideOre: input.perSqmRateOverrideOre ?? null,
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
        email: string | null;
        phone: string | null;
        defaultJobTypeId: string | null;
        baseTemplateId: string | null;
        customerType: CustomerType | null;
        isRutEligible: boolean | null;
        hourlyRateOverrideOre: number | null;
        perSqmRateOverrideOre: number | null;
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
          customerId: input.customerId ?? null,
          name: input.name,
          address: input.address ?? '',
          defaultJobTypeId: input.defaultJobTypeId ?? null,
          baseTemplateId: input.baseTemplateId ?? null,
          requiresSignoffOverride: input.requiresSignoffOverride ?? null,
          areaSqm: input.areaSqm ?? null,
          defaultVisitFrequency: input.defaultVisitFrequency ?? null,
          isRutEligible: input.isRutEligible ?? null,
          hourlyRateOverrideOre: input.hourlyRateOverrideOre ?? null,
          perSqmRateOverrideOre: input.perSqmRateOverrideOre ?? null,
          travelFeeOre: input.travelFeeOre ?? 0,
          materialFeeOre: input.materialFeeOre ?? 0,
          firstVisitExtraMinutes: input.firstVisitExtraMinutes ?? 0,
          occupantCount: input.occupantCount ?? null,
          petCount: input.petCount ?? 0,
          dwellingType: input.dwellingType ?? null,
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
        customerId: string | null;
        name: string;
        address: string;
        defaultJobTypeId: string | null;
        baseTemplateId: string | null;
        requiresSignoffOverride: boolean | null;
        areaSqm: number | null;
        defaultVisitFrequency: string | null;
        isRutEligible: boolean | null;
        hourlyRateOverrideOre: number | null;
        perSqmRateOverrideOre: number | null;
        travelFeeOre: number;
        materialFeeOre: number;
        firstVisitExtraMinutes: number;
        occupantCount: number | null;
        petCount: number;
        dwellingType: 'apartment' | 'townhouse' | 'villa' | 'cabin' | 'guest_house' | null;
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
          customerId: input.customerId ?? null,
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

    ...createJobTypeRepo(db),
  };
}

export type MasterDataRepo = ReturnType<typeof createMasterDataRepo>;
