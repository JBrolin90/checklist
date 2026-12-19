import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { checklistTemplates, jobTypes, roomBlocks } from '@checklist/db';
import {
  applySanitizeEntitiesSchema,
  sanitizeLibraryScopeSchema,
} from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { runEntitySanitizationPreview } from './sanitize-entities.js';
import {
  applyRoomBlockInherit,
  applyRoomBlockSplit,
  applyTemplateInherit,
} from './sanitize-entities-apply.js';

export async function registerEntitySanitizeRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.post(
    '/api/v1/library/sanitize/:scope/preview',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { scope: rawScope } = request.params as { scope: string };
      const scope = parseOrThrow(sanitizeLibraryScopeSchema, rawScope);

      if (scope === 'room_types') {
        const [rows, allItems, allLinks] = await Promise.all([
          ctx.repos.catalog.listRoomBlocks(actor.tenantId, true),
          ctx.repos.library.listCatalogItems(actor.tenantId, true),
          ctx.repos.library.listRoomBlockItemLinks(actor.tenantId),
        ]);
        const itemById = new Map(allItems.map((i) => [i.id, i]));
        return runEntitySanitizationPreview(
          ctx.config,
          scope,
          rows.map((r) => ({
            id: r.id,
            code: r.code,
            name: r.name,
            category: r.category,
            parentId: r.parentRoomBlockId,
            linkedItems: allLinks
              .filter((l) => l.roomBlockId === r.id && l.isActive)
              .map((l) => itemById.get(l.itemId))
              .filter((i): i is NonNullable<typeof i> => Boolean(i))
              .map((i) => ({ id: i.id, code: i.code, name: i.sourceText })),
          })),
        );
      }

      if (scope === 'premise_types') {
        const rows = (await ctx.repos.template.listTemplates(actor.tenantId)).filter(
          (t) => t.isActive,
        );
        return runEntitySanitizationPreview(
          ctx.config,
          scope,
          rows.map((t) => ({
            id: t.id,
            code: null,
            name: t.name,
            category: t.category,
            parentId: t.parentTemplateId,
          })),
        );
      }

      const rows = (await ctx.repos.master.listJobTypes(actor.tenantId)).filter((j) => j.isActive);
      return runEntitySanitizationPreview(
        ctx.config,
        scope,
        rows.map((j) => ({
          id: j.id,
          code: j.code,
          name: j.name,
          category: j.category,
          isRutEligible: j.defaultIsRutEligible,
        })),
      );
    },
  );

  app.post(
    '/api/v1/library/sanitize/:scope/apply',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const { scope: rawScope } = request.params as { scope: string };
      const scope = parseOrThrow(sanitizeLibraryScopeSchema, rawScope);
      const body = parseOrThrow(applySanitizeEntitiesSchema, request.body);

      return ctx.db.transaction(async (tx) => {
        let updatedCount = 0;
        let deactivatedCount = 0;
        const now = new Date();

        for (const ch of body.changes) {
          if (ch.action === 'keep' || ch.action === 'split_note' || ch.action === 'inherit_note') {
            continue;
          }

          if (scope === 'room_types') {
            if (ch.action === 'split' && ch.suggestedSplits && ch.suggestedSplits.length >= 2) {
              const out = await applyRoomBlockSplit(
                tx,
                actor.tenantId,
                ch.targetId,
                ch.suggestedSplits,
                now,
              );
              updatedCount += out.createdOrUpdated;
              deactivatedCount += out.deactivated;
            } else if (ch.action === 'inherit' && ch.suggestedParentId) {
              if (await applyRoomBlockInherit(tx, actor.tenantId, ch.targetId, ch.suggestedParentId, now)) {
                updatedCount += 1;
              }
            } else if (ch.action === 'deactivate') {
              const res = await tx
                .update(roomBlocks)
                .set({ isActive: false, updatedAt: now })
                .where(and(eq(roomBlocks.tenantId, actor.tenantId), eq(roomBlocks.id, ch.targetId)))
                .returning();
              if (res.length > 0) deactivatedCount += 1;
            } else {
              const patch: Partial<typeof roomBlocks.$inferInsert> = { updatedAt: now };
              if (ch.suggestedCode) patch.code = ch.suggestedCode;
              if (ch.suggestedName) patch.name = ch.suggestedName;
              if (ch.suggestedCategory) patch.category = ch.suggestedCategory;
              const res = await tx
                .update(roomBlocks)
                .set(patch)
                .where(and(eq(roomBlocks.tenantId, actor.tenantId), eq(roomBlocks.id, ch.targetId)))
                .returning();
              if (res.length > 0) updatedCount += 1;
            }
          } else if (scope === 'premise_types') {
            if (ch.action === 'inherit' && ch.suggestedParentId) {
              if (await applyTemplateInherit(tx, actor.tenantId, ch.targetId, ch.suggestedParentId, now)) {
                updatedCount += 1;
              }
            } else if (ch.action === 'deactivate') {
              const res = await tx
                .update(checklistTemplates)
                .set({ isActive: false, updatedAt: now })
                .where(
                  and(
                    eq(checklistTemplates.tenantId, actor.tenantId),
                    eq(checklistTemplates.id, ch.targetId),
                  ),
                )
                .returning();
              if (res.length > 0) deactivatedCount += 1;
            } else {
              const patch: Partial<typeof checklistTemplates.$inferInsert> = { updatedAt: now };
              if (ch.suggestedName) patch.name = ch.suggestedName;
              if (ch.suggestedCategory) patch.category = ch.suggestedCategory;
              const res = await tx
                .update(checklistTemplates)
                .set(patch)
                .where(
                  and(
                    eq(checklistTemplates.tenantId, actor.tenantId),
                    eq(checklistTemplates.id, ch.targetId),
                  ),
                )
                .returning();
              if (res.length > 0) updatedCount += 1;
            }
          } else {
            if (ch.action === 'deactivate') {
              const res = await tx
                .update(jobTypes)
                .set({ isActive: false, updatedAt: now })
                .where(and(eq(jobTypes.tenantId, actor.tenantId), eq(jobTypes.id, ch.targetId)))
                .returning();
              if (res.length > 0) deactivatedCount += 1;
            } else {
              const patch: Partial<typeof jobTypes.$inferInsert> = { updatedAt: now };
              if (ch.suggestedCode) patch.code = ch.suggestedCode;
              if (ch.suggestedName) patch.name = ch.suggestedName;
              if (ch.suggestedCategory) patch.category = ch.suggestedCategory;
              if (ch.suggestedIsRutEligible !== undefined && ch.suggestedIsRutEligible !== null) {
                patch.defaultIsRutEligible = ch.suggestedIsRutEligible;
              }
              const res = await tx
                .update(jobTypes)
                .set(patch)
                .where(and(eq(jobTypes.tenantId, actor.tenantId), eq(jobTypes.id, ch.targetId)))
                .returning();
              if (res.length > 0) updatedCount += 1;
            }
          }
        }

        return { updatedCount, deactivatedCount };
      });
    },
  );
}
