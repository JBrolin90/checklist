import { and, asc, eq, inArray } from 'drizzle-orm';
import type { JobAddonStatus } from '@checklist/shared';
import type { ChecklistDb } from '../client.js';
import {
  jobAddons,
  siteAddonConfigs,
  siteItemCompletions,
  siteRooms,
} from '../schema/catalog.js';
import { sites } from '../schema/core.js';
import { siteRoomItemOverrides } from '../schema/library.js';

export interface CreateSiteRoomInput {
  siteId: string;
  roomBlockId: string;
  label: string;
  sourceLanguage?: string;
  quantityIndex?: number;
  floor?: number;
  areaSqm?: number | null;
  extraMinutes?: number;
  instructions?: string | null;
  sortOrder?: number;
}

export interface UpsertSiteAddonConfigInput {
  siteId: string;
  addonId: string;
  isRecurring?: boolean;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  quantity?: number;
  customPriceOre?: number | null;
  customMinutes?: number | null;
  isActive?: boolean;
}

export interface AttachJobAddonInput {
  jobId: string;
  addonId: string;
  quantity?: number;
  status?: JobAddonStatus;
  appliedPriceOre?: number | null;
  appliedMinutes?: number | null;
  requestedByUserId?: string | null;
}

export function createSiteStructureRepo(db: ChecklistDb) {
  return {
    async createSiteRoom(tenantId: string, input: CreateSiteRoomInput) {
      const [row] = await db
        .insert(siteRooms)
        .values({
          tenantId,
          siteId: input.siteId,
          roomBlockId: input.roomBlockId,
          label: input.label,
          sourceLanguage: input.sourceLanguage ?? 'sv',
          quantityIndex: input.quantityIndex ?? 1,
          floor: input.floor ?? 0,
          areaSqm: input.areaSqm ?? null,
          extraMinutes: input.extraMinutes ?? 0,
          instructions: input.instructions ?? null,
          sortOrder: input.sortOrder ?? 0,
        })
        .returning();
      return row!;
    },

    async findSiteRoomById(tenantId: string, roomId: string) {
      const [row] = await db
        .select()
        .from(siteRooms)
        .where(and(eq(siteRooms.tenantId, tenantId), eq(siteRooms.id, roomId)))
        .limit(1);
      return row ?? null;
    },

    async listSiteRooms(tenantId: string, siteId: string, activeOnly = true) {
      const cond = activeOnly
        ? and(eq(siteRooms.tenantId, tenantId), eq(siteRooms.siteId, siteId), eq(siteRooms.isActive, true))
        : and(eq(siteRooms.tenantId, tenantId), eq(siteRooms.siteId, siteId));
      return db
        .select()
        .from(siteRooms)
        .where(cond)
        .orderBy(asc(siteRooms.floor), asc(siteRooms.sortOrder), asc(siteRooms.quantityIndex));
    },

    async updateSiteRoom(
      tenantId: string,
      roomId: string,
      patch: Partial<Omit<CreateSiteRoomInput, 'siteId' | 'roomBlockId'> & { isActive: boolean }>,
    ) {
      const [row] = await db
        .update(siteRooms)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(siteRooms.tenantId, tenantId), eq(siteRooms.id, roomId)))
        .returning();
      return row ?? null;
    },

    async deleteSiteRoom(tenantId: string, roomId: string) {
      const [row] = await db
        .update(siteRooms)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(siteRooms.tenantId, tenantId), eq(siteRooms.id, roomId)))
        .returning();
      return row ?? null;
    },

    async listSiteAddonConfigs(tenantId: string, siteId: string, activeOnly = true) {
      const cond = activeOnly
        ? and(
            eq(siteAddonConfigs.tenantId, tenantId),
            eq(siteAddonConfigs.siteId, siteId),
            eq(siteAddonConfigs.isActive, true),
          )
        : and(eq(siteAddonConfigs.tenantId, tenantId), eq(siteAddonConfigs.siteId, siteId));
      return db.select().from(siteAddonConfigs).where(cond);
    },

    async upsertSiteAddonConfig(tenantId: string, input: UpsertSiteAddonConfigInput) {
      const [row] = await db
        .insert(siteAddonConfigs)
        .values({
          tenantId,
          siteId: input.siteId,
          addonId: input.addonId,
          isRecurring: input.isRecurring ?? false,
          cadenceInterval: input.cadenceInterval ?? null,
          cadenceOffset: input.cadenceOffset ?? null,
          quantity: input.quantity ?? 1,
          customPriceOre: input.customPriceOre ?? null,
          customMinutes: input.customMinutes ?? null,
          isActive: input.isActive ?? true,
        })
        .onConflictDoUpdate({
          target: [siteAddonConfigs.siteId, siteAddonConfigs.addonId],
          set: {
            isRecurring: input.isRecurring ?? false,
            cadenceInterval: input.cadenceInterval ?? null,
            cadenceOffset: input.cadenceOffset ?? null,
            quantity: input.quantity ?? 1,
            customPriceOre: input.customPriceOre ?? null,
            customMinutes: input.customMinutes ?? null,
            isActive: input.isActive ?? true,
            updatedAt: new Date(),
          },
        })
        .returning();
      return row!;
    },

    async deleteSiteAddonConfig(tenantId: string, siteId: string, addonId: string) {
      const [row] = await db
        .delete(siteAddonConfigs)
        .where(
          and(
            eq(siteAddonConfigs.tenantId, tenantId),
            eq(siteAddonConfigs.siteId, siteId),
            eq(siteAddonConfigs.addonId, addonId),
          ),
        )
        .returning();
      return row ?? null;
    },

    async attachJobAddons(tenantId: string, inputs: AttachJobAddonInput[]) {
      if (inputs.length === 0) return [];
      return db
        .insert(jobAddons)
        .values(
          inputs.map((i) => ({
            tenantId,
            jobId: i.jobId,
            addonId: i.addonId,
            quantity: i.quantity ?? 1,
            status: i.status ?? 'included',
            appliedPriceOre: i.appliedPriceOre ?? null,
            appliedMinutes: i.appliedMinutes ?? null,
            requestedByUserId: i.requestedByUserId ?? null,
          })),
        )
        .returning();
    },

    async listJobAddons(tenantId: string, jobId: string) {
      return db
        .select()
        .from(jobAddons)
        .where(and(eq(jobAddons.tenantId, tenantId), eq(jobAddons.jobId, jobId)));
    },

    async listSiteItemCompletions(tenantId: string, siteId: string, itemKeys?: string[]) {
      const parts = [eq(siteItemCompletions.tenantId, tenantId), eq(siteItemCompletions.siteId, siteId)];
      if (itemKeys && itemKeys.length > 0) {
        parts.push(inArray(siteItemCompletions.itemKey, itemKeys));
      }
      return db.select().from(siteItemCompletions).where(and(...parts));
    },

    async recordSiteItemCompletion(
      tenantId: string,
      siteId: string,
      itemKey: string,
      completedAt: Date,
    ) {
      await db
        .insert(siteItemCompletions)
        .values({ tenantId, siteId, itemKey, lastCompletedAt: completedAt })
        .onConflictDoUpdate({
          target: [siteItemCompletions.tenantId, siteItemCompletions.siteId, siteItemCompletions.itemKey],
          set: { lastCompletedAt: completedAt },
        });
    },

    async incrementSiteVisitCount(tenantId: string, siteId: string) {
      const [site] = await db
        .select({ count: sites.completedVisitCount })
        .from(sites)
        .where(and(eq(sites.tenantId, tenantId), eq(sites.id, siteId)))
        .limit(1);
      if (!site) return null;
      const [updated] = await db
        .update(sites)
        .set({ completedVisitCount: (site.count ?? 0) + 1, updatedAt: new Date() })
        .where(and(eq(sites.tenantId, tenantId), eq(sites.id, siteId)))
        .returning();
      return updated ?? null;
    },

    async listSiteRoomItemOverridesBySite(tenantId: string, siteId: string) {
      const rows = await db
        .select({ override: siteRoomItemOverrides })
        .from(siteRoomItemOverrides)
        .innerJoin(siteRooms, eq(siteRoomItemOverrides.siteRoomId, siteRooms.id))
        .where(
          and(
            eq(siteRoomItemOverrides.tenantId, tenantId),
            eq(siteRooms.siteId, siteId),
          ),
        );
      return rows.map((r) => r.override);
    },
  };
}

export type SiteStructureRepo = ReturnType<typeof createSiteStructureRepo>;
