import type {
  FetchLike,
  LlmClientConfig,
  TranslationBatchResult,
  TranslationContext,
  TranslationItemInput,
  TranslationProvider,
} from './types.js';

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

const DEFAULT_TIMEOUT_MS = 15_000;

export function stripThinkingAndFences(raw: string): string {
  let cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch && fenceMatch[1] !== undefined) {
    cleaned = fenceMatch[1].trim();
  }
  return cleaned;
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
    employee_note: 'short field-service employee notes',
    ui_string: 'application UI strings',
    job_type: 'short service and job-type category names for cleaning and facility services',
  };

  const systemContent = [
    `You are a concise, accurate translator for ${contextDescriptions[context]}.`,
    `Translate every item into target language "${targetLanguage}".`,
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
  private readonly baseUrl: string;
  private readonly apiKey: string | undefined;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: FetchLike;

  constructor(config: LlmClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.timeoutMs =
      config.timeoutMs !== undefined && config.timeoutMs > 0
        ? config.timeoutMs
        : DEFAULT_TIMEOUT_MS;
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
      return { translations, modelName: this.model, degradedKeys };
    }

    const parsed = await this.requestTranslations(pending, targetLanguage, context);
    for (const item of pending) {
      const translated = parsed?.[item.key];
      if (translated !== undefined) {
        translations[item.key] = translated;
      } else {
        translations[item.key] = item.text;
        degradedKeys.push(item.key);
      }
    }

    return { translations, modelName: this.model, degradedKeys };
  }

  private async requestTranslations(
    items: TranslationItemInput[],
    targetLanguage: string,
    context: TranslationContext,
  ): Promise<Record<string, string> | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (this.apiKey && this.apiKey.trim().length > 0) {
        headers['Authorization'] = `Bearer ${this.apiKey}`;
      }

      const response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          messages: buildMessages(items, targetLanguage, context),
          response_format: { type: 'json_object' },
          chat_template_kwargs: { enable_thinking: false },
        }),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as ChatCompletionResponse;
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || content.trim().length === 0) {
        return null;
      }

      return parseTranslationJson(content);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
