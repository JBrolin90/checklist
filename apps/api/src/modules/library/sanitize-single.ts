import {
  extractJsonObject,
  requestChatCompletionWithFallback,
  type LlmEndpointConfig,
} from '@checklist/llm';
import type { SanitizeSingleItemResponse } from '@checklist/shared';
import type { ApiConfig } from '../../config.js';
import { normalizeTaskKey } from './sanitize-dedupe.js';
import { sanitizeCatalogCode, toCandidateItem, toNullableStr } from './sanitize-prompts.js';

export interface ActiveCatalogRef {
  id: string;
  code: string;
  sourceText: string;
}

export interface DraftCatalogItemInput {
  code?: string;
  sourceLanguage?: string;
  sourceText: string;
  instructions?: string | null;
  prerequisites?: string | null;
  estimatedMinutes?: number;
}

interface RawSingleCheckResponse {
  status?: unknown;
  reason?: unknown;
  duplicateIds?: unknown;
  suggestedItems?: unknown;
}

const SINGLE_CHECK_SYSTEM_PROMPT = [
  'You validate a single NEW cleaning checklist item against an existing library.',
  'Rules:',
  '1. If the draft duplicates or nearly duplicates any existing item (ignoring minor phrasing like singular/plural or room suffix), return status="duplicate" with matching existing "duplicateIds".',
  '2. Otherwise, if the draft is compound (multiple verbs/objects), not direct imperative Swedish (e.g. "Dammsug golvet", "Torka av handtagen"), contains room-specific prefixes/suffixes (kontorsgolv, WC-speglar, _kok), or has typos (e.g. "ugen" -> "ugnen"), return status="suggestion" with clean atomic imperative "suggestedItems" and pure ASCII snake_case "code" (å/ä->a, ö->o).',
  '3. If it is already a clean, unique atomic item, return status="ok" with empty arrays.',
  'Return ONLY a valid JSON object matching:',
  '{"status":"ok"|"duplicate"|"suggestion","reason":"<short>","duplicateIds":["<id>"],"suggestedItems":[{"code":"<ascii_snake>","sourceText":"<imperative Swedish>","instructions":null,"prerequisites":null,"estimatedMinutes":5}]}',
].join('\n');

export async function checkSingleItemWithSanitizer(
  config: ApiConfig,
  draft: DraftCatalogItemInput,
  activeItems: ActiveCatalogRef[],
): Promise<SanitizeSingleItemResponse> {
  const draftKey = normalizeTaskKey(draft.sourceText);
  const draftCode = draft.code ? sanitizeCatalogCode(draft.code, 'item') : '';

  const exactMatches = activeItems.filter(
    (item) =>
      normalizeTaskKey(item.sourceText) === draftKey ||
      (draftCode.length > 0 && item.code === draftCode),
  );
  if (exactMatches.length > 0) {
    return {
      status: 'duplicate',
      modelName: 'deterministic',
      usedFallback: false,
      reason: 'Matches an existing active item in the library',
      existingDuplicates: exactMatches.map((m) => ({
        id: m.id,
        code: m.code,
        sourceText: m.sourceText,
      })),
      suggestedItems: [],
    };
  }

  const timeoutMs = Math.max(config.llmTimeoutMs, 60_000);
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
        timeoutMs: Math.max(config.llmFallback.timeoutMs, 60_000),
      }
    : undefined;

  const resp = await requestChatCompletionWithFallback(primary, fallback, {
    messages: [
      { role: 'system', content: SINGLE_CHECK_SYSTEM_PROMPT },
      {
        role: 'user',
        content: JSON.stringify({
          draft: {
            code: draft.code ?? null,
            sourceText: draft.sourceText,
            instructions: draft.instructions ?? null,
            prerequisites: draft.prerequisites ?? null,
            estimatedMinutes: draft.estimatedMinutes ?? 10,
          },
          existingItems: activeItems.map((i) => ({
            id: i.id,
            code: i.code,
            sourceText: i.sourceText,
          })),
        }),
      },
    ],
    temperature: 0,
    maxTokens: config.llmMaxTokens,
    responseFormatJsonObject: true,
  });

  const parsed = extractJsonObject<RawSingleCheckResponse>(resp.content);
  const byId = new Map(activeItems.map((i) => [i.id, i]));
  const dupIds = (Array.isArray(parsed.duplicateIds) ? parsed.duplicateIds : []).filter(
    (id): id is string => typeof id === 'string' && byId.has(id),
  );
  const existingDuplicates = dupIds.map((id) => {
    const m = byId.get(id)!;
    return { id: m.id, code: m.code, sourceText: m.sourceText };
  });

  const rawSuggested = Array.isArray(parsed.suggestedItems) ? parsed.suggestedItems : [];
  const suggestedItems = rawSuggested.map((r, idx) =>
    toCandidateItem(
      r,
      draft.code ? `${sanitizeCatalogCode(draft.code, 'item')}_${idx + 1}` : `item_${idx + 1}`,
      draft.sourceText,
      Math.max(1, Math.round((draft.estimatedMinutes ?? 10) / Math.max(1, rawSuggested.length))),
    ),
  );

  const status: SanitizeSingleItemResponse['status'] =
    existingDuplicates.length > 0
      ? 'duplicate'
      : parsed.status === 'suggestion' && suggestedItems.length > 0
        ? 'suggestion'
        : 'ok';

  return {
    status,
    modelName: resp.modelName,
    usedFallback: resp.usedFallback,
    reason: toNullableStr(parsed.reason) ?? undefined,
    existingDuplicates,
    suggestedItems,
  };
}
