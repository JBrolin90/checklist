import { and, asc, eq, inArray } from 'drizzle-orm';
import type { AddonPricingMode, CalendarUnit, FrequencyType } from '@checklist/shared';
import type { ChecklistDb } from '../client.js';
import { users } from '../schema/core.js';
import {
  catalogItemRoomBlocks,
  catalogItems,
  employees,
  roomBlockItemLinks,
} from '../schema/library.js';

export interface CreateEmployeeRecordInput {
  displayName: string;
  givenName?: string | null;
  familyName?: string | null;
  email?: string | null;
  phone?: string | null;
  isActive?: boolean;
  lastSessionAt?: Date | null;
  externalSource?: string | null;
  externalId?: string | null;
}

export interface CreateCatalogItemInput {
  code: string;
  sourceLanguage?: string;
  sourceText: string;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  calendarUnit?: CalendarUnit | null;
  estimatedMinutes?: number;
  pricingMode?: AddonPricingMode;
  defaultPriceOre?: number;
  unitLabel?: string | null;
  isRutEligible?: boolean;
  customerBookable?: boolean;
}

export interface RoomBlockItemLinkRecordInput {
  itemId: string;
  sortOrder?: number;
  overrideEstimatedMinutes?: number | null;
  overrideFrequencyType?: FrequencyType | null;
  overrideCadenceInterval?: number | null;
  overrideCadenceOffset?: number | null;
  overrideCalendarUnit?: CalendarUnit | null;
  overrideInstructions?: string | null;
  isActive?: boolean;
}

export function createLibraryRepo(db: ChecklistDb) {
  return {
    async createEmployeeRecord(tenantId: string, input: CreateEmployeeRecordInput) {
      const [row] = await db
        .insert(employees)
        .values({
          tenantId,
          displayName: input.displayName,
          givenName: input.givenName ?? null,
          familyName: input.familyName ?? null,
          email: input.email ?? null,
          phone: input.phone ?? null,
          isActive: input.isActive ?? true,
          lastSessionAt: input.lastSessionAt ?? null,
          externalSource: input.externalSource ?? null,
          externalId: input.externalId ?? null,
        })
        .returning();
      return row!;
    },

    async findEmployeeRecordById(tenantId: string, employeeId: string) {
      const [row] = await db
        .select()
        .from(employees)
        .where(and(eq(employees.tenantId, tenantId), eq(employees.id, employeeId)))
        .limit(1);
      return row ?? null;
    },

    async listEmployeeRecords(tenantId: string) {
      return db
        .select()
        .from(employees)
        .where(eq(employees.tenantId, tenantId))
        .orderBy(asc(employees.displayName));
    },

    async updateEmployeeRecord(
      tenantId: string,
      employeeId: string,
      patch: Partial<CreateEmployeeRecordInput>,
    ) {
      const [row] = await db
        .update(employees)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(employees.tenantId, tenantId), eq(employees.id, employeeId)))
        .returning();
      return row ?? null;
    },

    async updateUserLinks(
      tenantId: string,
      userId: string,
      patch: Partial<{ customerId: string | null; employeeId: string | null }>,
    ) {
      const [row] = await db
        .update(users)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .returning();
      return row ?? null;
    },

    async createCatalogItem(tenantId: string, input: CreateCatalogItemInput) {
      const [row] = await db
        .insert(catalogItems)
        .values({
          tenantId,
          code: input.code,
          sourceLanguage: input.sourceLanguage ?? 'sv',
          sourceText: input.sourceText,
          instructions: input.instructions ?? null,
          prerequisites: input.prerequisites ?? null,
          frequencyType: input.frequencyType ?? 'every_visit',
          cadenceInterval: input.cadenceInterval ?? null,
          cadenceOffset: input.cadenceOffset ?? null,
          calendarUnit: input.calendarUnit ?? null,
          estimatedMinutes: input.estimatedMinutes ?? 10,
          pricingMode: input.pricingMode ?? 'hourly',
          defaultPriceOre: input.defaultPriceOre ?? 0,
          unitLabel: input.unitLabel ?? null,
          isRutEligible: input.isRutEligible ?? true,
          customerBookable: input.customerBookable ?? true,
        })
        .returning();
      return row!;
    },

    async findCatalogItemById(tenantId: string, itemId: string) {
      const [row] = await db
        .select()
        .from(catalogItems)
        .where(and(eq(catalogItems.tenantId, tenantId), eq(catalogItems.id, itemId)))
        .limit(1);
      return row ?? null;
    },

    async listCatalogItems(tenantId: string, activeOnly = false) {
      const cond = activeOnly
        ? and(eq(catalogItems.tenantId, tenantId), eq(catalogItems.isActive, true))
        : eq(catalogItems.tenantId, tenantId);
      return db.select().from(catalogItems).where(cond).orderBy(asc(catalogItems.sourceText));
    },

    async updateCatalogItem(
      tenantId: string,
      itemId: string,
      patch: Partial<CreateCatalogItemInput & { isActive: boolean }>,
    ) {
      const [row] = await db
        .update(catalogItems)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(catalogItems.tenantId, tenantId), eq(catalogItems.id, itemId)))
        .returning();
      return row ?? null;
    },

    async setCatalogItemRoomBlocks(tenantId: string, itemId: string, roomBlockIds: string[]) {
      const uniqueIds = Array.from(new Set(roomBlockIds));
      return db.transaction(async (tx) => {
        await tx
          .delete(catalogItemRoomBlocks)
          .where(and(eq(catalogItemRoomBlocks.tenantId, tenantId), eq(catalogItemRoomBlocks.itemId, itemId)));
        if (uniqueIds.length === 0) return [];
        return tx
          .insert(catalogItemRoomBlocks)
          .values(uniqueIds.map((roomBlockId) => ({ tenantId, itemId, roomBlockId })))
          .returning();
      });
    },

    async listCatalogItemRoomBlocks(tenantId: string, itemIds?: string[]) {
      const parts = [eq(catalogItemRoomBlocks.tenantId, tenantId)];
      if (itemIds && itemIds.length > 0) parts.push(inArray(catalogItemRoomBlocks.itemId, itemIds));
      return db.select().from(catalogItemRoomBlocks).where(and(...parts));
    },

    async listRoomBlockItemLinks(tenantId: string, roomBlockIds?: string[]) {
      const parts = [eq(roomBlockItemLinks.tenantId, tenantId)];
      if (roomBlockIds && roomBlockIds.length > 0) {
        parts.push(inArray(roomBlockItemLinks.roomBlockId, roomBlockIds));
      }
      return db
        .select()
        .from(roomBlockItemLinks)
        .where(and(...parts))
        .orderBy(asc(roomBlockItemLinks.sortOrder));
    },

    async setRoomBlockItemLinks(
      tenantId: string,
      roomBlockId: string,
      links: RoomBlockItemLinkRecordInput[],
    ) {
      return db.transaction(async (tx) => {
        await tx
          .delete(roomBlockItemLinks)
          .where(
            and(
              eq(roomBlockItemLinks.tenantId, tenantId),
              eq(roomBlockItemLinks.roomBlockId, roomBlockId),
            ),
          );
        if (links.length === 0) return [];
        return tx
          .insert(roomBlockItemLinks)
          .values(
            links.map((l, idx) => ({
              tenantId,
              roomBlockId,
              itemId: l.itemId,
              sortOrder: l.sortOrder ?? (idx + 1) * 10,
              overrideEstimatedMinutes: l.overrideEstimatedMinutes ?? null,
              overrideFrequencyType: l.overrideFrequencyType ?? null,
              overrideCadenceInterval: l.overrideCadenceInterval ?? null,
              overrideCadenceOffset: l.overrideCadenceOffset ?? null,
              overrideCalendarUnit: l.overrideCalendarUnit ?? null,
              overrideInstructions: l.overrideInstructions ?? null,
              isActive: l.isActive ?? true,
            })),
          )
          .returning();
      });
    },
  };
}

export type LibraryRepo = ReturnType<typeof createLibraryRepo>;
