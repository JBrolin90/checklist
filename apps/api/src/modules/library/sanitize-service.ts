import {
  extractJsonObject,
  requestChatCompletionWithFallback,
  type LlmEndpointConfig,
} from '@checklist/llm';
import type {
  SanitizeCandidateItemDto,
  SanitizeCatalogPreviewResponse,
  SanitizeProposalActionDto,
} from '@checklist/shared';
import type { ApiConfig } from '../../config.js';
import { dedupeExactProposalActions } from './sanitize-dedupe.js';
import {
  STAGE1_BATCH_SIZE,
  STAGE1_SYSTEM_PROMPT,
  STAGE2_SYSTEM_PROMPT,
  normalizeActionType,
  sanitizeCatalogCode,
  toCandidateItem,
  toNullableStr,
} from './sanitize-prompts.js';

export { sanitizeCatalogCode };

export interface CatalogItemSnapshot {
  id: string;
  code: string;
  sourceLanguage: string;
  sourceText: string;
  instructions: string | null;
  prerequisites: string | null;
  estimatedMinutes: number;
}

interface RawStage1Action {
  action?: unknown;
  sourceItemIds?: unknown;
  reason?: unknown;
  resultItems?: unknown;
}

interface RawStage1Response {
  actions?: RawStage1Action[];
}

interface RawStage2Merge {
  refIds?: unknown;
  reason?: unknown;
  mergedItem?: unknown;
}

interface RawStage2Response {
  merges?: RawStage2Merge[];
}

function buildEndpoints(config: ApiConfig): {
  primary: LlmEndpointConfig;
  fallback: LlmEndpointConfig | undefined;
} {
  const timeoutMs = Math.max(config.llmTimeoutMs, 180_000);
  const primary: LlmEndpointConfig = {
    baseUrl: config.llmBaseUrl,
    model: config.llmModel,
    apiKey: config.llmApiKey || undefined,
    timeoutMs,
  };
  const fallback: LlmEndpointConfig | undefined = config.llmFallback
    ? {
        baseUrl: config.llmFallback.baseUrl,
        model: config.llmFallback.model,
        apiKey: config.llmFallback.apiKey || undefined,
        timeoutMs: Math.max(config.llmFallback.timeoutMs, 180_000),
      }
    : undefined;
  return { primary, fallback };
}

export async function runCatalogSanitizationPreview(
  config: ApiConfig,
  items: CatalogItemSnapshot[],
): Promise<SanitizeCatalogPreviewResponse> {
  if (items.length === 0) {
    return { modelName: 'none', usedFallback: false, totalBefore: 0, totalAfter: 0, actions: [] };
  }

  const { primary, fallback } = buildEndpoints(config);
  const byId = new Map(items.map((i) => [i.id, i]));
  const coveredIds = new Set<string>();
  const stage1Actions: SanitizeProposalActionDto[] = [];
  let modelName = config.llmModel;
  let usedFallback = false;

  for (let start = 0; start < items.length; start += STAGE1_BATCH_SIZE) {
    const batch = items.slice(start, start + STAGE1_BATCH_SIZE);
    const payload = batch.map((i) => ({
      id: i.id,
      code: i.code,
      sourceText: i.sourceText,
      instructions: i.instructions,
      prerequisites: i.prerequisites,
      estimatedMinutes: i.estimatedMinutes,
    }));

    const resp = await requestChatCompletionWithFallback(primary, fallback, {
      messages: [
        { role: 'system', content: STAGE1_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify({ items: payload }) },
      ],
      temperature: 0,
      maxTokens: config.llmMaxTokens,
      responseFormatJsonObject: true,
    });
    modelName = resp.modelName;
    if (resp.usedFallback) usedFallback = true;

    const parsed = extractJsonObject<RawStage1Response>(resp.content);
    for (const rawAct of Array.isArray(parsed.actions) ? parsed.actions : []) {
      const srcIds = (Array.isArray(rawAct.sourceItemIds) ? rawAct.sourceItemIds : []).filter(
        (id): id is string => typeof id === 'string' && byId.has(id) && !coveredIds.has(id),
      );
      if (srcIds.length === 0) continue;
      const srcItems = srcIds.map((id) => byId.get(id)!);
      const first = srcItems[0]!;
      const rawResults = Array.isArray(rawAct.resultItems) ? rawAct.resultItems : [];
      const resultItems =
        rawResults.length > 0
          ? rawResults.map((r, idx) =>
              toCandidateItem(
                r,
                `${first.code}_${idx + 1}`,
                first.sourceText,
                Math.max(1, Math.round(first.estimatedMinutes / rawResults.length)),
              ),
            )
          : [toCandidateItem({}, first.code, first.sourceText, first.estimatedMinutes)];

      for (const id of srcIds) coveredIds.add(id);
      stage1Actions.push({
        id: `s1-${stage1Actions.length + 1}`,
        action: normalizeActionType(rawAct.action, srcIds.length, resultItems.length),
        sourceItemIds: srcIds,
        sourceItems: srcItems.map((s) => ({ id: s.id, code: s.code, sourceText: s.sourceText })),
        resultItems,
        reason: toNullableStr(rawAct.reason) ?? undefined,
      });
    }

    for (const item of batch) {
      if (!coveredIds.has(item.id)) {
        coveredIds.add(item.id);
        stage1Actions.push({
          id: `s1-keep-${stage1Actions.length + 1}`,
          action: 'keep',
          sourceItemIds: [item.id],
          sourceItems: [{ id: item.id, code: item.code, sourceText: item.sourceText }],
          resultItems: [
            {
              code: item.code,
              sourceText: item.sourceText,
              instructions: item.instructions,
              prerequisites: item.prerequisites,
              estimatedMinutes: item.estimatedMinutes,
            },
          ],
          reason: 'Kept unchanged (omitted by batch output)',
        });
      }
    }
  }

  const stage2Actions = await runStage2Dedupe(
    primary,
    fallback,
    config.llmMaxTokens,
    stage1Actions,
    (resp) => {
      modelName = resp.modelName;
      if (resp.usedFallback) usedFallback = true;
    },
  );

  const finalActions = dedupeExactProposalActions(stage2Actions);
  const uniqueCodes = new Set<string>();
  for (const act of finalActions) {
    for (const res of act.resultItems) uniqueCodes.add(res.code);
  }
  return {
    modelName,
    usedFallback,
    totalBefore: items.length,
    totalAfter: uniqueCodes.size,
    actions: finalActions,
  };
}

async function runStage2Dedupe(
  primary: LlmEndpointConfig,
  fallback: LlmEndpointConfig | undefined,
  maxTokens: number,
  stage1Actions: SanitizeProposalActionDto[],
  onResp: (r: { modelName: string; usedFallback: boolean }) => void,
): Promise<SanitizeProposalActionDto[]> {
  const candidates: Array<{
    refId: string;
    actionIdx: number;
    itemIdx: number;
    item: SanitizeCandidateItemDto;
  }> = [];
  stage1Actions.forEach((act, actionIdx) => {
    act.resultItems.forEach((item, itemIdx) => {
      candidates.push({ refId: `c${candidates.length + 1}`, actionIdx, itemIdx, item });
    });
  });
  if (candidates.length < 2) return stage1Actions;

  const resp = await requestChatCompletionWithFallback(primary, fallback, {
    messages: [
      { role: 'system', content: STAGE2_SYSTEM_PROMPT },
      {
        role: 'user',
        content: JSON.stringify({
          candidates: candidates.map((c) => ({
            refId: c.refId,
            code: c.item.code,
            sourceText: c.item.sourceText,
            instructions: c.item.instructions,
          })),
        }),
      },
    ],
    temperature: 0,
    maxTokens,
    responseFormatJsonObject: true,
  });
  onResp(resp);

  const parsed = extractJsonObject<RawStage2Response>(resp.content);
  const merges = Array.isArray(parsed.merges) ? parsed.merges : [];
  if (merges.length === 0) return stage1Actions;

  const working = stage1Actions.map((a) => ({
    ...a,
    resultItems: a.resultItems.map((r) => ({ ...r })),
  }));
  const byRef = new Map(candidates.map((c) => [c.refId, c]));

  for (const merge of merges) {
    const refs = (Array.isArray(merge.refIds) ? merge.refIds : [])
      .filter((r): r is string => typeof r === 'string' && byRef.has(r))
      .map((r) => byRef.get(r)!);
    if (refs.length < 2) continue;
    const first = refs[0]!.item;
    const merged = toCandidateItem(
      merge.mergedItem,
      first.code,
      first.sourceText,
      first.estimatedMinutes ?? 5,
    );
    // Preserve most specific instructions across all merged candidates
    if (!merged.instructions) {
      merged.instructions = refs.map((r) => r.item.instructions).find(Boolean) ?? null;
    }
    if (!merged.prerequisites) {
      merged.prerequisites = refs.map((r) => r.item.prerequisites).find(Boolean) ?? null;
    }
    // Rewrite every matched candidate (including split siblings!) to the unified canonical item;
    // dedupeExactProposalActions then collapses 1-result merges and apply reuses one ID for splits.
    for (const ref of refs) {
      working[ref.actionIdx]!.resultItems[ref.itemIdx] = { ...merged };
      if (working[ref.actionIdx]!.action === 'keep') {
        working[ref.actionIdx]!.action = 'rename';
      }
      if (!working[ref.actionIdx]!.reason) {
        working[ref.actionIdx]!.reason = toNullableStr(merge.reason) ?? 'Merged duplicate';
      }
    }
  }

  return working;
}
