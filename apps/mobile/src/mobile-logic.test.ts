import { describe, expect, it, vi } from 'vitest';
import { groupChecklistItemsBySection } from '@checklist/shared';
import { MobileApiClient } from './services/api-client';
import { parseSseChunk } from './services/sse-client';
import {
  buildPhotoUrl,
  isJobOverdue,
  resolveAvailableScreens,
  resolveRoleScreen,
  suggestUsername,
} from './services/types';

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
  it('maps each user role to the proper role-adaptive mobile workspace', () => {
    expect(resolveRoleScreen('employee')).toBe('employee');
    expect(resolveRoleScreen('customer')).toBe('customer');
    expect(resolveRoleScreen('ops_lead')).toBe('ops_lead');
    expect(resolveRoleScreen('sys_admin')).toBe('ops_lead');
  });

  it('computes distinct ordered mobile workspaces for multi-role users', () => {
    expect(resolveAvailableScreens(['employee'])).toEqual(['employee']);
    expect(resolveAvailableScreens(['sys_admin', 'employee', 'customer'])).toEqual([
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

describe('Mobile helpers & new API endpoints', () => {
  it('detects overdue scheduled jobs accurately', () => {
    const now = new Date(2026, 11, 21, 14, 0);
    expect(isJobOverdue({ status: 'scheduled', scheduledDate: '2026-12-20', scheduledStartTime: '09:00' }, now)).toBe(true);
    expect(isJobOverdue({ status: 'scheduled', scheduledDate: '2026-12-21', scheduledStartTime: '13:30' }, now)).toBe(true);
    expect(isJobOverdue({ status: 'scheduled', scheduledDate: '2026-12-21', scheduledStartTime: '15:00' }, now)).toBe(false);
    expect(isJobOverdue({ status: 'in_progress', scheduledDate: '2026-12-20', scheduledStartTime: '09:00' }, now)).toBe(false);
    expect(isJobOverdue({ status: 'completed', scheduledDate: '2026-12-20', scheduledStartTime: '09:00' }, now)).toBe(false);
  });

  it('suggests clean ASCII usernames from Swedish/Spanish names', () => {
    expect(suggestUsername('Åsa', 'Löfgren', null)).toBe('asa.lofgren');
    expect(suggestUsername('José', 'Nuñez', null)).toBe('jose.nunez');
    expect(suggestUsername(null, null, 'Al')).toBe('al.01');
    expect(suggestUsername(null, null, '')).toBe('user');
  });

  it('builds authenticated photo URLs safely', () => {
    expect(buildPhotoUrl('https://api.example.com/', { id: 'p1', jobId: 'j1' })).toBe(
      'https://api.example.com/api/v1/jobs/j1/photos/p1',
    );
    expect(buildPhotoUrl('https://api.example.com', { id: 'p1', jobId: 'j1', url: 'https://cdn.example.com/p1.jpg' })).toBe(
      'https://cdn.example.com/p1.jpg',
    );
  });

  it('calls profile, jobs dispatch/delete, user admin, and new ops endpoints', async () => {
    const calls: Array<{ url: string; method?: string; body?: string }> = [];
    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      calls.push({ url: String(input), method: init?.method, body: init?.body ? String(init.body) : undefined });
      return jsonResponse({ ok: true });
    });

    const api = new MobileApiClient({ baseUrl: 'https://api.example.com', fetchImpl: mockFetch });
    api.setTokens('tok', 'ref');
    api.setLocale('sv');

    await api.updateMyProfile({ displayName: 'Anna' });
    await api.listJobs({ scope: 'active' });
    await api.createJob({ siteId: 's1', scheduledDate: '2026-12-21', employeeUserIds: ['u1'] });
    await api.deleteJob('j1');
    await api.updateUser('u1', { isActive: false });
    await api.updateUserLinks('u1', { employeeId: 'e1', customerId: null });
    await api.setUserPassword('u1', { newPassword: 'StrongPassword123' });
    await api.deleteUser('u1');
    await api.ops.listTemplates();
    await api.ops.listEmployeeRecords();
    await api.ops.listSiteSchedules();
    await api.ops.listSiteDispatchHints();
    await api.ops.getSiteRooms('s1');

    expect(calls.map((c) => `${c.method ?? 'GET'} ${c.url}`)).toEqual([
      'PATCH https://api.example.com/api/v1/users/me/profile',
      'GET https://api.example.com/api/v1/jobs?scope=active&lang=sv',
      'POST https://api.example.com/api/v1/jobs',
      'DELETE https://api.example.com/api/v1/jobs/j1',
      'PATCH https://api.example.com/api/v1/users/u1',
      'PATCH https://api.example.com/api/v1/users/u1/links',
      'PATCH https://api.example.com/api/v1/users/u1/password',
      'DELETE https://api.example.com/api/v1/users/u1',
      'GET https://api.example.com/api/v1/templates?lang=sv',
      'GET https://api.example.com/api/v1/employee-records',
      'GET https://api.example.com/api/v1/site-schedules',
      'GET https://api.example.com/api/v1/sites/dispatch-hints',
      'GET https://api.example.com/api/v1/sites/s1/rooms',
    ]);
  });

  it('retries uploadJobPhoto once after refreshing expired token on 401', async () => {
    let uploadAttempts = 0;
    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/auth/refresh')) {
        return jsonResponse({ accessToken: 'new-tok', refreshToken: 'new-ref', expiresInSeconds: 900, user: { id: 'u1' } });
      }
      uploadAttempts += 1;
      const hdrs = init?.headers as Record<string, string>;
      if (uploadAttempts === 1) {
        expect(hdrs.Authorization).toBe('Bearer old-tok');
        return jsonResponse({ message: 'Expired' }, 401);
      }
      expect(hdrs.Authorization).toBe('Bearer new-tok');
      return jsonResponse({ photo: { id: 'p1' } }, 201);
    });

    const api = new MobileApiClient({ baseUrl: 'https://api.example.com', fetchImpl: mockFetch });
    api.setTokens('old-tok', 'valid-ref-token-123456');
    const res = await api.uploadJobPhoto('j1', 'file:///tmp/a.jpg', null);
    expect(uploadAttempts).toBe(2);
    expect(res.photo.id).toBe('p1');
  });
});
