import { describe, expect, it, vi } from 'vitest';
import { groupChecklistItemsBySection } from '@checklist/shared';
import { MobileApiClient } from './services/api-client';
import { parseSseChunk } from './services/sse-client';
import { resolveAvailableScreens, resolveRoleScreen } from './services/types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('MobileApiClient auth, lang propagation, and auto-refresh', () => {
  it('attaches Bearer Authorization header and propagates ?lang= on job queries', async () => {
    const calls: Array<{ url: string; headers: RequestInit['headers'] }> = [];
    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      calls.push({ url: String(input), headers: init?.headers });
      return jsonResponse({
        viewerLanguage: 'sv',
        serverTimestamp: '2026-06-05T10:00:00.000Z',
        jobs: [],
      });
    });

    const api = new MobileApiClient({ baseUrl: 'https://api.example.com/', fetchImpl: mockFetch });
    api.setTokens('access-123', 'refresh-456');
    api.setLocale('sv');

    await api.getMyJobsToday('2026-06-05');

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://api.example.com/api/v1/my-jobs/today?date=2026-06-05&lang=sv');
    const hdrs = calls[0]?.headers as Record<string, string>;
    expect(hdrs.Authorization).toBe('Bearer access-123');
    expect(hdrs['Accept-Language']).toBe('sv');
  });

  it('auto-refreshes tokens on 401 and retries the original request once', async () => {
    const updatedTokens: Array<{ accessToken: string; refreshToken: string }> = [];
    let attempt = 0;

    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/refresh')) {
        return jsonResponse({
          accessToken: 'new-access',
          refreshToken: 'new-refresh',
          expiresInSeconds: 900,
          user: {
            id: 'u1',
            tenantId: 't1',
            username: 'anna',
            displayName: 'Anna',
            role: 'employee',
            roles: ['employee'],
            customerId: null,
            preferredLanguage: 'sv',
            isActive: true,
          },
        });
      }

      attempt += 1;
      const hdrs = init?.headers as Record<string, string>;
      if (attempt === 1) {
        expect(hdrs.Authorization).toBe('Bearer expired-access');
        return jsonResponse({ message: 'Expired' }, 401);
      }

      expect(hdrs.Authorization).toBe('Bearer new-access');
      return jsonResponse({ serverTimestamp: '2026-06-05T10:00:00.000Z', jobs: [] });
    });

    const api = new MobileApiClient({
      baseUrl: 'https://api.example.com',
      fetchImpl: mockFetch,
      onTokensUpdated: (tokens) => {
        updatedTokens.push(tokens);
      },
    });
    api.setTokens('expired-access', 'valid-refresh-token-123456');

    const res = await api.listJobs();
    expect(res.jobs).toEqual([]);
    expect(attempt).toBe(2);
    expect(updatedTokens).toEqual([{ accessToken: 'new-access', refreshToken: 'new-refresh' }]);
  });
});

describe('Role screen selector & SSE parser', () => {
  it('maps each user role to its dedicated mobile workspace', () => {
    expect(resolveRoleScreen('employee')).toBe('employee');
    expect(resolveRoleScreen('customer')).toBe('customer');
    expect(resolveRoleScreen('ops_lead')).toBe('ops_lead');
    expect(resolveRoleScreen('sys_admin')).toBe('sys_admin');
  });

  it('computes distinct ordered mobile workspaces for multi-role users', () => {
    expect(resolveAvailableScreens(['employee'])).toEqual(['employee']);
    expect(resolveAvailableScreens(['sys_admin', 'employee', 'customer'])).toEqual([
      'sys_admin',
      'employee',
      'customer',
    ]);
    expect(resolveAvailableScreens(['ops_lead', 'sys_admin', 'employee', 'customer'])).toEqual([
      'sys_admin',
      'ops_lead',
      'employee',
      'customer',
    ]);
  });

  it('sends PATCH /api/v1/users/:id/roles via updateUserRoles', async () => {
    const calls: Array<{ url: string; method?: string; body?: string }> = [];
    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      calls.push({ url: String(input), method: init?.method, body: String(init?.body ?? '') });
      return jsonResponse({
        user: {
          id: 'u2',
          tenantId: 't1',
          username: 'kalle',
          displayName: 'Kalle',
          role: 'ops_lead',
          roles: ['ops_lead', 'employee'],
          customerId: null,
          preferredLanguage: 'sv',
          isActive: true,
          createdAt: '2026-06-05T10:00:00.000Z',
        },
      });
    });

    const api = new MobileApiClient({ baseUrl: 'https://api.example.com', fetchImpl: mockFetch });
    api.setTokens('access-123', 'refresh-456');
    const res = await api.updateUserRoles('u2', { roles: ['ops_lead', 'employee'] });
    expect(res.user.roles).toEqual(['ops_lead', 'employee']);
    expect(calls[0]?.method).toBe('PATCH');
    expect(calls[0]?.url).toBe('https://api.example.com/api/v1/users/u2/roles');
    expect(JSON.parse(calls[0]?.body ?? '{}')).toEqual({ roles: ['ops_lead', 'employee'] });
  });

  it('parses complete SSE event blocks and retains partial trailing frames', () => {
    const chunk =
      'event: heartbeat\ndata: {"type":"heartbeat","serverTimestamp":"2026-06-05T10:00:00Z"}\n\n' +
      'event: job_status_changed\ndata: {"type":"job_status_changed","jobId":"j1","status":"in_progress","occurredAt":"2026-06-05T10:01:00Z"}\n\n' +
      'data: {"type":"partial';

    const { events, remainder } = parseSseChunk(chunk);
    expect(events).toHaveLength(2);
    expect(events[0]?.type).toBe('heartbeat');
    expect(events[1]?.type).toBe('job_status_changed');
    expect(remainder).toBe('data: {"type":"partial');
  });

  it('calls ops-lead base checklist and site override endpoints via api.ops', async () => {
    const calls: Array<{ url: string; method?: string; body?: string }> = [];
    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      calls.push({ url: String(input), method: init?.method, body: String(init?.body ?? '') });
      return jsonResponse({ site: { id: 's1', baseTemplateId: 'tpl-1' } });
    });

    const api = new MobileApiClient({ baseUrl: 'https://api.example.com', fetchImpl: mockFetch });
    api.setTokens('access-123', 'refresh-456');
    await api.ops.updateSite('s1', { baseTemplateId: 'tpl-1' });
    await api.ops.getSiteResolvedChecklist('s1');

    expect(calls[0]).toMatchObject({
      url: 'https://api.example.com/api/v1/sites/s1',
      method: 'PATCH',
    });
    expect(calls[1]).toMatchObject({
      url: 'https://api.example.com/api/v1/sites/s1/resolved-checklist',
      method: 'GET',
    });

    const groups = groupChecklistItemsBySection([
      { sectionName: 'Kök', translatedSectionName: 'Kitchen' },
      { sectionName: 'Badrum', translatedSectionName: 'Bathroom' },
      { sectionName: 'Kök', translatedSectionName: 'Kitchen' },
    ]);
    expect(groups.map((g) => ({ title: g.title, count: g.items.length }))).toEqual([
      { title: 'Kitchen', count: 2 },
      { title: 'Bathroom', count: 1 },
    ]);
  });
});
