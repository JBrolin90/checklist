import type { SanitizeActionType, SanitizeCandidateItemDto } from '@checklist/shared';

export const STAGE1_BATCH_SIZE = 8;

export const STAGE1_SYSTEM_PROMPT = [
  'You are a cleaning-service catalog editor normalizing Swedish checklist items.',
  'Follow every rule strictly:',
  '1. Split compound/multi-verb/multi-object tasks into pure atomic, single-object tasks.',
  '2. Use direct IMPERATIVE Swedish phrasing (e.g. "Dammsug golvet", "Torka rent handtagen", "Putsa speglarna", "Töm papperskorgarna") — NEVER noun phrases like "Dammsugning av golv".',
  '3. Remove room-specific prefixes/qualifiers: e.g. kontorsgolv/hallgolv -> golvet; "skrivbords- och konferensbordsytor" -> "Torka av fria bordsytor". Separate hatthylla, skohylla, and dörrhandtag. Separate kaffemaskin from mikrovågsugn. Separate arbetsbänk from diskho.',
  '4. Keep disinfection tasks SEPARATE from regular cleaning: e.g. "Desinficera toalettstolen" separate from "Rengör toalettstolen"; "Desinficera handfatet" separate from "Rengör handfatet".',
  '5. Keep range-hood grease filter as ONE task: "Rengör köksfläktens fettfilter" with instructions "Avfetta och diska".',
  '6. Keep "Dammsug under säng" distinct with instructions "Vid fri höjd".',
  '7. Move caveats/exceptions into "instructions" and customer prep into "prerequisites".',
  '8. Output pure ASCII snake_case "code" (^[a-z0-9_]+$, max 64 chars, å/ä->a, ö->o).',
  '9. Distribute "estimatedMinutes" reasonably when splitting an item.',
  'Return ONLY a valid JSON object matching:',
  '{"actions":[{"action":"keep"|"rename"|"split","sourceItemIds":["<id>"],"reason":"<short>","resultItems":[{"code":"<ascii_snake>","sourceText":"<imperative Swedish>","instructions":null,"prerequisites":null,"estimatedMinutes":5}]}]}',
].join('\n');

export const STAGE2_SYSTEM_PROMPT = [
  'You are deduplicating normalized Swedish cleaning checklist items across batches.',
  'Only merge items that represent the exact same atomic cleaning task (ignoring minor phrasing variance).',
  'Do NOT merge disinfection with regular cleaning (e.g. keep "Desinficera toalettstolen" separate from "Rengör toalettstolen").',
  'Keep direct imperative Swedish phrasing and pure ASCII snake_case "code".',
  'Return ONLY a valid JSON object matching:',
  '{"merges":[{"refIds":["c1","c4"],"reason":"<short>","mergedItem":{"code":"<ascii_snake>","sourceText":"<imperative Swedish>","instructions":null,"prerequisites":null,"estimatedMinutes":5}}]}',
  'If no merges are needed, return {"merges":[]}.',
].join('\n');

export function sanitizeCatalogCode(raw: unknown, fallback: string): string {
  const base = typeof raw === 'string' && raw.trim().length > 0 ? raw : fallback;
  const normalized = base
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  if (normalized.length > 0) return normalized;
  return fallback.replace(/[^a-z0-9_]/g, '_').slice(0, 64) || 'item';
}

export function toNullableStr(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function toCandidateItem(
  raw: unknown,
  fallbackCode: string,
  fallbackText: string,
  fallbackMin: number,
): SanitizeCandidateItemDto {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const sourceText = toNullableStr(obj['sourceText']) ?? fallbackText;
  const code = sanitizeCatalogCode(obj['code'], sanitizeCatalogCode(sourceText, fallbackCode));
  const rawMin = obj['estimatedMinutes'];
  const estimatedMinutes =
    typeof rawMin === 'number' && Number.isFinite(rawMin) && rawMin >= 0 && rawMin <= 1440
      ? Math.round(rawMin)
      : fallbackMin;
  return {
    code,
    sourceText,
    instructions: toNullableStr(obj['instructions']),
    prerequisites: toNullableStr(obj['prerequisites']),
    estimatedMinutes,
  };
}

export function normalizeActionType(
  raw: unknown,
  srcCount: number,
  resCount: number,
): SanitizeActionType {
  if (raw === 'keep' || raw === 'rename' || raw === 'split' || raw === 'merge') return raw;
  if (srcCount > 1) return 'merge';
  if (resCount > 1) return 'split';
  return 'rename';
}
