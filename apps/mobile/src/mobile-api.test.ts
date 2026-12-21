import { describe, expect, it, vi } from 'vitest';
import { MobileApiClient } from './services/api-client';
import { buildPhotoUrl, isJobOverdue, suggestUsername } from './services/types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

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

  it('calls profile, jobs dispatch/delete, user admin, ops, and admin endpoints', async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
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
    await api.ops.listRoomBlocks();
    await api.ops.listCatalogItems('cache');
    await api.ops.listEmployeeCustomers('e1');
    await api.ops.updateEmployeeRecord('e1', { displayName: 'Eva' });
    await api.ops.markNotificationRead('n1');
    await api.admin.health();
    await api.admin.ready();
    await api.admin.overview();
    await api.admin.listSyncRuns();
    await api.admin.triggerHemsSync(true);
    await api.admin.getHemsSettings();
    await api.admin.updateHemsSettings({
      host: '127.0.0.1',
      port: 1433,
      database: 'HEMS_Econ',
      user: 'sa',
      trustServerCertificate: true,
    });
    await api.admin.testHemsConnection({ host: '127.0.0.1' });
    await api.admin.getDurationSettings();
    await api.admin.updateDurationSettings({
      baselineOccupants: 2,
      extraMinutesPerOccupant: 5,
      extraMinutesPerPet: 10,
    });
    await api.admin.runRetention(true);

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
      'GET https://api.example.com/api/v1/room-blocks?lang=sv',
      'GET https://api.example.com/api/v1/catalog-items?hydrate=cache&lang=sv',
      'GET https://api.example.com/api/v1/employee-records/e1/customers',
      'PATCH https://api.example.com/api/v1/employee-records/e1',
      'POST https://api.example.com/api/v1/notifications/n1/read',
      'GET https://api.example.com/health',
      'GET https://api.example.com/ready',
      'GET https://api.example.com/api/v1/admin/overview',
      'GET https://api.example.com/api/v1/sync/runs',
      'POST https://api.example.com/api/v1/sync/hems',
      'GET https://api.example.com/api/v1/admin/settings/hems',
      'PUT https://api.example.com/api/v1/admin/settings/hems',
      'POST https://api.example.com/api/v1/admin/settings/hems/test',
      'GET https://api.example.com/api/v1/admin/settings/duration',
      'PUT https://api.example.com/api/v1/admin/settings/duration',
      'POST https://api.example.com/api/v1/retention/run',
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
