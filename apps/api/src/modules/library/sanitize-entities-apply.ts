import { and, eq } from 'drizzle-orm';
import {
  checklistTemplates,
  roomBlockItemLinks,
  roomBlocks,
  templateBlocks,
} from '@checklist/db';
import type { RoomCategory } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { assertValidParentRoomBlock } from '../catalog/room-block-inheritance.js';
import { sanitizeCatalogCode } from './sanitize-prompts.js';

export type TxClient = Parameters<Parameters<ApiContext['db']['transaction']>[0]>[0];

export interface SplitRoomBlockTarget {
  code: string;
  name: string;
  category?: RoomCategory | null;
  itemIds?: string[];
}

export async function applyRoomBlockSplit(
  tx: TxClient,
  tenantId: string,
  targetBlockId: string,
  splits: SplitRoomBlockTarget[],
  now: Date,
): Promise<{ createdOrUpdated: number; deactivated: number }> {
  const allBlocks = await tx.select().from(roomBlocks).where(eq(roomBlocks.tenantId, tenantId));
  const source = allBlocks.find((b) => b.id === targetBlockId);
  if (!source || splits.length < 2) return { createdOrUpdated: 0, deactivated: 0 };

  const sourceLinks = await tx
    .select()
    .from(roomBlockItemLinks)
    .where(
      and(eq(roomBlockItemLinks.tenantId, tenantId), eq(roomBlockItemLinks.roomBlockId, source.id)),
    );
  const linkByItemId = new Map(sourceLinks.map((l) => [l.itemId, l]));

  const usedCodes = new Set(allBlocks.map((b) => b.code));
  const byCode = new Map(allBlocks.map((b) => [b.code, b]));
  const resultBlockIds: string[] = [];
  let reusedSource = false;
  let createdOrUpdated = 0;

  for (const sp of splits) {
    const cleanCode = sanitizeCatalogCode(sp.code, sp.name);
    let targetId: string;

    if (cleanCode === source.code && !reusedSource) {
      reusedSource = true;
      await tx
        .update(roomBlocks)
        .set({
          name: sp.name,
          category: sp.category ?? source.category,
          isActive: true,
          updatedAt: now,
        })
        .where(and(eq(roomBlocks.tenantId, tenantId), eq(roomBlocks.id, source.id)));
      targetId = source.id;
      createdOrUpdated += 1;
    } else {
      const existing = byCode.get(cleanCode);
      if (existing && existing.isActive && existing.id !== source.id) {
        targetId = existing.id;
      } else {
        let code = cleanCode;
        if (usedCodes.has(code)) {
          let n = 2;
          while (usedCodes.has(`${cleanCode}_${n}`)) n += 1;
          code = `${cleanCode}_${n}`;
        }
        usedCodes.add(code);
        const [inserted] = await tx
          .insert(roomBlocks)
          .values({
            tenantId,
            code,
            name: sp.name,
            sourceLanguage: source.sourceLanguage,
            category: sp.category ?? source.category,
            baseMinutes: Math.max(0, Math.round(source.baseMinutes / splits.length)),
            sortOrder: source.sortOrder,
            isActive: true,
          })
          .returning();
        targetId = inserted!.id;
        byCode.set(code, inserted!);
        createdOrUpdated += 1;
      }
    }

    // Assign distributed items (fallback: copy all source items if LLM omitted itemIds)
    const desiredItemIds =
      sp.itemIds && sp.itemIds.length > 0
        ? Array.from(new Set(sp.itemIds))
        : sourceLinks.map((l) => l.itemId);

    for (let i = 0; i < desiredItemIds.length; i += 1) {
      const itemId = desiredItemIds[i]!;
      const orig = linkByItemId.get(itemId);
      await tx
        .insert(roomBlockItemLinks)
        .values({
          tenantId,
          roomBlockId: targetId,
          itemId,
          sortOrder: orig?.sortOrder ?? (i + 1) * 10,
          overrideEstimatedMinutes: orig?.overrideEstimatedMinutes ?? null,
          overrideFrequencyType: orig?.overrideFrequencyType ?? null,
          overrideInstructions: orig?.overrideInstructions ?? null,
          isActive: true,
        })
        .onConflictDoNothing();
    }
    resultBlockIds.push(targetId);
  }

  // Remap template_blocks referencing the old compound room type
  const tplRefs = await tx
    .select()
    .from(templateBlocks)
    .where(and(eq(templateBlocks.tenantId, tenantId), eq(templateBlocks.roomBlockId, source.id)));
  for (const ref of tplRefs) {
    for (let i = 0; i < resultBlockIds.length; i += 1) {
      const newBlockId = resultBlockIds[i]!;
      if (newBlockId === source.id) continue;
      await tx
        .insert(templateBlocks)
        .values({
          tenantId,
          templateId: ref.templateId,
          roomBlockId: newBlockId,
          defaultQuantity: ref.defaultQuantity,
          sortOrder: ref.sortOrder + i,
          isActive: ref.isActive,
        })
        .onConflictDoNothing();
    }
  }

  // If the original compound block wasn't reused in place, soft-deactivate it
  let deactivated = 0;
  if (!reusedSource) {
    // Also remove stale links pointing to the deactivated source block so counts stay clean
    await tx
      .delete(templateBlocks)
      .where(and(eq(templateBlocks.tenantId, tenantId), eq(templateBlocks.roomBlockId, source.id)));
    await tx
      .update(roomBlocks)
      .set({ isActive: false, updatedAt: now })
      .where(and(eq(roomBlocks.tenantId, tenantId), eq(roomBlocks.id, source.id)));
    deactivated = 1;
  } else {
    // Prune items from the reused source block that were moved ONLY to sibling split blocks
    const keepForSource = new Set(
      splits.find((s) => sanitizeCatalogCode(s.code, s.name) === source.code)?.itemIds ?? [],
    );
    if (keepForSource.size > 0) {
      for (const oldLink of sourceLinks) {
        if (!keepForSource.has(oldLink.itemId)) {
          await tx
            .delete(roomBlockItemLinks)
            .where(
              and(eq(roomBlockItemLinks.tenantId, tenantId), eq(roomBlockItemLinks.id, oldLink.id)),
            );
        }
      }
    }
  }

  return { createdOrUpdated, deactivated };
}

export async function applyRoomBlockInherit(
  tx: TxClient,
  tenantId: string,
  targetBlockId: string,
  parentBlockId: string,
  now: Date,
): Promise<boolean> {
  const allBlocks = await tx.select().from(roomBlocks).where(eq(roomBlocks.tenantId, tenantId));
  assertValidParentRoomBlock(targetBlockId, parentBlockId, new Map(allBlocks.map((b) => [b.id, b])));
  const res = await tx
    .update(roomBlocks)
    .set({ parentRoomBlockId: parentBlockId, updatedAt: now })
    .where(and(eq(roomBlocks.tenantId, tenantId), eq(roomBlocks.id, targetBlockId)))
    .returning();
  return res.length > 0;
}

export async function applyTemplateInherit(
  tx: TxClient,
  tenantId: string,
  targetTemplateId: string,
  parentTemplateId: string,
  now: Date,
): Promise<boolean> {
  if (targetTemplateId === parentTemplateId) return false;
  const res = await tx
    .update(checklistTemplates)
    .set({ parentTemplateId, updatedAt: now })
    .where(
      and(eq(checklistTemplates.tenantId, tenantId), eq(checklistTemplates.id, targetTemplateId)),
    )
    .returning();
  return res.length > 0;
}
