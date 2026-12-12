import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { ActivateAccountRequest, LoginRequest } from '@checklist/shared';
import { apiClient } from '../api/client.js';
import { api } from '../api/endpoints.js';
import type { AuthUserSummary, StoredTokens } from '../api/types.js';
import { useLocale } from './LocaleContext.js';

const TOKENS_STORAGE_KEY = 'checklist.tokens';

interface AuthContextValue {
  user: AuthUserSummary | null;
  loading: boolean;
  sessionExpired: boolean;
  login: (input: LoginRequest) => Promise<void>;
  activate: (input: ActivateAccountRequest) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStoredTokens(): StoredTokens | null {
  try {
    const raw = window.localStorage.getItem(TOKENS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTokens>;
    if (typeof parsed.accessToken === 'string' && typeof parsed.refreshToken === 'string') {
      return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredTokens(tokens: StoredTokens | null): void {
  try {
    if (tokens) {
      window.localStorage.setItem(TOKENS_STORAGE_KEY, JSON.stringify(tokens));
    } else {
      window.localStorage.removeItem(TOKENS_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { setLocale } = useLocale();
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  const applyUserLocale = useCallback(
    (summary: AuthUserSummary) => {
      if (summary.preferredLanguage) {
        setLocale(summary.preferredLanguage, false);
      }
    },
    [setLocale],
  );

  useEffect(() => {
    const stored = loadStoredTokens();
    if (!stored) {
      setLoading(false);
      return;
    }
    apiClient.setTokens(stored);
    void api
      .me()
      .then((res) => {
        setUser(res.user);
        applyUserLocale(res.user);
        saveStoredTokens(apiClient.getTokens());
      })
      .catch(() => {
        apiClient.setTokens(null);
        saveStoredTokens(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [applyUserLocale]);

  const login = useCallback(
    async (input: LoginRequest) => {
      setSessionExpired(false);
      const res = await api.login(input);
      const nextTokens: StoredTokens = {
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
      };
      apiClient.setTokens(nextTokens);
      saveStoredTokens(nextTokens);
      setUser(res.user);
      applyUserLocale(res.user);
    },
    [applyUserLocale],
  );

  const activate = useCallback(
    async (input: ActivateAccountRequest) => {
      setSessionExpired(false);
      const res = await api.activate(input);
      const nextTokens: StoredTokens = {
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
      };
      apiClient.setTokens(nextTokens);
      saveStoredTokens(nextTokens);
      setUser(res.user);
      applyUserLocale(res.user);
    },
    [applyUserLocale],
  );

  const refreshUser = useCallback(async () => {
    const res = await api.me();
    setUser(res.user);
    applyUserLocale(res.user);
  }, [applyUserLocale]);

  const logout = useCallback(async () => {
    const current = apiClient.getTokens();
    try {
      if (current) {
        await api.logout(current.refreshToken);
      }
    } catch {
      // Clear local session regardless of network failure
    } finally {
      apiClient.setTokens(null);
      saveStoredTokens(null);
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, sessionExpired, login, activate, refreshUser, logout }),
    [user, loading, sessionExpired, login, activate, refreshUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
