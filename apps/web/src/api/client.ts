import type {
  AuthTokensResponse,
  SseTicketResponse,
  SupportedLocale,
} from '@checklist/shared';
import type { StoredTokens } from './types.js';

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiClientOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  onTokensChanged?: (tokens: StoredTokens | null) => void;
  onSessionExpired?: () => void;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | undefined>;
  includeLangQuery?: boolean;
  skipAuth?: boolean;
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly onTokensChanged?: (tokens: StoredTokens | null) => void;
  private readonly onSessionExpired?: () => void;
  private tokens: StoredTokens | null = null;
  private locale: SupportedLocale = 'en';
  private refreshPromise: Promise<StoredTokens | null> | null = null;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = options.baseUrl ?? '';
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.onTokensChanged = options.onTokensChanged;
    this.onSessionExpired = options.onSessionExpired;
  }

  setTokens(tokens: StoredTokens | null): void {
    this.tokens = tokens;
    this.onTokensChanged?.(tokens);
  }

  getTokens(): StoredTokens | null {
    return this.tokens;
  }

  setLocale(locale: SupportedLocale): void {
    this.locale = locale;
  }

  getLocale(): SupportedLocale {
    return this.locale;
  }

  private buildUrl(
    path: string,
    query?: Record<string, string | undefined>,
    includeLangQuery = false,
  ): string {
    const params = new URLSearchParams();
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== '') params.set(k, v);
      }
    }
    if (includeLangQuery && !params.has('lang')) {
      params.set('lang', this.locale);
    }
    const qs = params.toString();
    return `${this.baseUrl}${path}${qs ? `?${qs}` : ''}`;
  }

  private async refreshAccessToken(): Promise<StoredTokens | null> {
    if (!this.tokens?.refreshToken) return null;
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      try {
        const res = await this.fetchImpl(this.buildUrl('/api/v1/auth/refresh'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept-Language': this.locale,
          },
          body: JSON.stringify({ refreshToken: this.tokens?.refreshToken }),
        });
        if (!res.ok) {
          this.setTokens(null);
          this.onSessionExpired?.();
          return null;
        }
        const data = (await res.json()) as AuthTokensResponse;
        const next: StoredTokens = {
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        };
        this.setTokens(next);
        return next;
      } catch {
        this.setTokens(null);
        this.onSessionExpired?.();
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  private async executeFetch(
    url: string,
    init: RequestInit,
    skipAuth: boolean,
  ): Promise<Response> {
    const makeHeaders = (token?: string): Headers => {
      const headers = new Headers(init.headers);
      headers.set('Accept-Language', this.locale);
      if (!skipAuth && token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return headers;
    };

    const first = await this.fetchImpl(url, {
      ...init,
      headers: makeHeaders(this.tokens?.accessToken),
    });

    if (first.status !== 401 || skipAuth || !this.tokens?.refreshToken) {
      return first;
    }

    const refreshed = await this.refreshAccessToken();
    if (!refreshed) return first;

    return this.fetchImpl(url, {
      ...init,
      headers: makeHeaders(refreshed.accessToken),
    });
  }

  private async parseError(res: Response): Promise<ApiError> {
    try {
      const data = (await res.json()) as { message?: string; error?: string; code?: string };
      return new ApiError(res.status, data.message ?? data.error ?? `HTTP ${res.status}`, data.code);
    } catch {
      return new ApiError(res.status, `HTTP ${res.status}`);
    }
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = this.buildUrl(path, options.query, options.includeLangQuery);
    const headers: Record<string, string> = {};
    let body: BodyInit | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    const res = await this.executeFetch(
      url,
      { method: options.method ?? 'GET', headers, body },
      options.skipAuth ?? false,
    );
    if (!res.ok) throw await this.parseError(res);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  async uploadPhoto<T>(jobId: string, file: Blob, jobChecklistItemId?: string): Promise<T> {
    const form = new FormData();
    form.append('file', file, 'exception.jpg');
    if (jobChecklistItemId) {
      form.append('jobChecklistItemId', jobChecklistItemId);
    }
    const url = this.buildUrl(`/api/v1/jobs/${jobId}/photos`);
    const res = await this.executeFetch(url, { method: 'POST', body: form }, false);
    if (!res.ok) throw await this.parseError(res);
    return (await res.json()) as T;
  }

  async uploadDocument<T>(
    path: string,
    file: File,
    fields?: Record<string, string | undefined>,
  ): Promise<T> {
    const form = new FormData();
    if (fields) {
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined && value.trim().length > 0) {
          form.append(key, value.trim());
        }
      }
    }
    form.append('file', file, file.name);
    const url = this.buildUrl(path);
    const res = await this.executeFetch(url, { method: 'POST', body: form }, false);
    if (!res.ok) throw await this.parseError(res);
    return (await res.json()) as T;
  }

  async fetchBlob(path: string): Promise<Blob> {
    const url = this.buildUrl(path);
    const res = await this.executeFetch(url, { method: 'GET' }, false);
    if (!res.ok) throw await this.parseError(res);
    return res.blob();
  }

  async getSseTicket(): Promise<SseTicketResponse> {
    return this.request<SseTicketResponse>('/api/v1/auth/sse-ticket', { method: 'POST' });
  }
}

export const apiClient = new ApiClient();
