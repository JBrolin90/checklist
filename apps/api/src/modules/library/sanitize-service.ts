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

  const finalActions = await runStage2Dedupe(
    primary,
    fallback,
    config.llmMaxTokens,
    stage1Actions,
    (resp) => {
      modelName = resp.modelName;
      if (resp.usedFallback) usedFallback = true;
    },
  );

  const totalAfter = finalActions.reduce((acc, a) => acc + a.resultItems.length, 0);
  return { modelName, usedFallback, totalBefore: items.length, totalAfter, actions: finalActions };
}

async function runStage2Dedupe(
  primary: LlmEndpointConfig,
  fallback: LlmEndpointConfig | undefined,
  maxTokens: number,
  stage1Actions: SanitizeProposalActionDto[],
  onResp: (r: { modelName: string; usedFallback: boolean }) => void,
): Promise<SanitizeProposalActionDto[]> {
  const candidates: Array<{ refId: string; actionIdx: number; item: SanitizeCandidateItemDto }> = [];
  stage1Actions.forEach((act, actionIdx) => {
    act.resultItems.forEach((item) => {
      candidates.push({ refId: `c${candidates.length + 1}`, actionIdx, item });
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

  const byRef = new Map(candidates.map((c) => [c.refId, c]));
  const consumedActionIdx = new Set<number>();
  const extraMergeActions: SanitizeProposalActionDto[] = [];

  for (const merge of merges) {
    const refs = (Array.isArray(merge.refIds) ? merge.refIds : [])
      .filter((r): r is string => typeof r === 'string' && byRef.has(r))
      .map((r) => byRef.get(r)!);
    if (refs.length < 2) continue;
    const actionIndices = Array.from(new Set(refs.map((r) => r.actionIdx)));
    if (actionIndices.some((idx) => consumedActionIdx.has(idx))) continue;
    if (actionIndices.some((idx) => stage1Actions[idx]!.resultItems.length > 1)) continue;

    for (const idx of actionIndices) consumedActionIdx.add(idx);
    const sourceMap = new Map<string, { id: string; code: string; sourceText: string }>();
    for (const idx of actionIndices) {
      for (const s of stage1Actions[idx]!.sourceItems) sourceMap.set(s.id, s);
    }
    const first = refs[0]!.item;
    extraMergeActions.push({
      id: `s2-merge-${extraMergeActions.length + 1}`,
      action: 'merge',
      sourceItemIds: Array.from(sourceMap.keys()),
      sourceItems: Array.from(sourceMap.values()),
      resultItems: [
        toCandidateItem(merge.mergedItem, first.code, first.sourceText, first.estimatedMinutes ?? 5),
      ],
      reason: toNullableStr(merge.reason) ?? 'Merged cross-batch duplicate',
    });
  }

  return [
    ...stage1Actions.filter((_, idx) => !consumedActionIdx.has(idx)),
    ...extraMergeActions,
  ];
}
