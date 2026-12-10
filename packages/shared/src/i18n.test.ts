import { describe, expect, it } from 'vitest';
import {
  enMessages,
  esMessages,
  findMissingTranslationKeys,
  resolveLocale,
  svMessages,
  t,
} from './i18n/index.js';

describe('i18n bundles and helpers', () => {
  it('has zero missing or empty keys across en, sv, and es', () => {
    const missing = findMissingTranslationKeys();
    expect(missing).toEqual({ en: [], sv: [], es: [] });

    const enKeys = Object.keys(enMessages).sort();
    expect(Object.keys(svMessages).sort()).toEqual(enKeys);
    expect(Object.keys(esMessages).sort()).toEqual(enKeys);
  });

  it('detects missing or blank keys when auditing incomplete bundles', () => {
    const partialSv = { ...svMessages, 'auth.loginTitle': '   ' };
    const missing = findMissingTranslationKeys({
      en: enMessages,
      sv: partialSv,
      es: {},
    });
    expect(missing.en).toEqual([]);
    expect(missing.sv).toContain('auth.loginTitle');
    expect(missing.es.length).toBe(Object.keys(enMessages).length);
  });

  it('interpolates parameters and translates across locales', () => {
    expect(t('en', 'customer.lastRefreshed', { time: '14:30' })).toBe('Last refreshed: 14:30');
    expect(t('sv', 'customer.lastRefreshed', { time: '14:30' })).toBe('Senast uppdaterad: 14:30');
    expect(t('es', 'customer.lastRefreshed', { time: '14:30' })).toBe(
      'Última actualización: 14:30',
    );
    expect(t('en', 'opsLead.oralOtpGenerated', { otp: 'ABCD2345' })).toContain('ABCD2345');
  });

  it('resolves preferred locale over device locale and falls back to en', () => {
    expect(resolveLocale('sv', 'es-ES')).toBe('sv');
    expect(resolveLocale(null, 'es_MX')).toBe('es');
    expect(resolveLocale(undefined, 'sv-SE')).toBe('sv');
    expect(resolveLocale('fr', 'de-DE')).toBe('en');
    expect(resolveLocale(null, null)).toBe('en');
  });
});
