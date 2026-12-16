import {
  requestSingleChatCompletion,
  type FetchLike,
  type LlmEndpointConfig,
} from '@checklist/llm';
import {
  canonicalTemplateImportSchema,
  TEMPLATE_LANGUAGES,
  type CanonicalTemplateImport,
  type TemplateLanguage,
} from './schema.js';

export type { FetchLike };

export interface LlmTemplateParserOptions {
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs?: number;
  fetchFn?: FetchLike;
  fallback?: LlmEndpointConfig;
  jobTypeCode?: string;
  jobTypeId?: string;
  templateName?: string;
  defaultSourceLanguage?: TemplateLanguage;
  availableJobTypes?: Array<{ code: string; name: string }>;
}

const DEFAULT_TIMEOUT_MS = 120_000;
const VALID_LANGUAGES = new Set<string>(TEMPLATE_LANGUAGES);

export function stripThinkingAndFences(raw: string): string {
  let cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch && fenceMatch[1] !== undefined) {
    cleaned = fenceMatch[1].trim();
  }
  return cleaned;
}

export function normalizeItemKey(raw: string, fallbackIndex: number): string {
  const ascii = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80)
    .replace(/_+$/g, '');

  return ascii.length >= 2 ? ascii : `item_${fallbackIndex + 1}`;
}

function deduplicateKey(base: string, used: Set<string>): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let suffix = 2;
  while (true) {
    const tag = `_${suffix}`;
    const candidate = `${base.slice(0, 80 - tag.length).replace(/_+$/g, '')}${tag}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
    suffix += 1;
  }
}

function parseJsonObject(raw: string): Record<string, unknown> {
  const cleaned = stripThinkingAndFences(raw);
  const candidates: string[] = [cleaned];
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next candidate
    }
  }

  throw new Error('LLM response did not contain a valid JSON object.');
}

function pickLanguage(value: unknown, fallback: TemplateLanguage): TemplateLanguage {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (VALID_LANGUAGES.has(lower)) {
      return lower as TemplateLanguage;
    }
  }
  return fallback;
}

function normalizeSectionName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/\s+/g, ' ').trim().slice(0, 120);
  return trimmed.length > 0 ? trimmed : null;
}

function buildKeyBase(rawKey: string, sectionName: string | null, index: number): string {
  const itemSlug = normalizeItemKey(rawKey, index);
  if (!sectionName) return itemSlug;
  const secSlug = normalizeItemKey(sectionName, index);
  if (itemSlug.startsWith(`${secSlug}_`) || itemSlug === secSlug) {
    return itemSlug;
  }
  return `${secSlug}_${itemSlug}`.slice(0, 80).replace(/_+$/g, '');
}

function normalizeCandidate(
  parsed: Record<string, unknown>,
  options: LlmTemplateParserOptions,
): Record<string, unknown> {
  const defaultSourceLanguage =
    options.defaultSourceLanguage ?? pickLanguage(parsed['defaultSourceLanguage'], 'sv');
  const rawItems = Array.isArray(parsed['items']) ? parsed['items'] : [];
  const usedKeys = new Set<string>();

  const items: Array<Record<string, unknown>> = [];
  for (let index = 0; index < rawItems.length; index += 1) {
    const entry = rawItems[index];
    const record =
      typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>) : {};
    const rawText =
      typeof record['sourceText'] === 'string'
        ? record['sourceText'].replace(/\s+/g, ' ').trim().slice(0, 500)
        : '';
    if (rawText.length === 0) continue;

    const sectionName = normalizeSectionName(record['sectionName']);
    const rawKey = typeof record['itemKey'] === 'string' ? record['itemKey'] : rawText;
    const itemKey = deduplicateKey(buildKeyBase(rawKey, sectionName, index), usedKeys);
    const rawSort = record['sortOrder'];
    const sortOrder =
      typeof rawSort === 'number' && Number.isInteger(rawSort) && rawSort >= 0
        ? rawSort
        : items.length + 1;

    const instructions =
      typeof record['instructions'] === 'string' ? record['instructions'].trim().slice(0, 1000) : null;
    const prerequisites =
      typeof record['prerequisites'] === 'string' ? record['prerequisites'].trim().slice(0, 1000) : null;
    const freq = record['frequencyType'];
    const frequencyType =
      freq === 'every_visit' ||
      freq === 'every_n_visits' ||
      freq === 'calendar' ||
      freq === 'as_needed' ||
      freq === 'addon'
        ? freq
        : undefined;
    const estMins =
      typeof record['estimatedMinutes'] === 'number' && Number.isInteger(record['estimatedMinutes']) && record['estimatedMinutes'] >= 0
        ? Math.min(1440, record['estimatedMinutes'])
        : undefined;

    items.push({
      itemKey,
      ...(sectionName ? { sectionName } : {}),
      sourceLanguage: pickLanguage(record['sourceLanguage'], defaultSourceLanguage),
      sourceText: rawText,
      ...(instructions ? { instructions } : {}),
      ...(prerequisites ? { prerequisites } : {}),
      ...(frequencyType ? { frequencyType } : {}),
      ...(estMins !== undefined ? { estimatedMinutes: estMins } : {}),
      sortOrder,
    });
  }

  const result: Record<string, unknown> = {
    version: parsed['version'] ?? 1,
    templateName: options.templateName ?? parsed['templateName'],
    defaultSourceLanguage,
    items,
  };

  const jobTypeCode = options.jobTypeCode ?? parsed['jobTypeCode'];
  if (jobTypeCode !== undefined) result['jobTypeCode'] = jobTypeCode;
  const jobTypeId = options.jobTypeId ?? parsed['jobTypeId'];
  if (jobTypeId !== undefined) result['jobTypeId'] = jobTypeId;
  if (Array.isArray(parsed['jobTypeCodes'])) {
    const codes = parsed['jobTypeCodes'].filter(
      (c): c is string => typeof c === 'string' && c.trim().length > 0,
    );
    if (codes.length > 0) result['jobTypeCodes'] = codes;
  }

  return result;
}

function buildMessages(
  rawText: string,
  options: LlmTemplateParserOptions,
): Array<{ role: 'system' | 'user'; content: string }> {
  const system = [
    'You convert cleaning and field-service checklist documents into canonical V1 JSON.',
    'Return ONLY a valid JSON object matching:',
    '{ "version": 1, "jobTypeCodes"?: string[], "templateName": string, "defaultSourceLanguage": "en"|"sv"|"es",',
    '  "items": [{ "itemKey": "snake_case_slug", "sectionName": string|null, "sourceLanguage": "en"|"sv"|"es", "sourceText": string, "instructions"?: string|null, "prerequisites"?: string|null, "frequencyType"?: "every_visit"|"every_n_visits"|"calendar"|"as_needed"|"addon", "estimatedMinutes"?: number, "sortOrder": number }] }.',
    'Rules:',
    '1. Extract ONLY actionable cleaning/service tasks.',
    '2. IGNORE marketing intro paragraphs, company contact details/addresses/org numbers, RUT/pricing notes, and customer intake fields (Name, Email, Phone, Personnummer).',
    '3. Keep room or area headings (e.g. "Kök", "Badrum och toalett", "Vardagsrum", "Alla rum", "Cocina") in "sectionName" (or null if none).',
    '4. Preserve the original document language in "sourceText" and "sectionName" — do NOT translate.',
    '5. If hints.availableJobTypes is provided, set "jobTypeCodes" to matching code(s) when clear.',
    '6. Do not include commentary.',
  ].join(' ');

  const hints = {
    jobTypeCode: options.jobTypeCode,
    jobTypeId: options.jobTypeId,
    templateName: options.templateName,
    defaultSourceLanguage: options.defaultSourceLanguage,
    availableJobTypes: options.availableJobTypes,
  };

  return [
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify({ hints, documentText: rawText }) },
  ];
}

async function parseViaEndpoint(
  endpoint: LlmEndpointConfig,
  messages: Array<{ role: 'system' | 'user'; content: string }>,
  options: LlmTemplateParserOptions,
): Promise<CanonicalTemplateImport> {
  const content = await requestSingleChatCompletion(
    endpoint,
    { messages, temperature: 0, responseFormatJsonObject: true },
    options.fetchFn,
    DEFAULT_TIMEOUT_MS,
  );
  const parsed = parseJsonObject(content);
  const normalized = normalizeCandidate(parsed, options);
  return canonicalTemplateImportSchema.parse(normalized);
}

export async function convertRawTemplateWithLlm(
  rawText: string,
  options: LlmTemplateParserOptions,
): Promise<CanonicalTemplateImport> {
  const messages = buildMessages(rawText, options);
  const primary: LlmEndpointConfig = {
    baseUrl: options.baseUrl,
    apiKey: options.apiKey,
    model: options.model,
    timeoutMs: options.timeoutMs,
  };

  try {
    return await parseViaEndpoint(primary, messages, options);
  } catch (primaryErr: unknown) {
    if (!options.fallback?.baseUrl?.trim() || !options.fallback?.model?.trim()) {
      throw primaryErr;
    }
    const fallbackEndpoint: LlmEndpointConfig = {
      ...options.fallback,
      timeoutMs: options.fallback.timeoutMs ?? options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    };
    return parseViaEndpoint(fallbackEndpoint, messages, options);
  }
}
