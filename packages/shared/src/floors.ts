import type { SupportedLocale } from './types.js';

export const MIN_FLOOR_INDEX = -5;
export const MAX_FLOOR_INDEX = 50;

export const DEFAULT_OCCUPANCY_SETTINGS = {
  baselineOccupants: 2,
  extraMinutesPerOccupant: 5,
  extraMinutesPerPet: 10,
} as const;

export interface OccupancyDurationSettings {
  baselineOccupants: number;
  extraMinutesPerOccupant: number;
  extraMinutesPerPet: number;
}

export interface OccupancyDurationInput {
  occupantCount?: number | null;
  petCount?: number | null;
  settings?: Partial<OccupancyDurationSettings> | null;
}

/**
 * Computes additive extra cleaning minutes based on premise occupancy (people living/working)
 * above a configurable baseline threshold plus pets present.
 */
export function calculateOccupancyExtraMinutes(input: OccupancyDurationInput): number {
  const baseline = Math.max(
    0,
    Math.floor(input.settings?.baselineOccupants ?? DEFAULT_OCCUPANCY_SETTINGS.baselineOccupants),
  );
  const perOccupant = Math.max(
    0,
    Math.floor(
      input.settings?.extraMinutesPerOccupant ?? DEFAULT_OCCUPANCY_SETTINGS.extraMinutesPerOccupant,
    ),
  );
  const perPet = Math.max(
    0,
    Math.floor(input.settings?.extraMinutesPerPet ?? DEFAULT_OCCUPANCY_SETTINGS.extraMinutesPerPet),
  );

  const occupants = Math.max(0, Math.floor(input.occupantCount ?? 0));
  const pets = Math.max(0, Math.floor(input.petCount ?? 0));
  const extraOccupants = Math.max(0, occupants - baseline);
  return extraOccupants * perOccupant + pets * perPet;
}

function formatEnglishOrdinal(n: number): string {
  const mod100 = Math.abs(n) % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (Math.abs(n) % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * Formats a canonical European/Swedish floor index (0 = ground floor / Bottenvåning,
 * 1 = one flight of stairs up / 1 tr, -1 = basement) according to locale conventions:
 * - `sv`: Swedish/European (`-1` Källare, `0` Bottenvåning, `1` 1 tr, `2` 2 tr…)
 * - `en`: US English (`-1` Basement, `0` 1st Floor, `1` 2nd Floor, `2` 3rd Floor…)
 * - `es`: Latin American Spanish (`-1` Sótano, `0` Piso 1, `1` Piso 2, `2` Piso 3…)
 */
export function formatFloorLabel(floor: number, locale: SupportedLocale): string {
  const f = Math.trunc(floor);
  if (locale === 'sv') {
    if (f === 0) return 'Bottenvåning';
    if (f < 0) return f === -1 ? 'Källare' : `Källarplan ${Math.abs(f)}`;
    return `${f} tr`;
  }
  if (locale === 'es') {
    if (f < 0) return f === -1 ? 'Sótano' : `Sótano ${Math.abs(f)}`;
    return `Piso ${f + 1}`;
  }
  // US English: ground floor is 1st Floor
  if (f < 0) return f === -1 ? 'Basement' : `Basement ${Math.abs(f)}`;
  return `${formatEnglishOrdinal(f + 1)} Floor`;
}

export function formatRoomWithFloor(
  label: string,
  floor: number | null | undefined,
  locale: SupportedLocale,
): string {
  if (floor === null || floor === undefined) return label;
  return `${label} — ${formatFloorLabel(floor, locale)}`;
}

export function hasMultipleFloors(items: ReadonlyArray<{ floor?: number | null }>): boolean {
  const seen = new Set<number>();
  for (const item of items) {
    if (item.floor !== null && item.floor !== undefined) {
      seen.add(Math.trunc(item.floor));
      if (seen.size > 1) return true;
    }
  }
  return false;
}
