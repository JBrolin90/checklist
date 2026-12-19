import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { siteRoomItemOverrides } from '@checklist/db';
import {
  upsertSiteRoomItemOverrideSchema,
  type SiteRoomItemDto,
  type SupportedLocale,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { resolveViewerLanguage } from '../translations/service.js';
import { getAncestorRoomBlocks } from './room-block-inheritance.js';

export async function registerSiteRoomItemsRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/sites/:siteId/rooms/:roomId/items',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId, roomId } = request.params as { siteId: string; roomId: string };
      assertUuid(siteId, 'siteId');
      assertUuid(roomId, 'roomId');

      const query = (request.query ?? {}) as { lang?: string; locale?: string };
      const viewerLang = resolveViewerLanguage(
        query.lang ?? query.locale,
        actor.preferredLanguage,
        request.headers['accept-language'],
      );

      const room = await ctx.repos.siteStructure.findSiteRoomById(actor.tenantId, roomId);
      if (!room || room.siteId !== siteId) throw notFound('Site room not found');

      const [allBlocks, allLinks, allItems, overrides] = await Promise.all([
        ctx.repos.catalog.listRoomBlocks(actor.tenantId, false),
        ctx.repos.library.listRoomBlockItemLinks(actor.tenantId),
        ctx.repos.library.listCatalogItems(actor.tenantId, false),
        ctx.db
          .select()
          .from(siteRoomItemOverrides)
          .where(
            and(
              eq(siteRoomItemOverrides.tenantId, actor.tenantId),
              eq(siteRoomItemOverrides.siteRoomId, roomId),
            ),
          ),
      ]);

      const blockById = new Map(allBlocks.map((b) => [b.id, b]));
      const itemById = new Map(allItems.map((i) => [i.id, i]));
      const overrideByItemId = new Map(overrides.map((o) => [o.itemId, o]));

      const ownLinks = allLinks.filter((l) => l.roomBlockId === room.roomBlockId);
      const seenItemIds = new Set(ownLinks.map((l) => l.itemId));

      interface BaseEntry {
        itemId: string;
        origin: 'default' | 'inherited' | 'added';
        sourceRoomBlockId: string | null;
        sourceRoomBlockName: string | null;
        estimatedMinutes: number;
        frequencyType: SiteRoomItemDto['frequencyType'];
        cadenceInterval: number | null;
        instructions: string | null;
        sortOrder: number;
      }

      const entries: BaseEntry[] = [];
      for (const l of ownLinks) {
        if (!l.isActive) continue;
        const cat = itemById.get(l.itemId);
        if (!cat || !cat.isActive) continue;
        const blk = blockById.get(room.roomBlockId);
        entries.push({
          itemId: cat.id,
          origin: 'default',
          sourceRoomBlockId: room.roomBlockId,
          sourceRoomBlockName: blk?.name ?? null,
          estimatedMinutes: l.overrideEstimatedMinutes ?? cat.estimatedMinutes,
          frequencyType: l.overrideFrequencyType ?? cat.frequencyType,
          cadenceInterval: l.overrideCadenceInterval ?? cat.cadenceInterval ?? null,
          instructions: l.overrideInstructions ?? cat.instructions ?? null,
          sortOrder: l.sortOrder,
        });
      }

      const ancestors = getAncestorRoomBlocks(room.roomBlockId, blockById);
      for (const anc of ancestors) {
        for (const l of allLinks) {
          if (l.roomBlockId !== anc.id || !l.isActive || seenItemIds.has(l.itemId)) continue;
          seenItemIds.add(l.itemId);
          const cat = itemById.get(l.itemId);
          if (!cat || !cat.isActive) continue;
          entries.push({
            itemId: cat.id,
            origin: 'inherited',
            sourceRoomBlockId: anc.id,
            sourceRoomBlockName: anc.name,
            estimatedMinutes: l.overrideEstimatedMinutes ?? cat.estimatedMinutes,
            frequencyType: l.overrideFrequencyType ?? cat.frequencyType,
            cadenceInterval: l.overrideCadenceInterval ?? cat.cadenceInterval ?? null,
            instructions: l.overrideInstructions ?? cat.instructions ?? null,
            sortOrder: l.sortOrder + 1000,
          });
        }
      }

      const entryItemIds = new Set(entries.map((e) => e.itemId));
      for (const ov of overrides) {
        if (ov.action !== 'add' || entryItemIds.has(ov.itemId)) continue;
        const cat = itemById.get(ov.itemId);
        if (!cat) continue;
        entryItemIds.add(ov.itemId);
        entries.push({
          itemId: cat.id,
          origin: 'added',
          sourceRoomBlockId: null,
          sourceRoomBlockName: null,
          estimatedMinutes: ov.overrideEstimatedMinutes ?? cat.estimatedMinutes,
          frequencyType: ov.overrideFrequencyType ?? cat.frequencyType,
          cadenceInterval: ov.overrideCadenceInterval ?? cat.cadenceInterval ?? null,
          instructions: ov.overrideInstructions ?? cat.instructions ?? null,
          sortOrder: ov.sortOrder || 2000,
        });
      }

      const uniqueBlockIds = [
        ...new Set(entries.map((e) => e.sourceRoomBlockId).filter((id): id is string => Boolean(id))),
      ];

      const [trItems, trBlocks] = await Promise.all([
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_item',
          viewerLang,
          entries.map((e) => {
            const cat = itemById.get(e.itemId)!;
            return { key: e.itemId, sourceLanguage: cat.sourceLanguage, sourceText: cat.sourceText };
          }),
        ),
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_section',
          viewerLang,
          uniqueBlockIds
            .map((id) => blockById.get(id))
            .filter((b): b is NonNullable<typeof b> => Boolean(b))
            .map((b) => ({ key: b.id, sourceLanguage: b.sourceLanguage, sourceText: b.name })),
        ),
      ]);

      const items: SiteRoomItemDto[] = entries
        .map((e) => {
          const cat = itemById.get(e.itemId)!;
          const ov = overrideByItemId.get(e.itemId);
          const excluded = ov?.action === 'exclude';
          return {
            itemId: e.itemId,
            code: cat.code,
            sourceLanguage: cat.sourceLanguage as SupportedLocale,
            sourceText: cat.sourceText,
            translatedText: trItems.get(e.itemId)?.translatedText ?? cat.sourceText,
            origin: e.origin,
            sourceRoomBlockId: e.sourceRoomBlockId,
            sourceRoomBlockName: e.sourceRoomBlockId
              ? (trBlocks.get(e.sourceRoomBlockId)?.translatedText ?? e.sourceRoomBlockName)
              : null,
            overrideAction: ov?.action ?? null,
            excluded,
            estimatedMinutes: ov?.overrideEstimatedMinutes ?? e.estimatedMinutes,
            frequencyType: ov?.overrideFrequencyType ?? e.frequencyType,
            cadenceInterval: ov?.overrideCadenceInterval ?? e.cadenceInterval,
            instructions: ov?.overrideInstructions ?? e.instructions,
            sortOrder: ov?.sortOrder || e.sortOrder,
          };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder || a.translatedText.localeCompare(b.translatedText));

      return { items };
    },
  );

  app.put(
    '/api/v1/sites/:siteId/rooms/:roomId/items/:itemId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId, roomId, itemId } = request.params as {
        siteId: string;
        roomId: string;
        itemId: string;
      };
      assertUuid(siteId, 'siteId');
      assertUuid(roomId, 'roomId');
      assertUuid(itemId, 'itemId');

      const room = await ctx.repos.siteStructure.findSiteRoomById(actor.tenantId, roomId);
      if (!room || room.siteId !== siteId) throw notFound('Site room not found');

      const item = await ctx.repos.library.findCatalogItemById(actor.tenantId, itemId);
      if (!item) throw notFound('Catalog item not found');

      const body = parseOrThrow(upsertSiteRoomItemOverrideSchema, request.body);
      const [override] = await ctx.db
        .insert(siteRoomItemOverrides)
        .values({
          tenantId: actor.tenantId,
          siteRoomId: roomId,
          itemId,
          action: body.action,
          overrideEstimatedMinutes: body.overrideEstimatedMinutes ?? null,
          overrideFrequencyType: body.overrideFrequencyType ?? null,
          overrideCadenceInterval: body.overrideCadenceInterval ?? null,
          overrideInstructions: body.overrideInstructions ?? null,
          sortOrder: body.sortOrder ?? 0,
        })
        .onConflictDoUpdate({
          target: [
            siteRoomItemOverrides.tenantId,
            siteRoomItemOverrides.siteRoomId,
            siteRoomItemOverrides.itemId,
          ],
          set: {
            action: body.action,
            overrideEstimatedMinutes: body.overrideEstimatedMinutes ?? null,
            overrideFrequencyType: body.overrideFrequencyType ?? null,
            overrideCadenceInterval: body.overrideCadenceInterval ?? null,
            overrideInstructions: body.overrideInstructions ?? null,
            ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
            updatedAt: new Date(),
          },
        })
        .returning();

      return { override };
    },
  );

  app.delete(
    '/api/v1/sites/:siteId/rooms/:roomId/items/:itemId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId, roomId, itemId } = request.params as {
        siteId: string;
        roomId: string;
        itemId: string;
      };
      assertUuid(siteId, 'siteId');
      assertUuid(roomId, 'roomId');
      assertUuid(itemId, 'itemId');

      const room = await ctx.repos.siteStructure.findSiteRoomById(actor.tenantId, roomId);
      if (!room || room.siteId !== siteId) throw notFound('Site room not found');

      const [deleted] = await ctx.db
        .delete(siteRoomItemOverrides)
        .where(
          and(
            eq(siteRoomItemOverrides.tenantId, actor.tenantId),
            eq(siteRoomItemOverrides.siteRoomId, roomId),
            eq(siteRoomItemOverrides.itemId, itemId),
          ),
        )
        .returning();

      if (!deleted) throw notFound('Room item override not found');
      return { override: deleted };
    },
  );
}
