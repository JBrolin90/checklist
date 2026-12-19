import type { SanitizeActionType, SanitizeCandidateItemDto } from '@checklist/shared';

export const STAGE1_BATCH_SIZE = 8;

const RULES_COMMON = [
  '1. Split compound/multi-verb/multi-object tasks into pure atomic, single-object tasks (e.g. "golvet och mattorna" -> 2 items; "Dammsug och torka" -> 2 items; "fria ytor och fönsterbrädor" -> 2 items; "nattduksbord och byråer" -> 2 items; "invändigt och utvändigt" -> 2 items).',
  '2. Use direct IMPERATIVE Swedish phrasing (e.g. "Dammsug golvet", "Torka av handtagen", "Putsa speglarna", "Töm papperskorgarna") — NEVER noun phrases like "Dammsugning av golv".',
  '3. Remove room-specific prefixes/suffixes (kontorsgolv/hallgolv -> golvet; WC-speglar -> speglarna; köksbänken/pentrybänken -> arbetsbänken; never add _kok, _pentry, _wc suffixes to codes).',
  '4. Keep disinfection tasks SEPARATE from regular cleaning ("Desinficera toalettstolen" separate from "Rengör toalettstolen").',
  '5. Keep range-hood grease filter as ONE task: "Rengör köksfläktens fettfilter" with instructions "Avfetta och diska".',
  '6. Keep "Dammsug under sängen" distinct with instructions "Vid fri höjd".',
  '7. Fix Swedish typos and garbled codes (e.g. "ugen" -> "ugnen", "kylskop" -> "kylskap", "tomm_" -> "tom_", "putsar_" -> "putsa_", "sorterar_kallet" -> "sortera_kallsortering").',
  '8. Move caveats/exceptions into "instructions" and customer prep into "prerequisites".',
  '9. Output pure ASCII snake_case "code" (^[a-z0-9_]+$, max 64 chars, å/ä->a, ö->o). NEVER append _2.',
];

export const STAGE1_SYSTEM_PROMPT = [
  'You are a cleaning-service catalog editor normalizing Swedish checklist items.',
  'Follow every rule strictly:',
  ...RULES_COMMON,
  '10. Distribute "estimatedMinutes" reasonably when splitting an item.',
  'Return ONLY a valid JSON object matching:',
  '{"actions":[{"action":"keep"|"rename"|"split","sourceItemIds":["<id>"],"reason":"<short>","resultItems":[{"code":"<ascii_snake>","sourceText":"<imperative Swedish>","instructions":null,"prerequisites":null,"estimatedMinutes":5}]}]}',
].join('\n');

export const STAGE2_SYSTEM_PROMPT = [
  'You are aggressively deduplicating normalized Swedish cleaning checklist items across batches.',
  'Merge ANY items that mean the same atomic task — including singular vs plural ("Putsa spegeln" + "Putsa speglarna"), room-scoped variants ("Rengör WC-speglarna" -> "Putsa speglarna", "Rengör köksbänken" + "Rengör pentrybänken"), and verb variants ("Torka av diskhon" + "Rengör diskhon", "Torka av dörrhandtagen" + "Torka av handtagen").',
  'Do NOT merge disinfection with regular cleaning (e.g. keep "Desinficera toalettstolen" separate from "Rengör toalettstolen").',
  'Keep direct imperative Swedish phrasing and pure ASCII snake_case "code" (å/ä->a, ö->o, NO _2 suffixes).',
  'Preserve the most specific instructions when merging.',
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
