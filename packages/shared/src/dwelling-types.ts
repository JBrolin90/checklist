import { z } from 'zod';
import type { SupportedLocale } from './types.js';

export const DWELLING_TYPES = [
  'apartment',
  'townhouse',
  'villa',
  'cabin',
  'guest_house',
] as const;

export type DwellingType = (typeof DWELLING_TYPES)[number];

export const dwellingTypeSchema = z.enum(DWELLING_TYPES);

const DWELLING_LABELS: Record<SupportedLocale, Record<DwellingType, string>> = {
  sv: {
    apartment: 'Lägenhet',
    townhouse: 'Radhus',
    villa: 'Villa',
    cabin: 'Fritidshus',
    guest_house: 'Attefallshus',
  },
  en: {
    apartment: 'Apartment',
    townhouse: 'Townhouse',
    villa: 'Detached House (Villa)',
    cabin: 'Holiday Cabin',
    guest_house: 'Guest House / ADU',
  },
  es: {
    apartment: 'Apartamento',
    townhouse: 'Casa adosada',
    villa: 'Casa independiente',
    cabin: 'Casa de campo',
    guest_house: 'Casa de huéspedes',
  },
};

export function formatDwellingType(
  type: DwellingType | null | undefined,
  locale: SupportedLocale,
): string {
  if (!type) return '';
  return DWELLING_LABELS[locale]?.[type] ?? DWELLING_LABELS.sv[type];
}

export function getDwellingTypeFieldLabel(locale: SupportedLocale): string {
  if (locale === 'sv') return 'Bostadstyp';
  if (locale === 'es') return 'Tipo de vivienda';
  return 'Dwelling Type';
}
