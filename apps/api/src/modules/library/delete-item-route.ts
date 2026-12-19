import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { catalogItems, roomBlockItemLinks } from '@checklist/db';
import type { ApiContext } from '../../types.js';
import { assertUuid, notFound } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

export async function registerDeleteCatalogItemRoute(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.delete(
    '/api/v1/catalog-items/:itemId',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { itemId } = request.params as { itemId: string };
      assertUuid(itemId, 'itemId');

      return ctx.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(catalogItems)
          .set({ isActive: false, updatedAt: new Date() })
          .where(and(eq(catalogItems.tenantId, actor.tenantId), eq(catalogItems.id, itemId)))
          .returning();
        if (!updated) throw notFound('Catalog item not found');

        const removedLinks = await tx
          .delete(roomBlockItemLinks)
          .where(
            and(
              eq(roomBlockItemLinks.tenantId, actor.tenantId),
              eq(roomBlockItemLinks.itemId, itemId),
            ),
          )
          .returning();

        return {
          deleted: true,
          itemId,
          unlinkedRoomBlocksCount: removedLinks.length,
        };
      });
    },
  );
}
