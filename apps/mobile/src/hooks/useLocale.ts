import { useCallback, useEffect, useState } from 'react';
import { getLocales } from 'expo-localization';
import { resolveLocale, type SupportedLocale } from '@checklist/shared';
import { secureStorage } from '../services/secure-storage';

function detectDeviceLocale(): string | null {
  try {
    const locales = getLocales();
    return locales[0]?.languageCode ?? locales[0]?.languageTag ?? null;
  } catch {
    return null;
  }
}

export function useLocale(userPreferred?: SupportedLocale | null) {
  const [locale, setLocaleState] = useState<SupportedLocale>(() =>
    resolveLocale(userPreferred, detectDeviceLocale()),
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      const saved = await secureStorage.getPreferredLocale();
      if (!active) return;
      setLocaleState(resolveLocale(saved ?? userPreferred, detectDeviceLocale()));
    })();
    return () => {
      active = false;
    };
  }, [userPreferred]);

  const setLocale = useCallback(async (next: SupportedLocale) => {
    setLocaleState(next);
    await secureStorage.setPreferredLocale(next);
  }, []);

  return { locale, setLocale };
}
