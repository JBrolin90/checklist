import {
  canonicalTemplateImportSchema,
  TEMPLATE_LANGUAGES,
  type CanonicalTemplateImport,
  type TemplateLanguage,
} from './schema.js';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface LlmTemplateParserOptions {
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs?: number;
  fetchFn?: FetchLike;
  jobTypeCode?: string;
  jobTypeId?: string;
  templateName?: string;
  defaultSourceLanguage?: TemplateLanguage;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

const DEFAULT_TIMEOUT_MS = 60_000;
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

function normalizeCandidate(
  parsed: Record<string, unknown>,
  options: LlmTemplateParserOptions,
): Record<string, unknown> {
  const defaultSourceLanguage =
    options.defaultSourceLanguage ?? pickLanguage(parsed['defaultSourceLanguage'], 'en');
  const rawItems = Array.isArray(parsed['items']) ? parsed['items'] : [];
  const usedKeys = new Set<string>();

  const items = rawItems.map((entry, index) => {
    const record =
      typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>) : {};
    const rawText = typeof record['sourceText'] === 'string' ? record['sourceText'].trim() : '';
    const rawKey = typeof record['itemKey'] === 'string' ? record['itemKey'] : rawText;
    const itemKey = deduplicateKey(normalizeItemKey(rawKey, index), usedKeys);
    const rawSort = record['sortOrder'];
    const sortOrder =
      typeof rawSort === 'number' && Number.isInteger(rawSort) && rawSort >= 0
        ? rawSort
        : index + 1;

    return {
      itemKey,
      sourceLanguage: pickLanguage(record['sourceLanguage'], defaultSourceLanguage),
      sourceText: rawText,
      sortOrder,
    };
  });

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

  return result;
}

function buildMessages(
  rawText: string,
  options: LlmTemplateParserOptions,
): Array<{ role: 'system' | 'user'; content: string }> {
  const system = [
    'You convert unstructured cleaning/field-service checklist documents into canonical V1 JSON.',
    'Return ONLY a valid JSON object matching:',
    '{ "version": 1, "jobTypeCode"?: string, "templateName": string, "defaultSourceLanguage": "en"|"sv"|"es",',
    '  "items": [{ "itemKey": "snake_case_slug", "sourceLanguage": "en"|"sv"|"es", "sourceText": string, "sortOrder": number }] }.',
    'Keep each checklist item concise and actionable. Do not include commentary.',
  ].join(' ');

  const hints = {
    jobTypeCode: options.jobTypeCode,
    jobTypeId: options.jobTypeId,
    templateName: options.templateName,
    defaultSourceLanguage: options.defaultSourceLanguage,
  };

  return [
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify({ hints, documentText: rawText }) },
  ];
}

export async function convertRawTemplateWithLlm(
  rawText: string,
  options: LlmTemplateParserOptions,
): Promise<CanonicalTemplateImport> {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const timeoutMs =
    options.timeoutMs !== undefined && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_TIMEOUT_MS;
  const fetchFn: FetchLike = options.fetchFn ?? ((input, init) => fetch(input, init));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.apiKey && options.apiKey.trim().length > 0) {
      headers['Authorization'] = `Bearer ${options.apiKey}`;
    }

    const response = await fetchFn(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: options.model,
        temperature: 0,
        messages: buildMessages(rawText, options),
        response_format: { type: 'json_object' },
        chat_template_kwargs: { enable_thinking: false },
      }),
    });

    if (!response.ok) {
      throw new Error(`LLM template conversion failed with HTTP ${response.status}.`);
    }

    const data = (await response.json()) as ChatCompletionResponse;
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new Error('LLM returned an empty response during template conversion.');
    }

    const parsed = parseJsonObject(content);
    const normalized = normalizeCandidate(parsed, options);
    return canonicalTemplateImportSchema.parse(normalized);
  } finally {
    clearTimeout(timer);
  }
}
