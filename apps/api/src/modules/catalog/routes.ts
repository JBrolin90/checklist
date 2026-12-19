import type { FastifyInstance } from 'fastify';
import {
  buildRoomBlockManualTranslations,
  registerDeleteRoomBlockRoute,
} from './room-block-edit.js';
import {
  assertValidParentRoomBlock,
  computeRoomBlockItemCounts,
} from './room-block-inheritance.js';
import {
  addonItemInputSchema,
  createAddonRequestSchema,
  createRoomBlockRequestSchema,
  roomBlockItemInputSchema,
  updateAddonRequestSchema,
  updateRoomBlockItemRequestSchema,
  updateRoomBlockRequestSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { resolveViewerLanguage } from '../translations/service.js';
import { hydrateAddons, hydrateRoomBlocks } from './catalog-hydration.js';
import { catalogQuerySchema, registerCustomerCatalogRoute } from './customer-catalog-route.js';

export async function registerCatalogRoutes(app: FastifyInstance, ctx: ApiContext): Promise<void> {
  app.get(
    '/api/v1/room-blocks',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const query = parseOrThrow(catalogQuerySchema, request.query ?? {});
      const viewerLang = resolveViewerLanguage(
        query.lang ?? query.locale,
        actor.preferredLanguage,
        request.headers['accept-language'],
      );
      const blocks = await ctx.repos.catalog.listRoomBlocks(actor.tenantId, false);
      const [allItems, activeLibraryItems, roomLinks] = await Promise.all([
        ctx.repos.catalog.listRoomBlockItems(
          actor.tenantId,
          blocks.map((b) => b.id),
          false,
        ),
        ctx.repos.library.listCatalogItems(actor.tenantId, true),
        ctx.repos.library.listRoomBlockItemLinks(actor.tenantId),
      ]);
      const activeItemIds = new Set(activeLibraryItems.map((i) => i.id));
      const ownActiveByBlock = new Map<string, Set<string>>();
      const ownExcludedByBlock = new Map<string, Set<string>>();
      for (const link of roomLinks) {
        if (!activeItemIds.has(link.itemId)) continue;
        if (link.isActive) {
          const set = ownActiveByBlock.get(link.roomBlockId) ?? new Set<string>();
          set.add(link.itemId);
          ownActiveByBlock.set(link.roomBlockId, set);
        } else {
          const set = ownExcludedByBlock.get(link.roomBlockId) ?? new Set<string>();
          set.add(link.itemId);
          ownExcludedByBlock.set(link.roomBlockId, set);
        }
      }
      const countsByBlock = computeRoomBlockItemCounts(blocks, ownActiveByBlock, ownExcludedByBlock);
      const hydrated = await hydrateRoomBlocks(ctx, actor.tenantId, viewerLang, blocks, allItems);
      return {
        viewerLanguage: viewerLang,
        roomBlocks: hydrated.map((b) => {
          const counts = countsByBlock.get(b.id);
          return {
            ...b,
            linkedItemCount: counts?.totalCount ?? 0,
            inheritedItemCount: counts?.inheritedCount ?? 0,
          };
        }),
      };
    },
  );

  app.post(
    '/api/v1/room-blocks',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createRoomBlockRequestSchema, request.body);
      if (body.parentRoomBlockId) {
        const allBlocks = await ctx.repos.catalog.listRoomBlocks(actor.tenantId, false);
        assertValidParentRoomBlock(null, body.parentRoomBlockId, new Map(allBlocks.map((b) => [b.id, b])));
      }
      const block = await ctx.repos.catalog.createRoomBlock(actor.tenantId, body);
      const items = [];
      for (const item of body.items ?? []) {
        items.push(
          await ctx.repos.catalog.addRoomBlockItem(actor.tenantId, {
            roomBlockId: block.id,
            ...item,
          }),
        );
      }
      return reply.status(201).send({ roomBlock: { ...block, items } });
    },
  );

  app.patch(
    '/api/v1/room-blocks/:blockId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { blockId } = request.params as { blockId: string };
      assertUuid(blockId, 'blockId');
      const body = parseOrThrow(updateRoomBlockRequestSchema, request.body);
      const { editingLanguage, ...patch } = body;
      const existing = await ctx.repos.catalog.findRoomBlockById(actor.tenantId, blockId);
      if (!existing) throw notFound('Room block not found');
      if (patch.parentRoomBlockId !== undefined) {
        const allBlocks = await ctx.repos.catalog.listRoomBlocks(actor.tenantId, false);
        assertValidParentRoomBlock(blockId, patch.parentRoomBlockId, new Map(allBlocks.map((b) => [b.id, b])));
      }

      if (editingLanguage && editingLanguage !== existing.sourceLanguage) {
        const { sourceLanguage: _sl, name, description, instructions, prerequisites, ...metaPatch } = patch;
        const entries = buildRoomBlockManualTranslations(existing, editingLanguage, {
          name,
          description,
          instructions,
          prerequisites,
        });
        if (entries.length > 0) {
          await ctx.repos.translation.upsertBatch(actor.tenantId, entries);
        }
        const updated =
          Object.keys(metaPatch).length > 0
            ? await ctx.repos.catalog.updateRoomBlock(actor.tenantId, blockId, metaPatch)
            : existing;
        return { roomBlock: updated ?? existing };
      }

      const updated = await ctx.repos.catalog.updateRoomBlock(actor.tenantId, blockId, patch);
      if (!updated) throw notFound('Room block not found');
      return { roomBlock: updated };
    },
  );

  await registerDeleteRoomBlockRoute(app, ctx);

  app.post(
    '/api/v1/room-blocks/:blockId/items',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { blockId } = request.params as { blockId: string };
      assertUuid(blockId, 'blockId');
      const block = await ctx.repos.catalog.findRoomBlockById(actor.tenantId, blockId);
      if (!block) throw notFound('Room block not found');
      const body = parseOrThrow(roomBlockItemInputSchema, request.body);
      const item = await ctx.repos.catalog.addRoomBlockItem(actor.tenantId, {
        roomBlockId: blockId,
        ...body,
      });
      return reply.status(201).send({ item });
    },
  );

  app.patch(
    '/api/v1/room-blocks/:blockId/items/:itemId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { blockId, itemId } = request.params as { blockId: string; itemId: string };
      assertUuid(blockId, 'blockId');
      assertUuid(itemId, 'itemId');
      const body = parseOrThrow(updateRoomBlockItemRequestSchema, request.body);
      const updated = await ctx.repos.catalog.updateRoomBlockItem(actor.tenantId, itemId, body);
      if (!updated) throw notFound('Room block item not found');
      return { item: updated };
    },
  );

  app.get(
    '/api/v1/addons',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const query = parseOrThrow(catalogQuerySchema, request.query ?? {});
      const viewerLang = resolveViewerLanguage(
        query.lang ?? query.locale,
        actor.preferredLanguage,
        request.headers['accept-language'],
      );
      const addons = await ctx.repos.catalog.listAddons(actor.tenantId, false);
      const addonIds = addons.map((a) => a.id);
      const [items, links] = await Promise.all([
        ctx.repos.catalog.listAddonItems(actor.tenantId, addonIds),
        addonIds.length > 0
          ? ctx.repos.catalog.listAddonRoomBlocks(actor.tenantId, addonIds)
          : Promise.resolve([]),
      ]);
      const hydrated = await hydrateAddons(ctx, actor.tenantId, viewerLang, addons, items, links);
      return { viewerLanguage: viewerLang, addons: hydrated };
    },
  );

  app.post(
    '/api/v1/addons',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(createAddonRequestSchema, request.body);
      const addon = await ctx.repos.catalog.createAddon(actor.tenantId, body);
      if (body.applicableRoomBlockIds) {
        await ctx.repos.catalog.setAddonRoomBlocks(actor.tenantId, addon.id, body.applicableRoomBlockIds);
      }
      const items = [];
      for (const item of body.items ?? []) {
        items.push(
          await ctx.repos.catalog.addAddonItem(actor.tenantId, {
            addonId: addon.id,
            ...item,
          }),
        );
      }
      return reply.status(201).send({
        addon: { ...addon, applicableRoomBlockIds: body.applicableRoomBlockIds ?? [], items },
      });
    },
  );

  app.patch(
    '/api/v1/addons/:addonId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { addonId } = request.params as { addonId: string };
      assertUuid(addonId, 'addonId');
      const body = parseOrThrow(updateAddonRequestSchema, request.body);
      const { applicableRoomBlockIds, ...patch } = body;
      const updated = await ctx.repos.catalog.updateAddon(actor.tenantId, addonId, patch);
      if (!updated) throw notFound('Add-on not found');
      if (applicableRoomBlockIds !== undefined) {
        await ctx.repos.catalog.setAddonRoomBlocks(actor.tenantId, addonId, applicableRoomBlockIds);
      }
      const links = await ctx.repos.catalog.listAddonRoomBlocks(actor.tenantId, [addonId]);
      return { addon: { ...updated, applicableRoomBlockIds: links.map((l) => l.roomBlockId) } };
    },
  );

  app.post(
    '/api/v1/addons/:addonId/items',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { addonId } = request.params as { addonId: string };
      assertUuid(addonId, 'addonId');
      const addon = await ctx.repos.catalog.findAddonById(actor.tenantId, addonId);
      if (!addon) throw notFound('Add-on not found');
      const body = parseOrThrow(addonItemInputSchema, request.body);
      const item = await ctx.repos.catalog.addAddonItem(actor.tenantId, {
        addonId,
        ...body,
      });
      return reply.status(201).send({ item });
    },
  );

  await registerCustomerCatalogRoute(app, ctx);
}
