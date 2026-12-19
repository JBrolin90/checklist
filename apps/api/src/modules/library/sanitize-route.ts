import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { catalogItems, roomBlockItemLinks } from '@checklist/db';
import { applySanitizeCatalogSchema, sanitizeSingleItemSchema } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { badRequest, parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';
import { normalizeTaskKey } from './sanitize-dedupe.js';
import { freeInactiveCode, pickUniqueCode } from './sanitize-codes.js';
import { runCatalogSanitizationPreview, sanitizeCatalogCode } from './sanitize-service.js';
import { checkSingleItemWithSanitizer } from './sanitize-single.js';

export async function registerCatalogSanitizeRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.post(
    '/api/v1/catalog-items/sanitize/check-single',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(sanitizeSingleItemSchema, request.body);
      const activeItems = await ctx.repos.library.listCatalogItems(actor.tenantId, true);
      return checkSingleItemWithSanitizer(ctx.config, body, activeItems);
    },
  );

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
        const itemsByCode = new Map(allItems.map((i) => [i.code, i]));
        const usedCodes = new Set(allItems.map((i) => i.code));
        const activeByCode = new Map(
          allItems.filter((i) => i.isActive).map((i) => [i.code, i]),
        );
        const activeByText = new Map(
          allItems.filter((i) => i.isActive).map((i) => [normalizeTaskKey(i.sourceText), i]),
        );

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

          const renameTarget =
            action.action === 'rename' && sourceItems.length === 1 && action.resultItems.length === 1
              ? action.resultItems[0]!
              : null;
          const renameDesiredCode = renameTarget ? sanitizeCatalogCode(renameTarget.code, 'item') : '';
          const renameCollision = renameTarget
            ? activeByCode.get(renameDesiredCode) ?? activeByText.get(normalizeTaskKey(renameTarget.sourceText))
            : undefined;

          if (renameTarget && (!renameCollision || renameCollision.id === primarySource.id)) {
            if (renameDesiredCode !== primarySource.code) {
              await freeInactiveCode(tx, actor.tenantId, renameDesiredCode, itemsByCode, usedCodes, now);
            }
            const nextCode = pickUniqueCode(renameDesiredCode, usedCodes, primarySource.code);
            if (nextCode !== primarySource.code) {
              usedCodes.delete(primarySource.code);
              itemsByCode.delete(primarySource.code);
              activeByCode.delete(primarySource.code);
            }
            activeByText.delete(normalizeTaskKey(primarySource.sourceText));
            await tx
              .update(catalogItems)
              .set({
                code: nextCode,
                sourceText: renameTarget.sourceText,
                instructions: renameTarget.instructions !== undefined ? renameTarget.instructions : primarySource.instructions,
                prerequisites: renameTarget.prerequisites !== undefined ? renameTarget.prerequisites : primarySource.prerequisites,
                estimatedMinutes: renameTarget.estimatedMinutes ?? primarySource.estimatedMinutes,
                frequencyType: renameTarget.frequencyType ?? primarySource.frequencyType,
                cadenceInterval: renameTarget.cadenceInterval !== undefined ? renameTarget.cadenceInterval : primarySource.cadenceInterval,
                cadenceOffset: renameTarget.cadenceOffset !== undefined ? renameTarget.cadenceOffset : primarySource.cadenceOffset,
                calendarUnit: renameTarget.calendarUnit !== undefined ? renameTarget.calendarUnit : primarySource.calendarUnit,
                pricingMode: renameTarget.pricingMode ?? primarySource.pricingMode,
                defaultPriceOre: renameTarget.defaultPriceOre ?? primarySource.defaultPriceOre,
                unitLabel: renameTarget.unitLabel !== undefined ? renameTarget.unitLabel : primarySource.unitLabel,
                isRutEligible: renameTarget.isRutEligible ?? primarySource.isRutEligible,
                customerBookable: renameTarget.customerBookable ?? primarySource.customerBookable,
                updatedAt: now,
              })
              .where(and(eq(catalogItems.tenantId, actor.tenantId), eq(catalogItems.id, primarySource.id)));
            primarySource.code = nextCode;
            primarySource.sourceText = renameTarget.sourceText;
            itemsByCode.set(nextCode, primarySource);
            activeByCode.set(nextCode, primarySource);
            activeByText.set(normalizeTaskKey(renameTarget.sourceText), primarySource);
            updatedCount += 1;
            continue;
          }

          const reusedIds = new Set<string>();
          const resultItemIds: string[] = [];

          for (const res of action.resultItems) {
            const sanitizedCode = sanitizeCatalogCode(res.code, 'item');
            const textKey = normalizeTaskKey(res.sourceText);

            // 1. Reuse an existing active item matching code or normalized sourceText (no `_2` bloat!)
            const existingWinner =
              activeByCode.get(sanitizedCode) ?? activeByText.get(textKey);
            if (existingWinner && (!sourceIdSet.has(existingWinner.id) || !reusedIds.has(existingWinner.id))) {
              if (sourceIdSet.has(existingWinner.id)) {
                reusedIds.add(existingWinner.id);
              }
              const nextInstr = res.instructions ?? existingWinner.instructions;
              const nextPrereq = res.prerequisites ?? existingWinner.prerequisites;
              if (
                sourceIdSet.has(existingWinner.id) ||
                nextInstr !== existingWinner.instructions ||
                nextPrereq !== existingWinner.prerequisites
              ) {
                await tx
                  .update(catalogItems)
                  .set({
                    sourceText: res.sourceText,
                    instructions: nextInstr,
                    prerequisites: nextPrereq,
                    estimatedMinutes: res.estimatedMinutes ?? existingWinner.estimatedMinutes,
                    isActive: true,
                    updatedAt: now,
                  })
                  .where(and(eq(catalogItems.tenantId, actor.tenantId), eq(catalogItems.id, existingWinner.id)));
                existingWinner.instructions = nextInstr;
                existingWinner.prerequisites = nextPrereq;
                updatedCount += 1;
              }
              if (!resultItemIds.includes(existingWinner.id)) {
                resultItemIds.push(existingWinner.id);
              }
              continue;
            }

            // 2. Otherwise insert a fresh canonical item (freeing any inactive legacy code collision first)
            await freeInactiveCode(tx, actor.tenantId, sanitizedCode, itemsByCode, usedCodes, now);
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
            itemsByCode.set(inserted!.code, inserted!);
            activeByCode.set(inserted!.code, inserted!);
            activeByText.set(normalizeTaskKey(inserted!.sourceText), inserted!);
            resultItemIds.push(inserted!.id);
            createdCount += 1;
          }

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

            for (const oldLink of blockSourceLinks) {
              if (reusedIds.has(oldLink.itemId) || resultItemIds.includes(oldLink.itemId)) continue;
              await tx
                .delete(roomBlockItemLinks)
                .where(and(eq(roomBlockItemLinks.tenantId, actor.tenantId), eq(roomBlockItemLinks.id, oldLink.id)));
              const idx = allLinks.findIndex((l) => l.id === oldLink.id);
              if (idx >= 0) allLinks.splice(idx, 1);
            }
          }

          for (const src of sourceItems) {
            if (reusedIds.has(src.id) || resultItemIds.includes(src.id)) continue;
            await tx
              .update(catalogItems)
              .set({ isActive: false, updatedAt: now })
              .where(and(eq(catalogItems.tenantId, actor.tenantId), eq(catalogItems.id, src.id)));
            src.isActive = false;
            activeByCode.delete(src.code);
            if (activeByText.get(normalizeTaskKey(src.sourceText))?.id === src.id) {
              activeByText.delete(normalizeTaskKey(src.sourceText));
            }
            deactivatedCount += 1;
          }
        }

        return { createdCount, updatedCount, deactivatedCount, remappedLinksCount };
      });
    },
  );
}
