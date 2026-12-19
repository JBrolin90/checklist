import {
  extractJsonObject,
  requestChatCompletionWithFallback,
  type LlmEndpointConfig,
} from '@checklist/llm';
import type {
  RoomCategory,
  SanitizeEntitiesPreviewResponse,
  SanitizeEntityActionType,
  SanitizeEntitySuggestionDto,
  SanitizeLibraryScope,
  SanitizeSplitTargetDto,
} from '@checklist/shared';
import type { ApiConfig } from '../../config.js';
import { sanitizeCatalogCode } from './sanitize-prompts.js';

export interface EntityInputRecord {
  id: string;
  code: string | null;
  name: string;
  category: string | null;
  parentId?: string | null;
  isRutEligible?: boolean | null;
  linkedItems?: Array<{ id: string; code: string; name: string }>;
}

const PROMPTS: Record<SanitizeLibraryScope, string> = {
  room_types: [
    'You are normalizing Swedish cleaning ROOM TYPES (building blocks).',
    'Rules:',
    '1. If a room type combines distinct areas (e.g. "Badrum & WC", "Tvättstuga / Grovkök", "Kontor — Arbetsplatser & Mötesrum", "Kontor — Pentry & Hygienutrymmen", "Trapphus, Entré & Hiss"), emit action="split" with a "suggestedSplits" array of 2+ atomic room types. Assign every item ID from the record\'s "linkedItems" to the appropriate split room(s) (shared items like floor/trash may appear in multiple split rooms). Use pure ASCII snake_case codes (å/ä->a, ö->o).',
    '2. If a specialized room (e.g. Gästrum, Hobbyrum, Hemmakontor) should inherit from another existing room type in the input list, emit action="inherit" with "suggestedParentId" set to that existing room\'s "id".',
    '3. Suggest action="rename" for awkward names or non-ASCII snake_case codes.',
    '4. Suggest action="recategorize" if category (residential | commercial | property) is wrong.',
    '5. Suggest action="deactivate" for exact duplicates.',
    '6. Otherwise emit action="keep".',
    'Return ONLY valid JSON: {"suggestions":[{"action":"keep"|"rename"|"recategorize"|"deactivate"|"split"|"inherit","targetId":"<id>","suggestedCode":null,"suggestedName":null,"suggestedCategory":null,"suggestedParentId":null,"suggestedSplits":[{"code":"<ascii_snake>","name":"<Swedish name>","category":"residential|commercial|property","itemIds":["<itemId>"]}],"reason":"<concise>"}]}',
  ].join('\n'),
  premise_types: [
    'You are reviewing Swedish cleaning PREMISE TYPES (layouts composed from room types).',
    'Two main types: Residential (category="residential", layouts like "1 ROK", "2 ROK", "3 ROK", "4 ROK", "Villa") and Commercial (category="commercial" for Offices, category="property" for Properties/Stairwells).',
    'Rules:',
    '1. Flag any row named after a cleaning SERVICE/JOB TYPE (e.g. "Hemstädning Standard", "Storstädning Standard", "Flyttstädning", "Visningsstädning", "Kontorsstädning") with action="deactivate" and explain it belongs under Job Types, not Premise Types.',
    '2. Suggest action="rename" to standardize residential layouts (e.g. "1 ROK", "2 ROK", "3 ROK").',
    '3. Suggest action="recategorize" if category (residential | commercial | property) does not match Offices vs Properties vs Residential.',
    '4. If a layout extends a smaller existing layout in the input list, emit action="inherit" with "suggestedParentId".',
    '5. Otherwise emit action="keep".',
    'Return ONLY valid JSON: {"suggestions":[{"action":"keep"|"rename"|"recategorize"|"deactivate"|"inherit","targetId":"<id>","suggestedName":null,"suggestedCategory":null,"suggestedParentId":null,"reason":"<concise>"}]}',
  ].join('\n'),
  job_types: [
    'You are reviewing Swedish cleaning JOB TYPES (services/pricing categories).',
    'Rules:',
    '1. Flag duplicate or overlapping services with action="deactivate".',
    '2. Suggest action="rename" for unclear names or non-ASCII snake_case codes (å/ä->a, ö->o).',
    '3. Suggest action="recategorize" if category (residential | commercial | property) is wrong.',
    '4. Commercial/property services (Kontorsstädning, Trappstädning, Transport) MUST have suggestedIsRutEligible=false; private home cleaning defaults true.',
    '5. Otherwise emit action="keep".',
    'Return ONLY valid JSON: {"suggestions":[{"action":"keep"|"rename"|"recategorize"|"deactivate","targetId":"<id>","suggestedCode":null,"suggestedName":null,"suggestedCategory":null,"suggestedIsRutEligible":null,"reason":"<concise>"}]}',
  ].join('\n'),
};

interface RawSuggestion {
  action?: unknown;
  targetId?: unknown;
  suggestedCode?: unknown;
  suggestedName?: unknown;
  suggestedCategory?: unknown;
  suggestedIsRutEligible?: unknown;
  suggestedParentId?: unknown;
  suggestedSplits?: unknown;
  reason?: unknown;
}

const VALID_ACTIONS = new Set<SanitizeEntityActionType>([
  'keep',
  'rename',
  'recategorize',
  'deactivate',
  'split',
  'inherit',
  'split_note',
  'inherit_note',
]);

function validCategory(value: unknown): RoomCategory | null {
  return value === 'residential' || value === 'commercial' || value === 'property' ? value : null;
}

function parseSplits(
  raw: unknown,
  fallbackCategory: string | null,
  allowedItemIds: Set<string>,
): SanitizeSplitTargetDto[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const splits: SanitizeSplitTargetDto[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj['name'] === 'string' ? obj['name'].trim() : '';
    if (!name) continue;
    const code = sanitizeCatalogCode(obj['code'], name);
    const cat = validCategory(obj['category']) ?? validCategory(fallbackCategory) ?? 'residential';
    const itemIds = (Array.isArray(obj['itemIds']) ? obj['itemIds'] : []).filter(
      (id): id is string => typeof id === 'string' && allowedItemIds.has(id),
    );
    splits.push({ code, name, category: cat, itemIds });
  }
  return splits.length >= 2 ? splits : undefined;
}

export async function runEntitySanitizationPreview(
  config: ApiConfig,
  scope: SanitizeLibraryScope,
  records: EntityInputRecord[],
): Promise<SanitizeEntitiesPreviewResponse> {
  if (records.length === 0) {
    return { scope, modelName: 'none', usedFallback: false, suggestions: [] };
  }

  const timeoutMs = Math.max(config.llmTimeoutMs, 120_000);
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
        timeoutMs: Math.max(config.llmFallback.timeoutMs, 120_000),
      }
    : undefined;

  const resp = await requestChatCompletionWithFallback(primary, fallback, {
    messages: [
      { role: 'system', content: PROMPTS[scope] },
      { role: 'user', content: JSON.stringify({ scope, records }) },
    ],
    temperature: 0,
    maxTokens: config.llmMaxTokens,
    responseFormatJsonObject: true,
  });

  const parsed = extractJsonObject<{ suggestions?: RawSuggestion[] }>(resp.content);
  const byId = new Map(records.map((r) => [r.id, r]));
  const suggestions: SanitizeEntitySuggestionDto[] = [];

  for (const raw of Array.isArray(parsed.suggestions) ? parsed.suggestions : []) {
    if (typeof raw.targetId !== 'string') continue;
    const rec = byId.get(raw.targetId);
    if (!rec) continue;
    let action: SanitizeEntityActionType =
      typeof raw.action === 'string' && VALID_ACTIONS.has(raw.action as SanitizeEntityActionType)
        ? (raw.action as SanitizeEntityActionType)
        : 'keep';

    const allowedItemIds = new Set((rec.linkedItems ?? []).map((i) => i.id));
    const suggestedSplits = parseSplits(raw.suggestedSplits, rec.category, allowedItemIds);
    const parentId =
      typeof raw.suggestedParentId === 'string' && byId.has(raw.suggestedParentId) && raw.suggestedParentId !== rec.id
        ? raw.suggestedParentId
        : null;

    if (action === 'split' && !suggestedSplits) action = 'split_note';
    if (action === 'inherit' && !parentId) action = 'inherit_note';

    suggestions.push({
      id: `${scope}-${suggestions.length + 1}`,
      action,
      targetId: rec.id,
      currentCode: rec.code,
      currentName: rec.name,
      currentCategory: rec.category,
      suggestedCode:
        typeof raw.suggestedCode === 'string' && raw.suggestedCode.trim().length > 0
          ? sanitizeCatalogCode(raw.suggestedCode, rec.code ?? 'entry')
          : null,
      suggestedName:
        typeof raw.suggestedName === 'string' && raw.suggestedName.trim().length > 0
          ? raw.suggestedName.trim()
          : null,
      suggestedCategory: validCategory(raw.suggestedCategory),
      suggestedIsRutEligible:
        typeof raw.suggestedIsRutEligible === 'boolean' ? raw.suggestedIsRutEligible : null,
      suggestedParentId: parentId,
      suggestedParentName: parentId ? (byId.get(parentId)?.name ?? null) : null,
      suggestedSplits,
      reason: typeof raw.reason === 'string' && raw.reason.trim().length > 0 ? raw.reason.trim() : '',
    });
  }

  return {
    scope,
    modelName: resp.modelName,
    usedFallback: resp.usedFallback,
    suggestions,
  };
}
