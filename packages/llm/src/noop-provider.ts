import type {
  TranslationBatchResult,
  TranslationContext,
  TranslationItemInput,
  TranslationProvider,
} from './types.js';

export class NoopTranslationProvider implements TranslationProvider {
  async translateBatch(
    items: TranslationItemInput[],
    _targetLanguage: string,
    _context: TranslationContext,
  ): Promise<TranslationBatchResult> {
    const translations: Record<string, string> = {};
    for (const item of items) {
      translations[item.key] = item.text;
    }
    return {
      translations,
      modelName: 'noop',
      degradedKeys: [],
    };
  }
}
