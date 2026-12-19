import type { FetchLike, LlmEndpointConfig } from './types.js';

export interface LlmChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmChatRequest {
  messages: LlmChatMessage[];
  temperature?: number;
  maxTokens?: number;
  responseFormatJsonObject?: boolean;
}

export interface LlmChatResponse {
  content: string;
  modelName: string;
  usedFallback: boolean;
}

interface RawChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

const DEFAULT_TIMEOUT_MS = 15_000;
export const DEFAULT_MAX_TOKENS = 32_768;

export function resolveDefaultMaxTokens(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env['LLM_MAX_TOKENS'];
  if (!raw) return DEFAULT_MAX_TOKENS;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_TOKENS;
}

export function isOpenRouterBaseUrl(baseUrl: string): boolean {
  return /(^|\/\/)([^/]*\.)?openrouter\.ai(\/|$)/i.test(baseUrl.trim());
}

function buildRequestBody(endpoint: LlmEndpointConfig, req: LlmChatRequest): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: endpoint.model,
    temperature: req.temperature ?? 0,
    messages: req.messages,
    max_tokens:
      req.maxTokens !== undefined && req.maxTokens > 0
        ? req.maxTokens
        : resolveDefaultMaxTokens(),
  };
  if (req.responseFormatJsonObject) {
    body['response_format'] = { type: 'json_object' };
  }
  if (isOpenRouterBaseUrl(endpoint.baseUrl)) {
    body['reasoning'] = { enabled: false };
  } else {
    body['chat_template_kwargs'] = { enable_thinking: false };
  }
  return body;
}

export async function requestSingleChatCompletion(
  endpoint: LlmEndpointConfig,
  req: LlmChatRequest,
  fetchFn: FetchLike = (input, init) => fetch(input, init),
  defaultTimeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<string> {
  const baseUrl = endpoint.baseUrl.replace(/\/+$/, '');
  const timeoutMs =
    endpoint.timeoutMs !== undefined && endpoint.timeoutMs > 0
      ? endpoint.timeoutMs
      : defaultTimeoutMs;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (isOpenRouterBaseUrl(baseUrl)) {
      headers['HTTP-Referer'] = 'https://checklist.local';
      headers['X-Title'] = 'Checklist Management System';
    }
    if (endpoint.extraHeaders) {
      Object.assign(headers, endpoint.extraHeaders);
    }
    if (endpoint.apiKey && endpoint.apiKey.trim().length > 0) {
      headers['Authorization'] = `Bearer ${endpoint.apiKey.trim()}`;
    }

    const response = await fetchFn(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify(buildRequestBody(endpoint, req)),
    });

    if (!response.ok) {
      throw new Error(`LLM HTTP ${response.status} from ${baseUrl}`);
    }

    const data = (await response.json()) as RawChatCompletionResponse;
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new Error(`LLM returned an empty response from ${baseUrl}`);
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}

export async function requestChatCompletionWithFallback(
  primary: LlmEndpointConfig,
  fallback: LlmEndpointConfig | undefined,
  req: LlmChatRequest,
  fetchFn: FetchLike = (input, init) => fetch(input, init),
  defaultTimeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<LlmChatResponse> {
  try {
    const content = await requestSingleChatCompletion(primary, req, fetchFn, defaultTimeoutMs);
    return { content, modelName: primary.model, usedFallback: false };
  } catch (primaryErr: unknown) {
    const primaryMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    if (!fallback || !fallback.baseUrl.trim() || !fallback.model.trim()) {
      throw primaryErr instanceof Error ? primaryErr : new Error(primaryMsg);
    }

    try {
      const content = await requestSingleChatCompletion(
        fallback,
        req,
        fetchFn,
        primary.timeoutMs ?? defaultTimeoutMs,
      );
      return { content, modelName: fallback.model, usedFallback: true };
    } catch (fallbackErr: unknown) {
      const fallbackMsg =
        fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
      throw new Error(
        `Primary LLM failed (${primaryMsg}); fallback LLM failed (${fallbackMsg}).`,
      );
    }
  }
}
