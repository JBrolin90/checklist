import { SUPPORTED_LOCALES } from '../types.js';
import type { SupportedLocale } from '../types.js';
import { enMessages } from './en.js';
import type { TranslationBundle, TranslationKey } from './en.js';
import { esMessages } from './es.js';
import { svMessages } from './sv.js';

export { enMessages, svMessages, esMessages };
export type { TranslationKey, TranslationBundle };

export const TRANSLATIONS: Record<SupportedLocale, TranslationBundle> = {
  en: enMessages,
  sv: svMessages,
  es: esMessages,
};

function matchSupportedLocale(raw?: string | null): SupportedLocale | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase().replace(/_/g, '-');
  const primary = normalized.split('-')[0];
  if (primary === 'en' || primary === 'sv' || primary === 'es') {
    return primary;
  }
  return null;
}

/**
 * Resolves the effective UI locale from user preference first, then device/browser locale,
 * defaulting to canonical English (`en`).
 */
export function resolveLocale(
  preferred?: string | null,
  deviceLocale?: string | null,
): SupportedLocale {
  return matchSupportedLocale(preferred) ?? matchSupportedLocale(deviceLocale) ?? 'en';
}

/**
 * Looks up a UI translation key in the requested locale with optional `{{param}}` interpolation.
 */
export function t(
  locale: SupportedLocale,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const bundle = TRANSLATIONS[locale] ?? enMessages;
  const template = bundle[key] ?? enMessages[key];
  if (!params) return template;

  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
    const value = params[name];
    return value === undefined ? `{{${name}}}` : String(value);
  });
}

/**
 * Checks all supported locales against the canonical `en` key set and returns
 * any missing or empty keys per locale.
 */
export function findMissingTranslationKeys(
  bundles: Partial<Record<SupportedLocale, Record<string, string>>> = TRANSLATIONS,
): Record<SupportedLocale, string[]> {
  const canonicalKeys = Object.keys(enMessages);
  const result: Record<SupportedLocale, string[]> = {
    en: [],
    sv: [],
    es: [],
  };

  for (const locale of SUPPORTED_LOCALES) {
    const bundle = bundles[locale];
    const missing: string[] = [];
    for (const key of canonicalKeys) {
      const value = bundle?.[key];
      if (typeof value !== 'string' || value.trim().length === 0) {
        missing.push(key);
      }
    }
    result[locale] = missing;
  }

  return result;
}
