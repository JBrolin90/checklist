import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  resolveLocale,
  t,
  type SupportedLocale,
  type TranslationKey,
} from '@checklist/shared';
import { apiClient } from '../api/client.js';
import { api } from '../api/endpoints.js';

const LOCALE_STORAGE_KEY = 'checklist.locale';

interface LocaleContextValue {
  locale: SupportedLocale;
  setLocale: (next: SupportedLocale, syncToServer?: boolean) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function detectInitialLocale(): SupportedLocale {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return resolveLocale(stored, navigator.language);
  } catch {
    return resolveLocale(null, typeof navigator !== 'undefined' ? navigator.language : 'en');
  }
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<SupportedLocale>(detectInitialLocale);

  useEffect(() => {
    apiClient.setLocale(locale);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.title = t(locale, 'app.documentTitle');
    }
  }, [locale]);

  const setLocale = useCallback((next: SupportedLocale, syncToServer = true) => {
    setLocaleState(next);
    apiClient.setLocale(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota / private mode failures
    }
    if (syncToServer && apiClient.getTokens()) {
      void api.updateMyLanguage(next).catch(() => {
        // Non-blocking preference sync
      });
    }
  }, []);

  const translate = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => t(locale, key, params),
    [locale],
  );

  const value = useMemo(
    () => ({ locale, setLocale, t: translate }),
    [locale, setLocale, translate],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used inside LocaleProvider');
  return ctx;
}
