import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_API_URL = 'http://127.0.0.1:3001';

export interface StoredTokenFile {
  accessToken: string;
  refreshToken?: string;
  savedAt: string;
  apiUrl?: string;
}

export function getDefaultTokenPath(): string {
  return path.join(os.homedir(), '.config', 'checklist-admin', 'token.json');
}

export async function loadSavedToken(tokenPath: string = getDefaultTokenPath()): Promise<string | null> {
  try {
    const raw = await fs.readFile(tokenPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredTokenFile>;
    return typeof parsed.accessToken === 'string' && parsed.accessToken.trim().length > 0
      ? parsed.accessToken.trim()
      : null;
  } catch {
    return null;
  }
}

export async function saveToken(
  token: string,
  options: { tokenPath?: string; refreshToken?: string; apiUrl?: string } = {},
): Promise<string> {
  const tokenPath = options.tokenPath ?? getDefaultTokenPath();
  await fs.mkdir(path.dirname(tokenPath), { recursive: true, mode: 0o700 });
  const payload: StoredTokenFile = {
    accessToken: token,
    refreshToken: options.refreshToken,
    apiUrl: options.apiUrl,
    savedAt: new Date().toISOString(),
  };
  await fs.writeFile(tokenPath, `${JSON.stringify(payload, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
  return tokenPath;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface AdminHttpClientOptions {
  baseUrl?: string;
  token?: string | null;
  tokenPath?: string;
  fetchImpl?: typeof fetch;
}

export interface RequestOptions {
  body?: unknown;
  auth?: boolean;
}

export class AdminHttpClient {
  public readonly baseUrl: string;
  private readonly explicitToken: string | null | undefined;
  private readonly tokenPath: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AdminHttpClientOptions = {}) {
    const rawUrl = options.baseUrl ?? process.env['CHECKLIST_API_URL'] ?? DEFAULT_API_URL;
    this.baseUrl = rawUrl.replace(/\/+$/, '');
    this.explicitToken =
      options.token !== undefined ? options.token : process.env['CHECKLIST_ADMIN_TOKEN'];
    this.tokenPath = options.tokenPath ?? getDefaultTokenPath();
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async resolveToken(): Promise<string | null> {
    if (typeof this.explicitToken === 'string' && this.explicitToken.trim().length > 0) {
      return this.explicitToken.trim();
    }
    if (this.explicitToken === null) {
      return null;
    }
    return loadSavedToken(this.tokenPath);
  }

  async persistToken(accessToken: string, refreshToken?: string): Promise<string> {
    return saveToken(accessToken, {
      tokenPath: this.tokenPath,
      refreshToken,
      apiUrl: this.baseUrl,
    });
  }

  async request<T>(method: string, routePath: string, options: RequestOptions = {}): Promise<T> {
    const requireAuth = options.auth ?? true;
    const headers: Record<string, string> = { Accept: 'application/json' };

    if (requireAuth) {
      const token = await this.resolveToken();
      if (!token) {
        throw new Error(
          'Missing admin auth token. Run `checklist-admin login <username> <password>` or set CHECKLIST_ADMIN_TOKEN.',
        );
      }
      headers['Authorization'] = `Bearer ${token}`;
    }

    let bodyStr: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      bodyStr = JSON.stringify(options.body);
    }

    const url = `${this.baseUrl}${routePath.startsWith('/') ? routePath : `/${routePath}`}`;
    const response = await this.fetchImpl(url, { method, headers, body: bodyStr });
    const text = await response.text();

    let parsed: unknown = null;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        parsed = text;
      }
    }

    if (!response.ok) {
      const msg = extractErrorMessage(parsed, response.status, response.statusText);
      throw new ApiError(response.status, msg, parsed);
    }

    return parsed as T;
  }

  get<T>(routePath: string, auth = true): Promise<T> {
    return this.request<T>('GET', routePath, { auth });
  }

  post<T>(routePath: string, body?: unknown, auth = true): Promise<T> {
    return this.request<T>('POST', routePath, { body, auth });
  }

  patch<T>(routePath: string, body?: unknown, auth = true): Promise<T> {
    return this.request<T>('PATCH', routePath, { body, auth });
  }
}

function formatValidationDetails(details: unknown): string {
  if (!details || typeof details !== 'object') return '';
  if (Array.isArray(details)) {
    const parts = details
      .map((item) => {
        if (!item || typeof item !== 'object') return '';
        const rec = item as Record<string, unknown>;
        const p = Array.isArray(rec['path']) ? rec['path'].join('.') : String(rec['path'] ?? '');
        const m = typeof rec['message'] === 'string' ? rec['message'] : '';
        return p && m ? `${p}: ${m}` : m;
      })
      .filter(Boolean);
    return parts.length > 0 ? ` (${parts.join('; ')})` : '';
  }
  const rec = details as Record<string, unknown>;
  const fieldErrors = rec['fieldErrors'];
  if (fieldErrors && typeof fieldErrors === 'object') {
    const parts = Object.entries(fieldErrors as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
      .filter(Boolean);
    if (parts.length > 0) return ` (${parts.join('; ')})`;
  }
  return '';
}

function extractErrorMessage(body: unknown, status: number, statusText: string): string {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    const detailSuffix = formatValidationDetails(record['details']);
    if (typeof record['message'] === 'string') return `HTTP ${status}: ${record['message']}${detailSuffix}`;
    if (typeof record['error'] === 'string') return `HTTP ${status}: ${record['error']}${detailSuffix}`;
  }
  return `HTTP ${status}: ${statusText || 'Request failed'}`;
}
