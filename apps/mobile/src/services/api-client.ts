import type {
  ActivateAccountRequest,
  AdminSetPasswordRequest,
  AdminUpdateUserRequest,
  ClockEventMetadata,
  CreateJobNoteRequest,
  CreateJobRequest,
  CustomerDto,
  InviteUserRequest,
  JobDto,
  JobNoteDto,
  JobPhotoDto,
  LoginRequest,
  SupportedLocale,
  TimeEntryDto,
  UpdateOwnProfileRequest,
  UpdateUserRolesRequest,
  UserDto,
} from '@checklist/shared';
import { createAdminApi } from './admin-api';
import { createOpsApi } from './ops-api';
import type { ApiNotification, AuthMeResponse, AuthTokensPayload, InviteUserResult } from './types';

export interface ApiClientConfig {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  onTokensUpdated?: (tokens: { accessToken: string; refreshToken: string }) => void | Promise<void>;
  onAuthExpired?: () => void | Promise<void>;
}

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const DEFAULT_API_BASE_URL =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) ||
  'https://sincera.casacam.net';

export class MobileApiClient {
  private baseUrl: string;
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private locale: SupportedLocale = 'en';
  private refreshInFlight: Promise<boolean> | null = null;
  private readonly fetchImpl: typeof fetch;
  private readonly onTokensUpdated?: ApiClientConfig['onTokensUpdated'];
  private readonly onAuthExpired?: ApiClientConfig['onAuthExpired'];
  readonly ops: ReturnType<typeof createOpsApi>;
  readonly admin: ReturnType<typeof createAdminApi>;

  constructor(config: ApiClientConfig = {}) {
    this.baseUrl = (config.baseUrl ?? DEFAULT_API_BASE_URL).replace(/\/+$/, '');
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.onTokensUpdated = config.onTokensUpdated;
    this.onAuthExpired = config.onAuthExpired;
    this.ops = createOpsApi((path, init) => this.request(path, init));
    this.admin = createAdminApi((path, init) => this.request(path, init));
  }

  getBaseUrl(): string { return this.baseUrl; }
  setBaseUrl(url: string): void { this.baseUrl = url.trim().replace(/\/+$/, ''); }
  getAccessToken(): string | null { return this.accessToken; }
  setLocale(locale: SupportedLocale): void { this.locale = locale; }
  setTokens(accessToken: string | null, refreshToken: string | null): void {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
  }

  private buildUrl(path: string, includeLang = false): string {
    const clean = path.startsWith('/') ? path : `/${path}`;
    const sep = clean.includes('?') ? '&' : '?';
    return includeLang ? `${this.baseUrl}${clean}${sep}lang=${this.locale}` : `${this.baseUrl}${clean}`;
  }

  private async tryRefresh(): Promise<boolean> {
    if (!this.refreshToken) return false;
    if (this.refreshInFlight) return this.refreshInFlight;

    this.refreshInFlight = (async () => {
      try {
        const res = await this.fetchImpl(this.buildUrl('/api/v1/auth/refresh'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ refreshToken: this.refreshToken }),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as AuthTokensPayload;
        this.accessToken = data.accessToken;
        this.refreshToken = data.refreshToken;
        await this.onTokensUpdated?.({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        });
        return true;
      } catch {
        return false;
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  private async request<T>(
    path: string,
    init: { method?: string; body?: unknown; auth?: boolean; includeLang?: boolean } = {},
    allowRetry = true,
  ): Promise<T> {
    const auth = init.auth !== false;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Accept-Language': this.locale,
    };
    if (init.body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth && this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;

    const res = await this.fetchImpl(this.buildUrl(path, Boolean(init.includeLang)), {
      method: init.method ?? 'GET',
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });

    if (res.status === 401 && auth && allowRetry && (await this.tryRefresh())) {
      return this.request<T>(path, init, false);
    }
    if (res.status === 401 && auth) {
      await this.onAuthExpired?.();
    }
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const errBody = (await res.json()) as { message?: string; error?: string };
        msg = errBody.message ?? errBody.error ?? msg;
      } catch { /* ignore non-JSON errors */ }
      throw new ApiError(res.status, msg);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  login(payload: LoginRequest): Promise<AuthTokensPayload> {
    return this.request<AuthTokensPayload>('/api/v1/auth/login', { method: 'POST', body: payload, auth: false });
  }
  activate(payload: ActivateAccountRequest): Promise<AuthTokensPayload> {
    return this.request<AuthTokensPayload>('/api/v1/auth/activate', { method: 'POST', body: payload, auth: false });
  }
  logout(): Promise<void> {
    return this.request<void>('/api/v1/auth/logout', {
      method: 'POST',
      body: this.refreshToken ? { refreshToken: this.refreshToken } : {},
    });
  }
  me(): Promise<AuthMeResponse> { return this.request<AuthMeResponse>('/api/v1/auth/me'); }
  updateMyLocale(preferredLanguage: SupportedLocale): Promise<{ preferredLanguage: SupportedLocale | null }> {
    return this.request('/api/v1/users/me/preferences', { method: 'PATCH', body: { preferredLanguage } });
  }
  updateMyProfile(payload: UpdateOwnProfileRequest): Promise<{ user: UserDto }> {
    return this.request('/api/v1/users/me/profile', { method: 'PATCH', body: payload });
  }

  getMyJobsToday(date?: string): Promise<{ viewerLanguage: SupportedLocale; serverTimestamp: string; jobs: JobDto[] }> {
    const q = date ? `?date=${encodeURIComponent(date)}` : '';
    return this.request(`/api/v1/my-jobs/today${q}`, { includeLang: true });
  }
  listJobs(arg?: string | { date?: string; scope?: 'date' | 'active' }): Promise<{ serverTimestamp: string; jobs: JobDto[] }> {
    const params: string[] = [];
    if (typeof arg === 'string' && arg) {
      params.push(`date=${encodeURIComponent(arg)}`);
    } else if (arg && typeof arg === 'object') {
      if (arg.date) params.push(`date=${encodeURIComponent(arg.date)}`);
      if (arg.scope) params.push(`scope=${encodeURIComponent(arg.scope)}`);
    }
    const q = params.length > 0 ? `?${params.join('&')}` : '';
    return this.request(`/api/v1/jobs${q}`, { includeLang: true });
  }
  getJobDetail(jobId: string): Promise<{ viewerLanguage: SupportedLocale; job: JobDto }> {
    return this.request(`/api/v1/jobs/${encodeURIComponent(jobId)}`, { includeLang: true });
  }
  createJob(payload: CreateJobRequest): Promise<{ job: JobDto }> {
    return this.request('/api/v1/jobs', { method: 'POST', body: payload });
  }
  deleteJob(jobId: string): Promise<{ deleted: boolean; jobId: string }> {
    return this.request(`/api/v1/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
  }
  toggleChecklistItem(jobId: string, itemId: string, isCompleted: boolean): Promise<unknown> {
    return this.request(`/api/v1/jobs/${encodeURIComponent(jobId)}/items/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      body: { isCompleted },
    });
  }
  addJobNote(jobId: string, payload: CreateJobNoteRequest): Promise<{ note: JobNoteDto }> {
    return this.request(`/api/v1/jobs/${encodeURIComponent(jobId)}/notes`, {
      method: 'POST',
      body: payload,
      includeLang: true,
    });
  }
  recordTimeAction(jobId: string, action: 'start' | 'stop', metadata: ClockEventMetadata = { source: 'manual_mobile' }): Promise<{ timeEntry: TimeEntryDto }> {
    return this.request(`/api/v1/jobs/${encodeURIComponent(jobId)}/time`, { method: 'POST', body: { action, metadata } });
  }
  signOffJob(jobId: string, comment?: string): Promise<{ job: JobDto }> {
    return this.request(`/api/v1/jobs/${encodeURIComponent(jobId)}/signoff`, { method: 'POST', body: comment ? { comment } : {} });
  }

  async uploadJobPhoto(
    jobId: string,
    fileUri: string,
    jobChecklistItemId?: string | null,
    allowRetry = true,
  ): Promise<{ photo: JobPhotoDto }> {
    const form = new FormData();
    form.append('file', { uri: fileUri, name: 'exception.jpg', type: 'image/jpeg' } as unknown as Blob);
    if (jobChecklistItemId) form.append('jobChecklistItemId', jobChecklistItemId);
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;
    const res = await this.fetchImpl(this.buildUrl(`/api/v1/jobs/${encodeURIComponent(jobId)}/photos`), {
      method: 'POST',
      headers,
      body: form,
    });
    if (res.status === 401 && allowRetry && (await this.tryRefresh())) {
      return this.uploadJobPhoto(jobId, fileUri, jobChecklistItemId, false);
    }
    if (res.status === 401) await this.onAuthExpired?.();
    if (!res.ok) throw new ApiError(res.status, `Photo upload failed (${res.status})`);
    return (await res.json()) as { photo: JobPhotoDto };
  }

  listUsers(): Promise<{ users: UserDto[] }> { return this.request('/api/v1/users'); }
  listCustomers(): Promise<{ customers: CustomerDto[] }> { return this.request('/api/v1/customers'); }
  listNotifications(): Promise<{ notifications: ApiNotification[] }> { return this.request('/api/v1/notifications'); }
  inviteUser(payload: InviteUserRequest): Promise<InviteUserResult> {
    return this.request('/api/v1/auth/invite', { method: 'POST', body: payload });
  }
  updateUser(userId: string, payload: AdminUpdateUserRequest): Promise<{ user: UserDto }> {
    return this.request(`/api/v1/users/${encodeURIComponent(userId)}`, { method: 'PATCH', body: payload });
  }
  updateUserRoles(userId: string, payload: UpdateUserRolesRequest): Promise<{ user: UserDto }> {
    return this.request(`/api/v1/users/${encodeURIComponent(userId)}/roles`, { method: 'PATCH', body: payload });
  }
  updateUserLinks(userId: string, payload: { customerId?: string | null; employeeId?: string | null }): Promise<{ user: UserDto }> {
    return this.request(`/api/v1/users/${encodeURIComponent(userId)}/links`, { method: 'PATCH', body: payload });
  }
  setUserPassword(userId: string, payload: AdminSetPasswordRequest): Promise<{ updated: boolean; userId: string }> {
    return this.request(`/api/v1/users/${encodeURIComponent(userId)}/password`, { method: 'PATCH', body: payload });
  }
  deleteUser(userId: string): Promise<{ deleted: boolean; userId: string }> {
    return this.request(`/api/v1/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  }
}
