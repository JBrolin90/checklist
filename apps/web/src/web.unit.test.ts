import { describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiError } from './api/client.js';
import { resolveRoleView } from './App.js';
import { formatRefreshTime } from './hooks/useAutoRefresh.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('ApiClient', () => {
  it('attaches Bearer token, Accept-Language header, and ?lang query param', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ jobs: [] }));
    const client = new ApiClient({ fetchImpl: fetchMock });
    client.setTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' });
    client.setLocale('sv');

    const result = await client.request<{ jobs: unknown[] }>('/api/v1/my-jobs/today', {
      includeLangQuery: true,
    });

    expect(result.jobs).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/my-jobs/today?lang=sv');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer acc-1');
    expect(headers.get('Accept-Language')).toBe('sv');
  });

  it('automatically refreshes access token on 401 and retries original request', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ message: 'Expired' }, 401))
      .mockResolvedValueOnce(
        jsonResponse({
          accessToken: 'acc-2',
          refreshToken: 'ref-2',
          expiresInSeconds: 900,
          user: {
            id: 'u1',
            tenantId: 't1',
            username: 'emp1',
            displayName: 'Emp 1',
            role: 'employee',
            roles: ['employee'],
            customerId: null,
            preferredLanguage: 'en',
            isActive: true,
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ ok: true }, 200));

    const onTokensChanged = vi.fn();
    const client = new ApiClient({ fetchImpl: fetchMock, onTokensChanged });
    client.setTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' });

    const res = await client.request<{ ok: boolean }>('/api/v1/auth/me');
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const [, retryInit] = fetchMock.mock.calls[2]!;
    expect(new Headers(retryInit?.headers).get('Authorization')).toBe('Bearer acc-2');
    expect(client.getTokens()).toEqual({ accessToken: 'acc-2', refreshToken: 'ref-2' });
    expect(onTokensChanged).toHaveBeenLastCalledWith({
      accessToken: 'acc-2',
      refreshToken: 'ref-2',
    });
  });

  it('clears tokens and triggers onSessionExpired when refresh fails', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ message: 'Expired' }, 401))
      .mockResolvedValueOnce(jsonResponse({ message: 'Invalid refresh' }, 401));

    const onSessionExpired = vi.fn();
    const client = new ApiClient({ fetchImpl: fetchMock, onSessionExpired });
    client.setTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' });

    await expect(client.request('/api/v1/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(client.getTokens()).toBeNull();
  });

  it('fetches an SSE ticket via POST /api/v1/auth/sse-ticket', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ ticket: 'ticket-1234567890123456', expiresAt: '2026-12-11T00:00:00Z' }),
    );
    const client = new ApiClient({ fetchImpl: fetchMock });
    client.setTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' });

    const ticket = await client.getSseTicket();
    expect(ticket.ticket).toBe('ticket-1234567890123456');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/auth/sse-ticket');
    expect(init?.method).toBe('POST');
  });
});

describe('formatRefreshTime', () => {
  it('returns placeholder when null and zero-padded HH:MM:SS for valid Date', () => {
    expect(formatRefreshTime(null)).toBe('--:--:--');
    const sample = new Date(2026, 0, 1, 7, 5, 9);
    expect(formatRefreshTime(sample)).toBe('07:05:09');
  });
});

describe('resolveRoleView', () => {
  it('routes unauthenticated users to auth and each role to its dedicated view', () => {
    expect(resolveRoleView(null)).toBe('auth');
    expect(resolveRoleView(undefined)).toBe('auth');
    expect(resolveRoleView('employee')).toBe('employee');
    expect(resolveRoleView('customer')).toBe('customer');
    expect(resolveRoleView('ops_lead')).toBe('ops_lead');
    expect(resolveRoleView('sys_admin')).toBe('sys_admin');
    expect(resolveRoleView('sys_admin', 'employee', ['sys_admin', 'employee'])).toBe('employee');
    expect(resolveRoleView('sys_admin', 'ops_lead', ['sys_admin', 'ops_lead'])).toBe('ops_lead');
    expect(resolveRoleView('sys_admin', 'employee', ['sys_admin', 'ops_lead'])).toBe('sys_admin');
    expect(resolveRoleView('ops_lead', 'sys_admin', ['ops_lead', 'employee'])).toBe('ops_lead');
  });
});
