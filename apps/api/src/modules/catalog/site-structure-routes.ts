import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createSiteRoomRequestSchema,
  setTemplateBlocksRequestSchema,
  updateSiteRoomRequestSchema,
  upsertSiteAddonConfigRequestSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { resolveViewerLanguage } from '../translations/service.js';
import { registerSiteRoomItemsRoutes } from './site-room-items-route.js';

export async function registerSiteStructureRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/sites/:siteId/rooms',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId } = request.params as { siteId: string };
      assertUuid(siteId, 'siteId');
      const query = (request.query ?? {}) as { lang?: string; locale?: string };
      const viewerLang = resolveViewerLanguage(
        query.lang ?? query.locale,
        actor.preferredLanguage,
        request.headers['accept-language'],
      );
      const site = await ctx.repos.master.findSiteById(actor.tenantId, siteId);
      if (!site) throw notFound('Site not found');
      const [rooms, blocks] = await Promise.all([
        ctx.repos.siteStructure.listSiteRooms(actor.tenantId, siteId, true),
        ctx.repos.catalog.listRoomBlocks(actor.tenantId, false),
      ]);
      const trNames = await ctx.translationOrchestrator.translateEntries(
        actor.tenantId,
        'checklist_section',
        viewerLang,
        blocks.map((b) => ({ key: b.id, sourceLanguage: b.sourceLanguage, sourceText: b.name })),
      );
      const blockMap = new Map(
        blocks.map((b) => [b.id, { raw: b.name, translated: trNames.get(b.id)?.translatedText ?? b.name }]),
      );
      return {
        rooms: rooms.map((r) => ({
          ...r,
          roomBlockName: blockMap.get(r.roomBlockId)?.raw,
          translatedRoomBlockName: blockMap.get(r.roomBlockId)?.translated,
        })),
      };
    },
  );

  app.post(
    '/api/v1/sites/:siteId/rooms',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { siteId } = request.params as { siteId: string };
      assertUuid(siteId, 'siteId');
      const site = await ctx.repos.master.findSiteById(actor.tenantId, siteId);
      if (!site) throw notFound('Site not found');
      const body = parseOrThrow(createSiteRoomRequestSchema, request.body);
      const block = await ctx.repos.catalog.findRoomBlockById(actor.tenantId, body.roomBlockId);
      if (!block) throw notFound('Room block not found');
      const room = await ctx.repos.siteStructure.createSiteRoom(actor.tenantId, {
        siteId,
        ...body,
      });
      return reply.status(201).send({ room });
    },
  );

  app.post(
    '/api/v1/sites/:siteId/rooms/populate-from-template',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request, reply) => {
      const actor = getAuthUser(request);
      const { siteId } = request.params as { siteId: string };
      assertUuid(siteId, 'siteId');
      const body = parseOrThrow(
        z.object({
          templateId: z.string().uuid(),
          replace: z.boolean().default(false),
        }),
        request.body,
      );
      const site = await ctx.repos.master.findSiteById(actor.tenantId, siteId);
      if (!site) throw notFound('Site not found');
      const tpl = await ctx.repos.template.findTemplateById(actor.tenantId, body.templateId);
      if (!tpl) throw notFound('Template not found');

      const existingRooms = await ctx.repos.siteStructure.listSiteRooms(actor.tenantId, siteId, true);
      if (existingRooms.length > 0 && !body.replace) {
        return { skipped: true, createdCount: 0, rooms: existingRooms };
      }
      if (body.replace) {
        for (const r of existingRooms) {
          await ctx.repos.siteStructure.deleteSiteRoom(actor.tenantId, r.id);
        }
      }

      const [tplBlocks, allBlocks] = await Promise.all([
        ctx.repos.catalog.listTemplateBlocks(actor.tenantId, body.templateId),
        ctx.repos.catalog.listRoomBlocks(actor.tenantId, false),
      ]);
      const blockById = new Map(allBlocks.map((b) => [b.id, b]));
      const activeTplBlocks = [...tplBlocks]
        .filter((tb) => {
          const block = blockById.get(tb.roomBlockId);
          return tb.isActive && block?.isActive && block.code !== 'alla_rum';
        })
        .sort((a, b) => a.sortOrder - b.sortOrder);

      const created = [];
      let sortOrder = 10;
      for (const tb of activeTplBlocks) {
        const block = blockById.get(tb.roomBlockId)!;
        const qty = Math.max(1, tb.defaultQuantity || 1);
        for (let idx = 1; idx <= qty; idx += 1) {
          const roomLabel = qty > 1 ? `${block.name} ${idx}` : block.name;
          const room = await ctx.repos.siteStructure.createSiteRoom(actor.tenantId, {
            siteId,
            roomBlockId: block.id,
            label: roomLabel,
            sourceLanguage: block.sourceLanguage,
            quantityIndex: idx,
            floor: 0,
            extraMinutes: 0,
            sortOrder,
          });
          created.push(room);
          sortOrder += 10;
        }
      }
      return reply.status(201).send({ skipped: false, createdCount: created.length, rooms: created });
    },
  );

  app.patch(
    '/api/v1/sites/:siteId/rooms/:roomId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId, roomId } = request.params as { siteId: string; roomId: string };
      assertUuid(siteId, 'siteId');
      assertUuid(roomId, 'roomId');
      const body = parseOrThrow(updateSiteRoomRequestSchema, request.body);
      const existing = await ctx.repos.siteStructure.findSiteRoomById(actor.tenantId, roomId);
      if (!existing || existing.siteId !== siteId) throw notFound('Site room not found');
      const updated = await ctx.repos.siteStructure.updateSiteRoom(actor.tenantId, roomId, body);
      return { room: updated };
    },
  );

  app.delete(
    '/api/v1/sites/:siteId/rooms/:roomId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId, roomId } = request.params as { siteId: string; roomId: string };
      assertUuid(siteId, 'siteId');
      assertUuid(roomId, 'roomId');
      const existing = await ctx.repos.siteStructure.findSiteRoomById(actor.tenantId, roomId);
      if (!existing || existing.siteId !== siteId) throw notFound('Site room not found');
      const deleted = await ctx.repos.siteStructure.deleteSiteRoom(actor.tenantId, roomId);
      return { room: deleted };
    },
  );

  app.get(
    '/api/v1/sites/:siteId/addons',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId } = request.params as { siteId: string };
      assertUuid(siteId, 'siteId');
      const site = await ctx.repos.master.findSiteById(actor.tenantId, siteId);
      if (!site) throw notFound('Site not found');
      const configs = await ctx.repos.siteStructure.listSiteAddonConfigs(actor.tenantId, siteId, true);
      return { configs };
    },
  );

  app.put(
    '/api/v1/sites/:siteId/addons/:addonId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId, addonId } = request.params as { siteId: string; addonId: string };
      assertUuid(siteId, 'siteId');
      assertUuid(addonId, 'addonId');
      const site = await ctx.repos.master.findSiteById(actor.tenantId, siteId);
      if (!site) throw notFound('Site not found');
      const addon = await ctx.repos.catalog.findAddonById(actor.tenantId, addonId);
      if (!addon) throw notFound('Add-on not found');
      const body = parseOrThrow(upsertSiteAddonConfigRequestSchema, request.body);
      const config = await ctx.repos.siteStructure.upsertSiteAddonConfig(actor.tenantId, {
        siteId,
        addonId,
        ...body,
      });
      return { config };
    },
  );

  app.delete(
    '/api/v1/sites/:siteId/addons/:addonId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { siteId, addonId } = request.params as { siteId: string; addonId: string };
      assertUuid(siteId, 'siteId');
      assertUuid(addonId, 'addonId');
      const deleted = await ctx.repos.siteStructure.deleteSiteAddonConfig(actor.tenantId, siteId, addonId);
      if (!deleted) throw notFound('Site add-on config not found');
      return { config: deleted };
    },
  );

  app.put(
    '/api/v1/templates/:templateId/blocks',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { templateId } = request.params as { templateId: string };
      assertUuid(templateId, 'templateId');
      const existing = await ctx.repos.template.findTemplateById(actor.tenantId, templateId);
      if (!existing) throw notFound('Template not found');
      const body = parseOrThrow(setTemplateBlocksRequestSchema, request.body);
      for (const b of body.blocks) {
        const found = await ctx.repos.catalog.findRoomBlockById(actor.tenantId, b.roomBlockId);
        if (!found) throw notFound('Room block not found');
      }
      const blocks = await ctx.repos.catalog.setTemplateBlocks(actor.tenantId, templateId, body.blocks);
      return { blocks };
    },
  );

  await registerSiteRoomItemsRoutes(app, ctx);
}
