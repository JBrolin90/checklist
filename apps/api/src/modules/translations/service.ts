import type { TranslationContextType, TranslationRepo } from '@checklist/db';
import { hashSourceText, type TranslationProvider } from '@checklist/llm';
import type { SupportedLocale } from '@checklist/shared';

export interface TranslatableEntry {
  key: string;
  sourceLanguage: string;
  sourceText: string;
}

export interface TranslatedEntry {
  translatedText: string;
  translated: boolean;
}

function normalizeLocale(raw: string | null | undefined): SupportedLocale | null {
  if (!raw) return null;
  const base = raw.trim().toLowerCase().split(/[-_]/)[0];
  if (base === 'en' || base === 'sv' || base === 'es') {
    return base;
  }
  return null;
}

/**
 * Resolves viewer display language from explicit query param, user preference,
 * or Accept-Language header, falling back to 'en'.
 */
export function resolveViewerLanguage(
  queryLang: string | undefined,
  userPreferredLanguage: SupportedLocale | null,
  acceptLanguageHeader: string | undefined,
): SupportedLocale {
  const fromQuery = normalizeLocale(queryLang);
  if (fromQuery) return fromQuery;

  if (userPreferredLanguage) return userPreferredLanguage;

  if (acceptLanguageHeader) {
    for (const part of acceptLanguageHeader.split(',')) {
      const langPart = part.split(';')[0];
      const matched = normalizeLocale(langPart);
      if (matched) return matched;
    }
  }

  return 'en';
}

export class TranslationOrchestrator {
  private readonly repo: TranslationRepo;
  private readonly provider: TranslationProvider;

  constructor(repo: TranslationRepo, provider: TranslationProvider) {
    this.repo = repo;
    this.provider = provider;
  }

  async translateEntries(
    tenantId: string,
    contextType: TranslationContextType,
    targetLanguage: SupportedLocale,
    entries: TranslatableEntry[],
  ): Promise<Map<string, TranslatedEntry>> {
    const result = new Map<string, TranslatedEntry>();
    if (entries.length === 0) return result;

    const needsTranslation: Array<TranslatableEntry & { hash: string }> = [];
    for (const entry of entries) {
      if (entry.sourceLanguage === targetLanguage) {
        result.set(entry.key, { translatedText: entry.sourceText, translated: true });
      } else {
        needsTranslation.push({ ...entry, hash: hashSourceText(entry.sourceText) });
      }
    }

    if (needsTranslation.length === 0) return result;

    const cachedRows = await this.repo.lookupBatch(
      tenantId,
      contextType,
      targetLanguage,
      needsTranslation.map((e) => ({
        sourceLanguage: e.sourceLanguage,
        sourceTextSha256: e.hash,
      })),
    );

    const cacheMap = new Map<string, string>();
    for (const row of cachedRows) {
      cacheMap.set(`${row.sourceLanguage}:${row.sourceTextSha256}`, row.translatedText);
    }

    const misses: Array<TranslatableEntry & { hash: string }> = [];
    for (const entry of needsTranslation) {
      const cached = cacheMap.get(`${entry.sourceLanguage}:${entry.hash}`);
      if (cached !== undefined) {
        result.set(entry.key, { translatedText: cached, translated: true });
      } else {
        misses.push(entry);
      }
    }

    if (misses.length === 0) return result;

    try {
      const batch = await this.provider.translateBatch(
        misses.map((m) => ({ key: m.key, text: m.sourceText, sourceLanguage: m.sourceLanguage })),
        targetLanguage,
        contextType,
      );

      const degradedSet = new Set(batch.degradedKeys);
      const toCache = [];

      for (const miss of misses) {
        const translatedText = batch.translations[miss.key];
        const isDegraded = degradedSet.has(miss.key) || !translatedText;
        if (isDegraded) {
          result.set(miss.key, { translatedText: miss.sourceText, translated: false });
        } else {
          result.set(miss.key, { translatedText, translated: true });
          toCache.push({
            contextType,
            sourceLanguage: miss.sourceLanguage,
            targetLanguage,
            sourceTextSha256: miss.hash,
            sourceText: miss.sourceText,
            translatedText,
            modelName: batch.modelName,
          });
        }
      }

      if (toCache.length > 0) {
        await this.repo.upsertBatch(tenantId, toCache);
      }
    } catch {
      for (const miss of misses) {
        result.set(miss.key, { translatedText: miss.sourceText, translated: false });
      }
    }

    return result;
  }

  async translateJobTypes<T extends { id: string; name: string; sourceLanguage: string }>(
    tenantId: string,
    jobTypes: T[],
    targetLanguage: SupportedLocale,
  ): Promise<
    Array<T & { sourceLanguage: SupportedLocale; translatedName: string; translated: boolean }>
  > {
    const translatedMap = await this.translateEntries(
      tenantId,
      'job_type',
      targetLanguage,
      jobTypes.map((jt) => ({
        key: jt.id,
        sourceLanguage: jt.sourceLanguage,
        sourceText: jt.name,
      })),
    );

    return jobTypes.map((jt) => {
      const tr = translatedMap.get(jt.id);
      return {
        ...jt,
        sourceLanguage: normalizeLocale(jt.sourceLanguage) ?? 'sv',
        translatedName: tr?.translatedText ?? jt.name,
        translated: tr?.translated ?? false,
      };
    });
  }
}
