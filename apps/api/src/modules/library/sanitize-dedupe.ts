import type { SanitizeCandidateItemDto, SanitizeProposalActionDto } from '@checklist/shared';

export function normalizeTaskKey(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[.,;:!?()[\]]+/g, '')
    .replace(/\s+/g, ' ');
}

function mergeCandidateMetadata(
  winner: SanitizeCandidateItemDto,
  loser: SanitizeCandidateItemDto,
): SanitizeCandidateItemDto {
  const instr = winner.instructions ?? loser.instructions ?? null;
  const prereq = winner.prerequisites ?? loser.prerequisites ?? null;
  const minA = winner.estimatedMinutes ?? 0;
  const minB = loser.estimatedMinutes ?? 0;
  return {
    ...winner,
    instructions: instr,
    prerequisites: prereq,
    estimatedMinutes: Math.max(minA, minB) || 5,
  };
}

/**
 * Deterministically unifies exact normalized sourceText duplicates across all Stage 1/2
 * actions (including split siblings!). For 1-result actions, combines them into a single
 * `merge` action. For split actions, aligns the duplicate child to the winner's canonical
 * `code`/`sourceText`/`instructions` so transactional `apply` reuses one item ID and remaps
 * all room_block_item_links cleanly with zero `_2` duplicates.
 */
export function dedupeExactProposalActions(
  actions: SanitizeProposalActionDto[],
): SanitizeProposalActionDto[] {
  const canonicalByText = new Map<
    string,
    { actionIdx: number; itemIdx: number; item: SanitizeCandidateItemDto }
  >();

  // First pass: pick canonical winner per normalized text and merge instructions/minutes
  const working: SanitizeProposalActionDto[] = actions.map((a) => ({
    ...a,
    sourceItemIds: [...a.sourceItemIds],
    sourceItems: [...a.sourceItems],
    resultItems: a.resultItems.map((r) => ({ ...r })),
  }));

  working.forEach((act, actionIdx) => {
    act.resultItems.forEach((item, itemIdx) => {
      const key = normalizeTaskKey(item.sourceText);
      const existing = canonicalByText.get(key);
      if (!existing) {
        canonicalByText.set(key, { actionIdx, itemIdx, item });
      } else {
        const merged = mergeCandidateMetadata(existing.item, item);
        existing.item = merged;
        working[existing.actionIdx]!.resultItems[existing.itemIdx] = merged;
        working[actionIdx]!.resultItems[itemIdx] = { ...merged };
      }
    });
  });

  // Second pass: collapse 1-result actions that share the exact same canonical text
  const singleWinnerByKey = new Map<string, number>();
  const dropped = new Set<number>();

  working.forEach((act, actionIdx) => {
    if (act.resultItems.length !== 1) return;
    const key = normalizeTaskKey(act.resultItems[0]!.sourceText);
    const prevIdx = singleWinnerByKey.get(key);
    if (prevIdx === undefined) {
      singleWinnerByKey.set(key, actionIdx);
      return;
    }
    const winner = working[prevIdx]!;
    const sourceMap = new Map(winner.sourceItems.map((s) => [s.id, s]));
    for (const s of act.sourceItems) sourceMap.set(s.id, s);
    winner.sourceItems = Array.from(sourceMap.values());
    winner.sourceItemIds = Array.from(sourceMap.keys());
    winner.action = 'merge';
    winner.resultItems[0] = mergeCandidateMetadata(winner.resultItems[0]!, act.resultItems[0]!);
    winner.reason = winner.reason ?? 'Merged exact duplicate';
    dropped.add(actionIdx);
  });

  return working.filter((_, idx) => !dropped.has(idx));
}
