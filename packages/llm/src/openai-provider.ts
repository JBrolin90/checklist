import { requestSingleChatCompletion } from './chat-client.js';
import type {
  FetchLike,
  LlmClientConfig,
  LlmEndpointConfig,
  TranslationBatchResult,
  TranslationContext,
  TranslationItemInput,
  TranslationProvider,
} from './types.js';

const DEFAULT_TIMEOUT_MS = 15_000;

export function stripThinkingAndFences(raw: string): string {
  let cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch && fenceMatch[1] !== undefined) {
    cleaned = fenceMatch[1].trim();
  }
  return cleaned;
}

export function extractJsonObject<T = Record<string, unknown>>(raw: string): T {
  const withoutThink = stripThinkingAndFences(raw);
  const inlineFence = withoutThink.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidateBase = inlineFence?.[1]?.trim() ?? withoutThink;
  const candidates: string[] = [candidateBase];
  const firstBrace = candidateBase.indexOf('{');
  const lastBrace = candidateBase.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(candidateBase.slice(firstBrace, lastBrace + 1));
  }

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as T;
      }
      lastError = new Error('LLM JSON output must be a JSON object');
    } catch (err: unknown) {
      lastError = err;
    }
  }

  const msg = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`Failed to extract JSON object from LLM output: ${msg}`);
}

function parseTranslationJson(raw: string): Record<string, string> | null {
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
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        continue;
      }
      const result: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof value === 'string' && value.trim().length > 0) {
          result[key] = value;
        }
      }
      return result;
    } catch {
      // Try next candidate
    }
  }

  return null;
}

function buildMessages(
  items: TranslationItemInput[],
  targetLanguage: string,
  context: TranslationContext,
): Array<{ role: 'system' | 'user'; content: string }> {
  const contextDescriptions: Record<TranslationContext, string> = {
    checklist_item: 'cleaning and field-service checklist items',
    checklist_section:
      'short room or area section headings in cleaning checklists (e.g. Kitchen, Bathroom, Living Room)',
    checklist_instruction:
      'concise operational cleaning instructions and safety boundaries for field staff',
    checklist_prerequisite:
      'customer preparation prerequisites before cleaning begins (e.g. defrosted freezer, fresh sheets)',
    addon_name: 'short bookable cleaning add-on service names (e.g. Interior Oven Cleaning)',
    employee_note: 'short field-service employee notes',
    ui_string: 'application UI strings',
    job_type: 'short service and job-type category names for cleaning and facility services',
  };

  const systemContent = [
    `You are a concise, accurate translator for ${contextDescriptions[context]}.`,
    `Translate every item into target language "${targetLanguage}".`,
    'Use idiomatic cleaning-industry phrasing (not overly literal translations):',
    'e.g. Swedish "Torka av" means "Wipe" in English and "Limpiar" or "Pasar un paño por" in Spanish (NEVER "Secar" / "dry");',
    '"fryslister" means "freezer gaskets" / "juntas del congelador";',
    '"golvbrunn" means "floor drain" / "sumidero del suelo".',
    'Preserve formatting placeholders if present. Do not add commentary.',
    'Return ONLY a valid JSON object mapping each input "key" to its translated string.',
  ].join(' ');

  const payload = items.map((item) => ({
    key: item.key,
    sourceLanguage: item.sourceLanguage,
    text: item.text,
  }));

  return [
    { role: 'system', content: systemContent },
    { role: 'user', content: JSON.stringify({ targetLanguage, context, items: payload }) },
  ];
}

export class OpenAiCompatibleTranslationProvider implements TranslationProvider {
  private readonly primary: LlmEndpointConfig;
  private readonly fallback: LlmEndpointConfig | undefined;
  private readonly fetchFn: FetchLike;

  constructor(config: LlmClientConfig) {
    this.primary = {
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      timeoutMs: config.timeoutMs,
      extraHeaders: config.extraHeaders,
    };
    this.fallback =
      config.fallback && config.fallback.baseUrl.trim() && config.fallback.model.trim()
        ? config.fallback
        : undefined;
    this.fetchFn = config.fetchFn ?? ((input, init) => fetch(input, init));
  }

  async translateBatch(
    items: TranslationItemInput[],
    targetLanguage: string,
    context: TranslationContext,
  ): Promise<TranslationBatchResult> {
    const translations: Record<string, string> = {};
    const degradedKeys: string[] = [];
    const pending: TranslationItemInput[] = [];
    const normalizedTarget = targetLanguage.trim().toLowerCase();

    for (const item of items) {
      const normalizedSource = item.sourceLanguage.trim().toLowerCase();
      if (item.text.trim().length === 0 || normalizedSource === normalizedTarget) {
        translations[item.key] = item.text;
      } else {
        pending.push(item);
      }
    }

    if (pending.length === 0) {
      return { translations, modelName: this.primary.model, degradedKeys };
    }

    const messages = buildMessages(pending, targetLanguage, context);
    const outcome = await this.requestWithOptionalFallback(messages);

    for (const item of pending) {
      const translated = outcome.parsed?.[item.key];
      if (translated !== undefined) {
        translations[item.key] = translated;
      } else {
        translations[item.key] = item.text;
        degradedKeys.push(item.key);
      }
    }

    return {
      translations,
      modelName: outcome.modelName,
      degradedKeys,
      ...(outcome.usedFallback ? { usedFallback: true } : {}),
    };
  }

  private async tryEndpoint(
    endpoint: LlmEndpointConfig,
    messages: Array<{ role: 'system' | 'user'; content: string }>,
  ): Promise<Record<string, string> | null> {
    try {
      const content = await requestSingleChatCompletion(
        endpoint,
        { messages, temperature: 0, responseFormatJsonObject: true },
        this.fetchFn,
        DEFAULT_TIMEOUT_MS,
      );
      return parseTranslationJson(content);
    } catch {
      return null;
    }
  }

  private async requestWithOptionalFallback(
    messages: Array<{ role: 'system' | 'user'; content: string }>,
  ): Promise<{ parsed: Record<string, string> | null; modelName: string; usedFallback: boolean }> {
    const primaryParsed = await this.tryEndpoint(this.primary, messages);
    if (primaryParsed !== null) {
      return { parsed: primaryParsed, modelName: this.primary.model, usedFallback: false };
    }

    if (this.fallback) {
      const fallbackParsed = await this.tryEndpoint(this.fallback, messages);
      if (fallbackParsed !== null) {
        return { parsed: fallbackParsed, modelName: this.fallback.model, usedFallback: true };
      }
      return { parsed: null, modelName: this.fallback.model, usedFallback: true };
    }

    return { parsed: null, modelName: this.primary.model, usedFallback: false };
  }
}
