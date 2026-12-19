import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { catalogItems, roomBlockItemLinks } from '@checklist/db';
import { applySanitizeCatalogSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { badRequest, parseOrThrow } from '../../http-errors.js';
import { requireRole, getAuthUser } from '../auth/guard.js';
import { runCatalogSanitizationPreview, sanitizeCatalogCode } from './sanitize-service.js';

function pickUniqueCode(desired: string, usedCodes: Set<string>, allowOwnCode?: string): string {
  const base = sanitizeCatalogCode(desired, 'item');
  if (base === allowOwnCode || !usedCodes.has(base)) {
    usedCodes.add(base);
    return base;
  }
  for (let n = 2; n < 1000; n += 1) {
    const suffix = `_${n}`;
    const candidate = `${base.slice(0, 64 - suffix.length)}${suffix}`;
    if (!usedCodes.has(candidate)) {
      usedCodes.add(candidate);
      return candidate;
    }
  }
  const fallback = `${base.slice(0, 55)}_${Date.now().toString(36).slice(-8)}`;
  usedCodes.add(fallback);
  return fallback;
}

export async function registerCatalogSanitizeRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.post(
    '/api/v1/catalog-items/sanitize/preview',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const activeItems = await ctx.repos.library.listCatalogItems(actor.tenantId, true);
      return runCatalogSanitizationPreview(ctx.config, activeItems);
    },
  );

  app.post(
    '/api/v1/catalog-items/sanitize/apply',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(applySanitizeCatalogSchema, request.body);

      return ctx.db.transaction(async (tx) => {
        const allItems = await tx
          .select()
          .from(catalogItems)
          .where(eq(catalogItems.tenantId, actor.tenantId));
        const itemsById = new Map(allItems.map((i) => [i.id, i]));
        const usedCodes = new Set(allItems.map((i) => i.code));

        const allLinks = await tx
          .select()
          .from(roomBlockItemLinks)
          .where(eq(roomBlockItemLinks.tenantId, actor.tenantId));

        let createdCount = 0;
        let updatedCount = 0;
        let deactivatedCount = 0;
        let remappedLinksCount = 0;

        for (const action of body.actions) {
          if (action.action === 'keep') continue;

          const sourceItems = action.sourceItemIds
            .map((id) => itemsById.get(id))
            .filter((row): row is NonNullable<typeof row> => row !== undefined);
          if (sourceItems.length === 0) {
            throw badRequest('One or more sourceItemIds do not belong to this tenant');
          }
          const primarySource = sourceItems[0]!;
          const sourceIdSet = new Set(sourceItems.map((s) => s.id));
          const now = new Date();

          // 1 -> 1 rename updates in-place so UUID & links stay untouched
          if (action.action === 'rename' && sourceItems.length === 1 && action.resultItems.length === 1) {
            const target = action.resultItems[0]!;
            const nextCode = pickUniqueCode(target.code, usedCodes, primarySource.code);
            if (nextCode !== primarySource.code) usedCodes.delete(primarySource.code);
            await tx
              .update(catalogItems)
              .set({
                code: nextCode,
                sourceText: target.sourceText,
                instructions: target.instructions !== undefined ? target.instructions : primarySource.instructions,
                prerequisites: target.prerequisites !== undefined ? target.prerequisites : primarySource.prerequisites,
                estimatedMinutes: target.estimatedMinutes ?? primarySource.estimatedMinutes,
                frequencyType: target.frequencyType ?? primarySource.frequencyType,
                cadenceInterval: target.cadenceInterval !== undefined ? target.cadenceInterval : primarySource.cadenceInterval,
                cadenceOffset: target.cadenceOffset !== undefined ? target.cadenceOffset : primarySource.cadenceOffset,
                calendarUnit: target.calendarUnit !== undefined ? target.calendarUnit : primarySource.calendarUnit,
                pricingMode: target.pricingMode ?? primarySource.pricingMode,
                defaultPriceOre: target.defaultPriceOre ?? primarySource.defaultPriceOre,
                unitLabel: target.unitLabel !== undefined ? target.unitLabel : primarySource.unitLabel,
                isRutEligible: target.isRutEligible ?? primarySource.isRutEligible,
                customerBookable: target.customerBookable ?? primarySource.customerBookable,
                updatedAt: now,
              })
              .where(and(eq(catalogItems.tenantId, actor.tenantId), eq(catalogItems.id, primarySource.id)));
            primarySource.code = nextCode;
            updatedCount += 1;
            continue;
          }

          // Split / merge: reuse any source row whose code matches a result item; create the rest; deactivate un-reused sources
          const reusedIds = new Set<string>();
          const resultItemIds: string[] = [];

          for (const res of action.resultItems) {
            const sanitizedCode = sanitizeCatalogCode(res.code, 'item');
            const reusable = sourceItems.find((s) => !reusedIds.has(s.id) && s.code === sanitizedCode);

            if (reusable) {
              reusedIds.add(reusable.id);
              await tx
                .update(catalogItems)
                .set({
                  sourceText: res.sourceText,
                  instructions: res.instructions !== undefined ? res.instructions : reusable.instructions,
                  prerequisites: res.prerequisites !== undefined ? res.prerequisites : reusable.prerequisites,
                  estimatedMinutes: res.estimatedMinutes ?? reusable.estimatedMinutes,
                  frequencyType: res.frequencyType ?? reusable.frequencyType,
                  cadenceInterval: res.cadenceInterval !== undefined ? res.cadenceInterval : reusable.cadenceInterval,
                  cadenceOffset: res.cadenceOffset !== undefined ? res.cadenceOffset : reusable.cadenceOffset,
                  calendarUnit: res.calendarUnit !== undefined ? res.calendarUnit : reusable.calendarUnit,
                  pricingMode: res.pricingMode ?? reusable.pricingMode,
                  defaultPriceOre: res.defaultPriceOre ?? reusable.defaultPriceOre,
                  unitLabel: res.unitLabel !== undefined ? res.unitLabel : reusable.unitLabel,
                  isRutEligible: res.isRutEligible ?? reusable.isRutEligible,
                  customerBookable: res.customerBookable ?? reusable.customerBookable,
                  isActive: true,
                  updatedAt: now,
                })
                .where(and(eq(catalogItems.tenantId, actor.tenantId), eq(catalogItems.id, reusable.id)));
              resultItemIds.push(reusable.id);
              updatedCount += 1;
            } else {
              const code = pickUniqueCode(sanitizedCode, usedCodes);
              const [inserted] = await tx
                .insert(catalogItems)
                .values({
                  tenantId: actor.tenantId,
                  code,
                  sourceLanguage: primarySource.sourceLanguage,
                  sourceText: res.sourceText,
                  instructions: res.instructions !== undefined ? res.instructions : null,
                  prerequisites: res.prerequisites !== undefined ? res.prerequisites : primarySource.prerequisites,
                  frequencyType: res.frequencyType ?? primarySource.frequencyType,
                  cadenceInterval: res.cadenceInterval !== undefined ? res.cadenceInterval : primarySource.cadenceInterval,
                  cadenceOffset: res.cadenceOffset !== undefined ? res.cadenceOffset : primarySource.cadenceOffset,
                  calendarUnit: res.calendarUnit !== undefined ? res.calendarUnit : primarySource.calendarUnit,
                  estimatedMinutes: res.estimatedMinutes ?? primarySource.estimatedMinutes,
                  pricingMode: res.pricingMode ?? primarySource.pricingMode,
                  defaultPriceOre: res.defaultPriceOre ?? primarySource.defaultPriceOre,
                  unitLabel: res.unitLabel !== undefined ? res.unitLabel : primarySource.unitLabel,
                  isRutEligible: res.isRutEligible ?? primarySource.isRutEligible,
                  customerBookable: res.customerBookable ?? primarySource.customerBookable,
                  isActive: true,
                })
                .returning();
              itemsById.set(inserted!.id, inserted!);
              resultItemIds.push(inserted!.id);
              createdCount += 1;
            }
          }

          // Remap room_block_item_links from replaced sources to every resultItemId
          const affectedLinks = allLinks.filter((l) => sourceIdSet.has(l.itemId));
          const byBlock = new Map<string, typeof affectedLinks>();
          for (const link of affectedLinks) {
            const arr = byBlock.get(link.roomBlockId) ?? [];
            arr.push(link);
            byBlock.set(link.roomBlockId, arr);
          }

          for (const [roomBlockId, blockSourceLinks] of byBlock.entries()) {
            const minSort = Math.min(...blockSourceLinks.map((l) => l.sortOrder));
            const anyActive = blockSourceLinks.some((l) => l.isActive);
            const existingTargetIds = new Set(
              allLinks.filter((l) => l.roomBlockId === roomBlockId).map((l) => l.itemId),
            );

            for (let i = 0; i < resultItemIds.length; i += 1) {
              const targetId = resultItemIds[i]!;
              if (existingTargetIds.has(targetId)) continue;
              const [newLink] = await tx
                .insert(roomBlockItemLinks)
                .values({
                  tenantId: actor.tenantId,
                  roomBlockId,
                  itemId: targetId,
                  sortOrder: minSort + i,
                  isActive: anyActive,
                })
                .returning();
              allLinks.push(newLink!);
              existingTargetIds.add(targetId);
              remappedLinksCount += 1;
            }

            // Delete links pointing to deactivated source items
            for (const oldLink of blockSourceLinks) {
              if (reusedIds.has(oldLink.itemId)) continue;
              await tx
                .delete(roomBlockItemLinks)
                .where(and(eq(roomBlockItemLinks.tenantId, actor.tenantId), eq(roomBlockItemLinks.id, oldLink.id)));
              const idx = allLinks.findIndex((l) => l.id === oldLink.id);
              if (idx >= 0) allLinks.splice(idx, 1);
            }
          }

          // Soft-deactivate replaced source items (never hard-delete)
          for (const src of sourceItems) {
            if (reusedIds.has(src.id)) continue;
            await tx
              .update(catalogItems)
              .set({ isActive: false, updatedAt: now })
              .where(and(eq(catalogItems.tenantId, actor.tenantId), eq(catalogItems.id, src.id)));
            src.isActive = false;
            deactivatedCount += 1;
          }
        }

        return { createdCount, updatedCount, deactivatedCount, remappedLinksCount };
      });
    },
  );
}
