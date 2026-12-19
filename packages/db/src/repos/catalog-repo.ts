import { and, asc, eq, inArray } from 'drizzle-orm';
import type { CalendarUnit, FrequencyType, RoomCategory } from '@checklist/shared';
import type { ChecklistDb } from '../client.js';
import { roomBlockItems, roomBlocks, templateBlocks } from '../schema/catalog.js';
import { createAddonRepo, type CreateAddonInput, type CreateAddonItemInput } from './addon-repo.js';

export type { CreateAddonInput, CreateAddonItemInput };

export interface CreateRoomBlockInput {
  code: string;
  name: string;
  parentRoomBlockId?: string | null;
  sourceLanguage?: string;
  category?: RoomCategory;
  description?: string | null;
  instructions?: string | null;
  prerequisites?: string | null;
  baseMinutes?: number;
  sortOrder?: number;
}

export interface CreateRoomBlockItemInput {
  roomBlockId: string;
  itemKey: string;
  sourceLanguage?: string;
  sourceText: string;
  instructions?: string | null;
  prerequisites?: string | null;
  frequencyType?: FrequencyType;
  cadenceInterval?: number | null;
  cadenceOffset?: number | null;
  calendarUnit?: CalendarUnit | null;
  estimatedMinutes?: number;
  sortOrder?: number;
  isActive?: boolean;
}

export function createCatalogRepo(db: ChecklistDb) {
  return {
    async createRoomBlock(tenantId: string, input: CreateRoomBlockInput) {
      const [row] = await db
        .insert(roomBlocks)
        .values({
          tenantId,
          parentRoomBlockId: input.parentRoomBlockId ?? null,
          code: input.code,
          name: input.name,
          sourceLanguage: input.sourceLanguage ?? 'sv',
          category: input.category ?? 'residential',
          description: input.description ?? null,
          instructions: input.instructions ?? null,
          prerequisites: input.prerequisites ?? null,
          baseMinutes: input.baseMinutes ?? 0,
          sortOrder: input.sortOrder ?? 0,
        })
        .returning();
      return row!;
    },

    async findRoomBlockById(tenantId: string, blockId: string) {
      const [row] = await db
        .select()
        .from(roomBlocks)
        .where(and(eq(roomBlocks.tenantId, tenantId), eq(roomBlocks.id, blockId)))
        .limit(1);
      return row ?? null;
    },

    async findRoomBlockByCode(tenantId: string, code: string) {
      const [row] = await db
        .select()
        .from(roomBlocks)
        .where(and(eq(roomBlocks.tenantId, tenantId), eq(roomBlocks.code, code)))
        .limit(1);
      return row ?? null;
    },

    async listRoomBlocks(tenantId: string, activeOnly = true) {
      const cond = activeOnly
        ? and(eq(roomBlocks.tenantId, tenantId), eq(roomBlocks.isActive, true))
        : eq(roomBlocks.tenantId, tenantId);
      return db.select().from(roomBlocks).where(cond).orderBy(asc(roomBlocks.sortOrder), asc(roomBlocks.name));
    },

    async updateRoomBlock(
      tenantId: string,
      blockId: string,
      patch: Partial<CreateRoomBlockInput & { isActive: boolean }>,
    ) {
      const [row] = await db
        .update(roomBlocks)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(roomBlocks.tenantId, tenantId), eq(roomBlocks.id, blockId)))
        .returning();
      return row ?? null;
    },

    async addRoomBlockItem(tenantId: string, input: CreateRoomBlockItemInput) {
      const [row] = await db
        .insert(roomBlockItems)
        .values({
          tenantId,
          roomBlockId: input.roomBlockId,
          itemKey: input.itemKey,
          sourceLanguage: input.sourceLanguage ?? 'sv',
          sourceText: input.sourceText,
          instructions: input.instructions ?? null,
          prerequisites: input.prerequisites ?? null,
          frequencyType: input.frequencyType ?? 'every_visit',
          cadenceInterval: input.cadenceInterval ?? null,
          cadenceOffset: input.cadenceOffset ?? null,
          calendarUnit: input.calendarUnit ?? null,
          estimatedMinutes: input.estimatedMinutes ?? 0,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
        })
        .returning();
      return row!;
    },

    async listRoomBlockItems(tenantId: string, blockIds?: string[], activeOnly = true) {
      const parts = [eq(roomBlockItems.tenantId, tenantId)];
      if (blockIds && blockIds.length > 0) parts.push(inArray(roomBlockItems.roomBlockId, blockIds));
      if (activeOnly) parts.push(eq(roomBlockItems.isActive, true));
      return db.select().from(roomBlockItems).where(and(...parts)).orderBy(asc(roomBlockItems.sortOrder));
    },

    async updateRoomBlockItem(
      tenantId: string,
      itemId: string,
      patch: Partial<Omit<CreateRoomBlockItemInput, 'roomBlockId' | 'itemKey'>>,
    ) {
      const [row] = await db
        .update(roomBlockItems)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(roomBlockItems.tenantId, tenantId), eq(roomBlockItems.id, itemId)))
        .returning();
      return row ?? null;
    },

    async listTemplateBlocks(tenantId: string, templateId: string) {
      return db
        .select()
        .from(templateBlocks)
        .where(and(eq(templateBlocks.tenantId, tenantId), eq(templateBlocks.templateId, templateId)))
        .orderBy(asc(templateBlocks.sortOrder));
    },

    async setTemplateBlocks(
      tenantId: string,
      templateId: string,
      blocks: Array<{ roomBlockId: string; defaultQuantity?: number; sortOrder?: number; isActive?: boolean }>,
    ) {
      return db.transaction(async (tx) => {
        await tx
          .delete(templateBlocks)
          .where(and(eq(templateBlocks.tenantId, tenantId), eq(templateBlocks.templateId, templateId)));
        if (blocks.length === 0) return [];
        return tx
          .insert(templateBlocks)
          .values(
            blocks.map((b, idx) => ({
              tenantId,
              templateId,
              roomBlockId: b.roomBlockId,
              defaultQuantity: b.defaultQuantity ?? 1,
              sortOrder: b.sortOrder ?? idx * 10,
              isActive: b.isActive ?? true,
            })),
          )
          .returning();
      });
    },

    ...createAddonRepo(db),
  };
}

export type CatalogRepo = ReturnType<typeof createCatalogRepo>;
