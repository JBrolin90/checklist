import type { FastifyInstance } from 'fastify';
import { hashSourceText } from '@checklist/llm';
import { translatePendingItemsSchema, type SupportedLocale } from '@checklist/shared';
import type { ApiContext } from '../../types.js';
import { parseOrThrow } from '../../http-errors.js';
import { getAuthUser, requireRole } from '../auth/guard.js';

export interface CacheHydrationResult {
  textMap: Map<string, string>;
  instrMap: Map<string, string>;
  preMap: Map<string, string>;
  unitMap: Map<string, string>;
  missingItemIds: string[];
}

export async function lookupCatalogItemsCacheOnly(
  ctx: ApiContext,
  tenantId: string,
  viewerLang: SupportedLocale,
  items: Array<{
    id: string;
    sourceLanguage: string;
    sourceText: string;
    instructions: string | null;
    prerequisites: string | null;
    unitLabel: string | null;
  }>,
): Promise<CacheHydrationResult> {
  const textMap = new Map<string, string>();
  const instrMap = new Map<string, string>();
  const preMap = new Map<string, string>();
  const unitMap = new Map<string, string>();
  const missingSet = new Set<string>();

  const lookupField = async (
    contextType: 'checklist_item' | 'checklist_instruction' | 'checklist_prerequisite' | 'addon_name',
    extract: (i: (typeof items)[number]) => string | null,
    target: Map<string, string>,
  ) => {
    const need = items
      .map((i) => ({ id: i.id, srcLang: i.sourceLanguage, text: extract(i) }))
      .filter((x): x is { id: string; srcLang: string; text: string } => Boolean(x.text && x.text.trim().length > 0))
      .filter((x) => x.srcLang !== viewerLang);
    if (need.length === 0) return;

    const rows = await ctx.repos.translation.lookupBatch(
      tenantId,
      contextType,
      viewerLang,
      need.map((x) => ({ sourceLanguage: x.srcLang, sourceTextSha256: hashSourceText(x.text) })),
    );
    const byKey = new Map(rows.map((r) => [`${r.sourceLanguage}:${r.sourceTextSha256}`, r.translatedText]));
    for (const x of need) {
      const hit = byKey.get(`${x.srcLang}:${hashSourceText(x.text)}`);
      if (hit !== undefined) {
        target.set(x.id, hit);
      } else {
        missingSet.add(x.id);
      }
    }
  };

  await Promise.all([
    lookupField('checklist_item', (i) => i.sourceText, textMap),
    lookupField('checklist_instruction', (i) => i.instructions, instrMap),
    lookupField('checklist_prerequisite', (i) => i.prerequisites, preMap),
    lookupField('addon_name', (i) => i.unitLabel, unitMap),
  ]);

  return { textMap, instrMap, preMap, unitMap, missingItemIds: Array.from(missingSet) };
}

export async function registerTranslatePendingRoute(
  app: FastifyInstance,
  ctx: ApiContext,
): Promise<void> {
  app.post(
    '/api/v1/catalog-items/translate-pending',
    { preHandler: requireRole('ops_lead', 'sys_admin') },
    async (request) => {
      const actor = getAuthUser(request);
      const body = parseOrThrow(translatePendingItemsSchema, request.body);
      const idSet = new Set(body.itemIds);
      const items = (await ctx.repos.library.listCatalogItems(actor.tenantId, false)).filter((i) =>
        idSet.has(i.id),
      );

      const [trText, trInstr, trPre, trUnit] = await Promise.all([
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_item',
          body.lang,
          items.map((i) => ({ key: i.id, sourceLanguage: i.sourceLanguage, sourceText: i.sourceText })),
        ),
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_instruction',
          body.lang,
          items
            .filter((i) => i.instructions)
            .map((i) => ({ key: i.id, sourceLanguage: i.sourceLanguage, sourceText: i.instructions! })),
        ),
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'checklist_prerequisite',
          body.lang,
          items
            .filter((i) => i.prerequisites)
            .map((i) => ({ key: i.id, sourceLanguage: i.sourceLanguage, sourceText: i.prerequisites! })),
        ),
        ctx.translationOrchestrator.translateEntries(
          actor.tenantId,
          'addon_name',
          body.lang,
          items
            .filter((i) => i.unitLabel)
            .map((i) => ({ key: i.id, sourceLanguage: i.sourceLanguage, sourceText: i.unitLabel! })),
        ),
      ]);

      return {
        viewerLanguage: body.lang,
        translatedItems: items.map((i) => ({
          id: i.id,
          translatedText: trText.get(i.id)?.translatedText ?? i.sourceText,
          translatedInstructions: i.instructions
            ? (trInstr.get(i.id)?.translatedText ?? i.instructions)
            : null,
          translatedPrerequisites: i.prerequisites
            ? (trPre.get(i.id)?.translatedText ?? i.prerequisites)
            : null,
          translatedUnitLabel: i.unitLabel
            ? (trUnit.get(i.id)?.translatedText ?? i.unitLabel)
            : null,
          translated: trText.get(i.id)?.translated ?? false,
        })),
      };
    },
  );
}
