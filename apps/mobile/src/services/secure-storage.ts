import * as SecureStore from 'expo-secure-store';
import type { SupportedLocale } from '@checklist/shared';

const KEYS = {
  accessToken: 'checklist.auth.accessToken',
  refreshToken: 'checklist.auth.refreshToken',
  apiBaseUrl: 'checklist.config.apiBaseUrl',
  preferredLocale: 'checklist.prefs.locale',
} as const;

export interface StoredCredentials {
  accessToken: string | null;
  refreshToken: string | null;
  apiBaseUrl: string | null;
  preferredLocale: SupportedLocale | null;
}

const memoryFallback = new Map<string, string>();

async function safeGet(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

async function safeSet(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    memoryFallback.set(key, value);
  }
}

async function safeDelete(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    memoryFallback.delete(key);
  }
}

function parseLocale(raw: string | null): SupportedLocale | null {
  return raw === 'en' || raw === 'sv' || raw === 'es' ? raw : null;
}

export const secureStorage = {
  async loadAll(): Promise<StoredCredentials> {
    const [accessToken, refreshToken, apiBaseUrl, rawLocale] = await Promise.all([
      safeGet(KEYS.accessToken),
      safeGet(KEYS.refreshToken),
      safeGet(KEYS.apiBaseUrl),
      safeGet(KEYS.preferredLocale),
    ]);
    return {
      accessToken,
      refreshToken,
      apiBaseUrl,
      preferredLocale: parseLocale(rawLocale),
    };
  },

  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
      safeSet(KEYS.accessToken, accessToken),
      safeSet(KEYS.refreshToken, refreshToken),
    ]);
  },

  async clearTokens(): Promise<void> {
    await Promise.all([
      safeDelete(KEYS.accessToken),
      safeDelete(KEYS.refreshToken),
    ]);
  },

  async getApiBaseUrl(): Promise<string | null> {
    return safeGet(KEYS.apiBaseUrl);
  },

  async setApiBaseUrl(url: string): Promise<void> {
    const trimmed = url.trim().replace(/\/+$/, '');
    if (trimmed) {
      await safeSet(KEYS.apiBaseUrl, trimmed);
    } else {
      await safeDelete(KEYS.apiBaseUrl);
    }
  },

  async getPreferredLocale(): Promise<SupportedLocale | null> {
    return parseLocale(await safeGet(KEYS.preferredLocale));
  },

  async setPreferredLocale(locale: SupportedLocale): Promise<void> {
    await safeSet(KEYS.preferredLocale, locale);
  },
};
