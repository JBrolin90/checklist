import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import { buildServer, type BuiltServer } from './server.js';
import {
  loadTestDatabaseUrl,
  MockTranslationProvider,
  MutableClock,
  seedTenantAndLogin,
} from './test-helpers.js';

const SCHEMA = 'checklist_user_accounts_test';

describe('User profile, unique employee account & user deletion (0017)', () => {
  let pool: Pool;
  let server: BuiltServer;
  const clock = new MutableClock('2026-12-19T12:00:00Z');
  const translator = new MockTranslationProvider();

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: SCHEMA });
    await resetTestSchema(pool, SCHEMA);
    const mig = await runMigrations(pool, SCHEMA);
    expect(mig.applied).toContain('0017_unique_employee_user_account.sql');
    server = await buildServer({
      pool,
      clock,
      translationProvider: translator,
      logger: false,
    });
  });

  afterAll(async () => {
    await server?.close();
    await pool.end();
  });

  it('supports employee self-profile editing, enforces 1 account per employee, and safely deletes users', async () => {
    const admin = await seedTenantAndLogin(server, 'ua-co', 'uaadmin', 'sys_admin');

    // Create employee record
    const empRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/employee-records',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { displayName: 'Sofia Berg', email: 'sofia@old.se', phone: '070-111 11 11' },
    });
    expect(empRes.statusCode).toBe(201);
    const empId = (empRes.json() as { employee: { id: string } }).employee.id;

    // Invite first account for Sofia
    const inv1 = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        username: 'sofia.berg',
        displayName: 'Sofia Berg',
        email: 'sofia@old.se',
        phone: '070-111 11 11',
        roles: ['employee'],
        employeeId: empId,
      },
    });
    expect(inv1.statusCode).toBe(201);
    const { userId: sofiaUserId, otp: sofiaOtp } = inv1.json() as { userId: string; otp: string };

    // Inviting a SECOND username for the same employeeId MUST fail with 409
    const invDup = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        username: 'sofia.second',
        displayName: 'Sofia Second',
        roles: ['employee'],
        employeeId: empId,
      },
    });
    expect(invDup.statusCode).toBe(409);

    // Create another user and verify linking them to Sofia's employeeId also returns 409
    const otherEmp = await seedTenantAndLogin(server, 'ua-co', 'otheremp', 'employee');
    const linkDup = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${otherEmp.userId}/links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { employeeId: empId },
    });
    expect(linkDup.statusCode).toBe(409);

    // Activate Sofia and test GET /api/v1/auth/me + PATCH /api/v1/users/me/profile
    const act = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/activate',
      headers: { 'x-tenant-slug': 'ua-co' },
      payload: { username: 'sofia.berg', otp: sofiaOtp, newPassword: 'Password123!' },
    });
    expect(act.statusCode).toBe(200);
    const sofiaToken = (act.json() as { accessToken: string }).accessToken;

    const meRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${sofiaToken}` },
    });
    expect(meRes.statusCode).toBe(200);
    const me = meRes.json() as {
      user: { username: string; email: string | null; phone: string | null };
      employeeRecord: { id: string; email: string | null } | null;
    };
    expect(me.user.username).toBe('sofia.berg');
    expect(me.user.email).toBe('sofia@old.se');
    expect(me.employeeRecord?.id).toBe(empId);

    const profRes = await server.app.inject({
      method: 'PATCH',
      url: '/api/v1/users/me/profile',
      headers: { authorization: `Bearer ${sofiaToken}` },
      payload: { email: 'sofia@new.se', phone: '070-999 88 77', displayName: 'Sofia Berg-Lind' },
    });
    expect(profRes.statusCode).toBe(200);
    expect((profRes.json() as { user: { email: string } }).user.email).toBe('sofia@new.se');

    // Verify synced onto employee record
    const empCheck = await server.app.inject({
      method: 'GET',
      url: '/api/v1/employee-records',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    const matchedEmp = (empCheck.json() as { employees: Array<{ id: string; email: string; displayName: string }> }).employees.find(
      (e) => e.id === empId,
    );
    expect(matchedEmp?.email).toBe('sofia@new.se');
    expect(matchedEmp?.displayName).toBe('Sofia Berg-Lind');

    // DELETE guards: employee 403, self 400, last sys_admin 400
    const empDel = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${otherEmp.userId}`,
      headers: { authorization: `Bearer ${sofiaToken}` },
    });
    expect(empDel.statusCode).toBe(403);

    const selfDel = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${admin.userId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(selfDel.statusCode).toBe(400);

    // Deleting Sofia succeeds and frees her employeeId for a new invite
    const delRes = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${sofiaUserId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(delRes.statusCode).toBe(200);

    const invFresh = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        username: 'sofia.fresh',
        displayName: 'Sofia Berg',
        roles: ['employee'],
        employeeId: empId,
      },
    });
    expect(invFresh.statusCode).toBe(201);
  });
});
