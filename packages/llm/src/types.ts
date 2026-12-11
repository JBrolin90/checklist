export type TranslationContext = 'checklist_item' | 'employee_note' | 'ui_string' | 'job_type';

export interface TranslationItemInput {
  key: string;
  text: string;
  sourceLanguage: string;
}

export interface TranslationBatchResult {
  translations: Record<string, string>;
  modelName: string;
  degradedKeys: string[];
}

export interface TranslationProvider {
  translateBatch(
    items: TranslationItemInput[],
    targetLanguage: string,
    context: TranslationContext,
  ): Promise<TranslationBatchResult>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface LlmClientConfig {
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs?: number;
  fetchFn?: FetchLike;
}
