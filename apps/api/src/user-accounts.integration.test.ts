import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createDb, createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import { createDrizzleSyncPersistence } from '@checklist/hems-sync';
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

    // HEMS_Econ sync upserts employees WITHOUT creating users rows,
    // and updates display fields on already-linked users when present.
    const persistence = createDrizzleSyncPersistence(createDb(pool));
    const tenantRow = await pool.query<{ id: string }>(
      `SELECT id FROM ${SCHEMA}.tenants WHERE slug = 'ua-co' LIMIT 1`,
    );
    const tenantId = tenantRow.rows[0]!.id;
    const beforeUsers = await pool.query<{ cnt: string }>(
      `SELECT count(*) AS cnt FROM ${SCHEMA}.users WHERE tenant_id = $1`,
      [tenantId],
    );

    await persistence.upsertEmployee(tenantId, {
      externalSource: 'hems_econ',
      externalId: '991',
      username: 'new-hems-991',
      displayName: 'New Hems Employee',
      givenName: 'New',
      familyName: 'Hems',
      email: 'new.hems@example.se',
      isActive: true,
      lastJobDate: null,
      hoursPerMonth: 12.5,
    });

    const afterUsers = await pool.query<{ cnt: string }>(
      `SELECT count(*) AS cnt FROM ${SCHEMA}.users WHERE tenant_id = $1`,
      [tenantId],
    );
    expect(afterUsers.rows[0]!.cnt).toBe(beforeUsers.rows[0]!.cnt);
    const empRow = await pool.query<{ display_name: string }>(
      `SELECT display_name FROM ${SCHEMA}.employees WHERE tenant_id = $1 AND external_id = '991'`,
      [tenantId],
    );
    expect(empRow.rows[0]?.display_name).toBe('New Hems Employee');

    // Link external_id=991 to sofia.fresh's employee record and confirm linked user updates cleanly
    await pool.query(
      `UPDATE ${SCHEMA}.employees SET external_source = 'hems_econ', external_id = '992' WHERE id = $1`,
      [empId],
    );
    await persistence.upsertEmployee(tenantId, {
      externalSource: 'hems_econ',
      externalId: '992',
      username: 'sofia-hems-992',
      displayName: 'Sofia Berg Synced',
      givenName: 'Sofia',
      familyName: 'Berg',
      email: 'sofia.synced@example.se',
      isActive: true,
      lastJobDate: null,
      hoursPerMonth: 20,
    });
    const linkedCheck = await pool.query<{ display_name: string; username: string }>(
      `SELECT display_name, username FROM ${SCHEMA}.users WHERE employee_id = $1`,
      [empId],
    );
    expect(linkedCheck.rows).toHaveLength(1);
    expect(linkedCheck.rows[0]).toEqual({
      display_name: 'Sofia Berg Synced',
      username: 'sofia.fresh',
    });

    // Admin PATCH /api/v1/users/:userId & password reset
    const ol = await seedTenantAndLogin(server, 'ua-co', 'uaopslead', 'ops_lead');
    const olEditAdmin = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${admin.userId}`,
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: { displayName: 'Hijack' },
    });
    expect(olEditAdmin.statusCode).toBe(403);

    const selfDeact = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${admin.userId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { isActive: false },
    });
    expect(selfDeact.statusCode).toBe(400);

    const editUser = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${otherEmp.userId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { displayName: 'Other Renamed', preferredLanguage: 'es' },
    });
    expect(editUser.statusCode).toBe(200);
    expect((editUser.json() as { user: { displayName: string; preferredLanguage: string } }).user).toMatchObject({
      displayName: 'Other Renamed',
      preferredLanguage: 'es',
    });

    // Password change guard & login check
    const olPwAdmin = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${admin.userId}/password`,
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: { newPassword: 'NewPassword99!' },
    });
    expect(olPwAdmin.statusCode).toBe(403);

    const resetPw = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${otherEmp.userId}/password`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { newPassword: 'NewPassword99!' },
    });
    expect(resetPw.statusCode).toBe(200);

    const loginNew = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'x-tenant-slug': 'ua-co' },
      payload: { username: 'otheremp', password: 'NewPassword99!' },
    });
    expect(loginNew.statusCode).toBe(200);
  });
});
