import { and, eq } from 'drizzle-orm';
import type { PricingMode, RoomCategory } from '@checklist/shared';
import type { ChecklistDb } from '../client.js';
import { jobTypes } from '../schema/core.js';

export interface CreateJobTypeInput {
  code: string;
  name: string;
  parentJobTypeId?: string | null;
  aliases?: string[];
  description?: string | null;
  sourceLanguage?: string;
  pricingMode?: PricingMode;
  defaultHourlyRateOre?: number | null;
  defaultPerSqmRateOre?: number | null;
  defaultIsRutEligible?: boolean;
  vatRateBps?: number;
  category?: RoomCategory | null;
  externalSource?: string | null;
  externalId?: string | null;
}

export function createJobTypeRepo(db: ChecklistDb) {
  return {
    async createJobType(tenantId: string, input: CreateJobTypeInput) {
      const [row] = await db
        .insert(jobTypes)
        .values({
          tenantId,
          parentJobTypeId: input.parentJobTypeId ?? null,
          code: input.code,
          name: input.name,
          aliases: input.aliases ?? [],
          description: input.description ?? null,
          sourceLanguage: input.sourceLanguage ?? 'sv',
          pricingMode: input.pricingMode ?? 'hourly',
          defaultHourlyRateOre: input.defaultHourlyRateOre ?? null,
          defaultPerSqmRateOre: input.defaultPerSqmRateOre ?? null,
          defaultIsRutEligible: input.defaultIsRutEligible ?? true,
          vatRateBps: input.vatRateBps ?? 2500,
          category: input.category ?? null,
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

    async updateJobType(
      tenantId: string,
      jobTypeId: string,
      patch: Partial<{
        name: string;
        parentJobTypeId: string | null;
        aliases: string[];
        description: string | null;
        sourceLanguage: string;
        pricingMode: PricingMode;
        defaultHourlyRateOre: number | null;
        defaultPerSqmRateOre: number | null;
        defaultIsRutEligible: boolean;
        vatRateBps: number;
        category: RoomCategory | null;
        isActive: boolean;
      }>,
    ) {
      const [row] = await db
        .update(jobTypes)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(jobTypes.tenantId, tenantId), eq(jobTypes.id, jobTypeId)))
        .returning();
      return row ?? null;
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
