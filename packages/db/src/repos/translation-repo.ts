import { and, eq, inArray } from 'drizzle-orm';
import type { ChecklistDb } from '../client.js';
import {
  translationCache,
  type TranslationContextType,
  type TranslationSource,
} from '../schema/system.js';

export interface TranslationLookupKey {
  sourceLanguage: string;
  sourceTextSha256: string;
}

export interface UpsertTranslationInput {
  contextType: TranslationContextType;
  sourceLanguage: string;
  targetLanguage: string;
  sourceTextSha256: string;
  sourceText: string;
  translatedText: string;
  modelName: string;
  source?: TranslationSource;
}

export function createTranslationRepo(db: ChecklistDb) {
  return {
    async lookupBatch(
      tenantId: string,
      contextType: TranslationContextType,
      targetLanguage: string,
      keys: TranslationLookupKey[],
    ) {
      if (keys.length === 0) return [];
      const hashes = Array.from(new Set(keys.map((k) => k.sourceTextSha256)));
      const rows = await db
        .select()
        .from(translationCache)
        .where(
          and(
            eq(translationCache.tenantId, tenantId),
            eq(translationCache.contextType, contextType),
            eq(translationCache.targetLanguage, targetLanguage),
            inArray(translationCache.sourceTextSha256, hashes),
          ),
        );

      const allowed = new Set(keys.map((k) => `${k.sourceLanguage}:${k.sourceTextSha256}`));
      return rows.filter((r) => allowed.has(`${r.sourceLanguage}:${r.sourceTextSha256}`));
    },

    async upsertTranslation(tenantId: string, input: UpsertTranslationInput) {
      const now = new Date();
      const [row] = await db
        .insert(translationCache)
        .values({
          tenantId,
          contextType: input.contextType,
          sourceLanguage: input.sourceLanguage,
          targetLanguage: input.targetLanguage,
          sourceTextSha256: input.sourceTextSha256,
          sourceText: input.sourceText,
          translatedText: input.translatedText,
          modelName: input.modelName,
          source: input.source ?? 'llm',
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            translationCache.tenantId,
            translationCache.contextType,
            translationCache.sourceLanguage,
            translationCache.targetLanguage,
            translationCache.sourceTextSha256,
          ],
          set: {
            translatedText: input.translatedText,
            modelName: input.modelName,
            source: input.source ?? 'llm',
            updatedAt: now,
          },
        })
        .returning();
      return row!;
    },

    async upsertBatch(tenantId: string, entries: UpsertTranslationInput[]) {
      const results = [];
      for (const entry of entries) {
        results.push(await this.upsertTranslation(tenantId, entry));
      }
      return results;
    },
  };
}

export type TranslationRepo = ReturnType<typeof createTranslationRepo>;
