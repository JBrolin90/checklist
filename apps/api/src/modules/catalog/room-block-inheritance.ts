import { badRequest } from '../../http-errors.js';

export interface RoomBlockHierarchyNode {
  id: string;
  name: string;
  translatedName?: string;
  parentRoomBlockId?: string | null;
  isActive?: boolean;
}

/**
 * Walks ancestors from immediate parent upward, stopping cleanly on cycles or depth > 5.
 */
export function getAncestorRoomBlocks<T extends RoomBlockHierarchyNode>(
  blockId: string,
  byId: Map<string, T>,
): T[] {
  const result: T[] = [];
  const visited = new Set<string>([blockId]);
  let currentParentId = byId.get(blockId)?.parentRoomBlockId ?? null;

  while (currentParentId && !visited.has(currentParentId) && result.length < 5) {
    visited.add(currentParentId);
    const parent = byId.get(currentParentId);
    if (!parent) break;
    result.push(parent);
    currentParentId = parent.parentRoomBlockId ?? null;
  }

  return result;
}

/**
 * Rejects self-parenting, missing parent IDs, and inheritance cycles.
 */
export function assertValidParentRoomBlock<T extends RoomBlockHierarchyNode>(
  blockId: string | null,
  parentId: string | null | undefined,
  byId: Map<string, T>,
): void {
  if (!parentId) return;
  if (blockId && parentId === blockId) {
    throw badRequest('A room type cannot inherit from itself');
  }
  const parent = byId.get(parentId);
  if (!parent) {
    throw badRequest('Parent room type not found in this tenant');
  }
  if (!blockId) return;

  const ancestorsOfParent = getAncestorRoomBlocks(parentId, byId);
  if (ancestorsOfParent.some((a) => a.id === blockId)) {
    throw badRequest('Room type inheritance cannot contain a cycle');
  }
}

/**
 * Computes effective (own active + non-excluded inherited) active item ID counts for every room block.
 */
export function computeRoomBlockItemCounts<T extends RoomBlockHierarchyNode>(
  blocks: T[],
  ownActiveItemIdsByBlock: Map<string, Set<string>>,
  ownExcludedItemIdsByBlock: Map<string, Set<string>> = new Map(),
): Map<string, { ownCount: number; inheritedCount: number; totalCount: number }> {
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const result = new Map<string, { ownCount: number; inheritedCount: number; totalCount: number }>();

  for (const blk of blocks) {
    const own = ownActiveItemIdsByBlock.get(blk.id) ?? new Set<string>();
    const excluded = ownExcludedItemIdsByBlock.get(blk.id) ?? new Set<string>();
    const inherited = new Set<string>();
    for (const anc of getAncestorRoomBlocks(blk.id, byId)) {
      const ancItems = ownActiveItemIdsByBlock.get(anc.id);
      if (!ancItems) continue;
      for (const itemId of ancItems) {
        if (!own.has(itemId) && !excluded.has(itemId)) inherited.add(itemId);
      }
    }
    result.set(blk.id, {
      ownCount: own.size,
      inheritedCount: inherited.size,
      totalCount: own.size + inherited.size,
    });
  }

  return result;
}
