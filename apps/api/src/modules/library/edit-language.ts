import { hashSourceText } from '@checklist/llm';
import type { UpsertTranslationInput } from '@checklist/db';
import type { SupportedLocale } from '@checklist/shared';

export interface CanonicalItemTexts {
  sourceLanguage: string;
  sourceText: string;
  instructions: string | null;
  prerequisites: string | null;
  unitLabel: string | null;
}

export interface EditedItemTexts {
  sourceText?: string;
  instructions?: string | null;
  prerequisites?: string | null;
  unitLabel?: string | null;
}

export function buildManualTranslationEntries(
  existing: CanonicalItemTexts,
  editingLanguage: SupportedLocale,
  edited: EditedItemTexts,
): UpsertTranslationInput[] {
  const entries: UpsertTranslationInput[] = [];
  const pushIfPresent = (
    contextType: UpsertTranslationInput['contextType'],
    canonicalText: string | null,
    nextText: string | null | undefined,
  ) => {
    if (!canonicalText || !nextText || nextText.trim().length === 0) return;
    entries.push({
      contextType,
      sourceLanguage: existing.sourceLanguage,
      targetLanguage: editingLanguage,
      sourceTextSha256: hashSourceText(canonicalText),
      sourceText: canonicalText,
      translatedText: nextText.trim(),
      modelName: 'manual-edit',
      source: 'manual',
    });
  };

  pushIfPresent('checklist_item', existing.sourceText, edited.sourceText);
  pushIfPresent('checklist_instruction', existing.instructions, edited.instructions);
  pushIfPresent('checklist_prerequisite', existing.prerequisites, edited.prerequisites);
  pushIfPresent('addon_name', existing.unitLabel, edited.unitLabel);

  return entries;
}
