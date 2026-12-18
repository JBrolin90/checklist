import { and, asc, eq, inArray } from 'drizzle-orm';
import type { AddonPricingMode } from '@checklist/shared';
import type { ChecklistDb } from '../client.js';
import { addonItems, addonRoomBlocks, checklistAddons } from '../schema/catalog.js';

export interface CreateAddonInput {
  code: string;
  name: string;
  sourceLanguage?: string;
  description?: string | null;
  instructions?: string | null;
  prerequisites?: string | null;
  estimatedMinutes?: number;
  pricingMode?: AddonPricingMode;
  defaultPriceOre?: number;
  unitLabel?: string | null;
  isRutEligible?: boolean;
  customerBookable?: boolean;
}

export interface CreateAddonItemInput {
  addonId: string;
  itemKey: string;
  sourceLanguage?: string;
  sourceText: string;
  instructions?: string | null;
  estimatedMinutes?: number;
  sortOrder?: number;
}

export function createAddonRepo(db: ChecklistDb) {
  return {
    async createAddon(tenantId: string, input: CreateAddonInput) {
      const [row] = await db
        .insert(checklistAddons)
        .values({
          tenantId,
          code: input.code,
          name: input.name,
          sourceLanguage: input.sourceLanguage ?? 'sv',
          description: input.description ?? null,
          instructions: input.instructions ?? null,
          prerequisites: input.prerequisites ?? null,
          estimatedMinutes: input.estimatedMinutes ?? 30,
          pricingMode: input.pricingMode ?? 'fixed',
          defaultPriceOre: input.defaultPriceOre ?? 0,
          unitLabel: input.unitLabel ?? null,
          isRutEligible: input.isRutEligible ?? true,
          customerBookable: input.customerBookable ?? true,
        })
        .returning();
      return row!;
    },

    async findAddonById(tenantId: string, addonId: string) {
      const [row] = await db
        .select()
        .from(checklistAddons)
        .where(and(eq(checklistAddons.tenantId, tenantId), eq(checklistAddons.id, addonId)))
        .limit(1);
      return row ?? null;
    },

    async findAddonByCode(tenantId: string, code: string) {
      const [row] = await db
        .select()
        .from(checklistAddons)
        .where(and(eq(checklistAddons.tenantId, tenantId), eq(checklistAddons.code, code)))
        .limit(1);
      return row ?? null;
    },

    async listAddons(tenantId: string, activeOnly = true) {
      const cond = activeOnly
        ? and(eq(checklistAddons.tenantId, tenantId), eq(checklistAddons.isActive, true))
        : eq(checklistAddons.tenantId, tenantId);
      return db.select().from(checklistAddons).where(cond).orderBy(asc(checklistAddons.name));
    },

    async updateAddon(
      tenantId: string,
      addonId: string,
      patch: Partial<CreateAddonInput & { isActive: boolean }>,
    ) {
      const [row] = await db
        .update(checklistAddons)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(checklistAddons.tenantId, tenantId), eq(checklistAddons.id, addonId)))
        .returning();
      return row ?? null;
    },

    async addAddonItem(tenantId: string, input: CreateAddonItemInput) {
      const [row] = await db
        .insert(addonItems)
        .values({
          tenantId,
          addonId: input.addonId,
          itemKey: input.itemKey,
          sourceLanguage: input.sourceLanguage ?? 'sv',
          sourceText: input.sourceText,
          instructions: input.instructions ?? null,
          estimatedMinutes: input.estimatedMinutes ?? 0,
          sortOrder: input.sortOrder ?? 0,
        })
        .returning();
      return row!;
    },

    async listAddonItems(tenantId: string, addonIds?: string[]) {
      const parts = [eq(addonItems.tenantId, tenantId), eq(addonItems.isActive, true)];
      if (addonIds && addonIds.length > 0) parts.push(inArray(addonItems.addonId, addonIds));
      return db.select().from(addonItems).where(and(...parts)).orderBy(asc(addonItems.sortOrder));
    },

    async setAddonRoomBlocks(tenantId: string, addonId: string, roomBlockIds: string[]) {
      const uniqueIds = Array.from(new Set(roomBlockIds));
      return db.transaction(async (tx) => {
        await tx
          .delete(addonRoomBlocks)
          .where(and(eq(addonRoomBlocks.tenantId, tenantId), eq(addonRoomBlocks.addonId, addonId)));
        if (uniqueIds.length === 0) return [];
        return tx
          .insert(addonRoomBlocks)
          .values(uniqueIds.map((roomBlockId) => ({ tenantId, addonId, roomBlockId })))
          .returning();
      });
    },

    async listAddonRoomBlocks(tenantId: string, addonIds?: string[]) {
      const parts = [eq(addonRoomBlocks.tenantId, tenantId)];
      if (addonIds && addonIds.length > 0) parts.push(inArray(addonRoomBlocks.addonId, addonIds));
      return db.select().from(addonRoomBlocks).where(and(...parts));
    },
  };
}
