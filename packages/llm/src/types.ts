export type TranslationContext =
  | 'checklist_item'
  | 'checklist_section'
  | 'checklist_instruction'
  | 'checklist_prerequisite'
  | 'addon_name'
  | 'employee_note'
  | 'ui_string'
  | 'job_type';

export interface TranslationItemInput {
  key: string;
  text: string;
  sourceLanguage: string;
}

export interface TranslationBatchResult {
  translations: Record<string, string>;
  modelName: string;
  degradedKeys: string[];
  usedFallback?: boolean;
}

export interface TranslationProvider {
  translateBatch(
    items: TranslationItemInput[],
    targetLanguage: string,
    context: TranslationContext,
  ): Promise<TranslationBatchResult>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface LlmEndpointConfig {
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs?: number;
  extraHeaders?: Record<string, string>;
}

export interface LlmClientConfig extends LlmEndpointConfig {
  fetchFn?: FetchLike;
  fallback?: LlmEndpointConfig;
}
