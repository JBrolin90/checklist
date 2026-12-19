import type { FastifyInstance } from 'fastify';
import { setRoomBlockItemLinksSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { getAncestorRoomBlocks } from '../catalog/room-block-inheritance.js';

export async function registerRoomBlockItemLinksRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.get(
    '/api/v1/room-blocks/:blockId/item-links',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { blockId } = request.params as { blockId: string };
      assertUuid(blockId, 'blockId');
      const [allBlocks, allLinks] = await Promise.all([
        ctx.repos.catalog.listRoomBlocks(actor.tenantId, false),
        ctx.repos.library.listRoomBlockItemLinks(actor.tenantId),
      ]);
      const blockById = new Map(allBlocks.map((b) => [b.id, b]));
      const links = allLinks.filter((l) => l.roomBlockId === blockId);
      const seenItemIds = new Set(links.map((l) => l.itemId));
      const ancestors = getAncestorRoomBlocks(blockId, blockById);
      const inheritedLinks = [];
      for (const anc of ancestors) {
        for (const l of allLinks) {
          if (l.roomBlockId !== anc.id || !l.isActive || seenItemIds.has(l.itemId)) continue;
          seenItemIds.add(l.itemId);
          inheritedLinks.push({
            ...l,
            sourceRoomBlockId: anc.id,
            sourceRoomBlockName: anc.name,
          });
        }
      }
      return { links, inheritedLinks };
    },
  );

  app.put(
    '/api/v1/room-blocks/:blockId/item-links',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { blockId } = request.params as { blockId: string };
      assertUuid(blockId, 'blockId');
      const block = await ctx.repos.catalog.findRoomBlockById(actor.tenantId, blockId);
      if (!block) throw notFound('Room block not found');
      const body = parseOrThrow(setRoomBlockItemLinksSchema, request.body);
      const links = await ctx.repos.library.setRoomBlockItemLinks(actor.tenantId, blockId, body.links);
      return { links };
    },
  );
}
