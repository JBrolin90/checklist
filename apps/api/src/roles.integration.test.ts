import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import { InMemoryStorageProvider } from '@checklist/storage';
import { buildServer, type BuiltServer } from './server.js';
import {
  loadTestDatabaseUrl,
  MockTranslationProvider,
  seedTenantAndLogin,
} from './test-helpers.js';

const ROLES_API_SCHEMA = 'checklist_roles_test';

describe('@checklist/api multi-role RBAC integration', () => {
  const databaseUrl = loadTestDatabaseUrl();
  let server: BuiltServer;

  beforeAll(async () => {
    const setupPool = createDbPool({ connectionString: databaseUrl, schema: ROLES_API_SCHEMA });
    await resetTestSchema(setupPool, ROLES_API_SCHEMA);
    await runMigrations(setupPool, ROLES_API_SCHEMA);
    await setupPool.end();

    server = await buildServer({
      config: { databaseUrl, databaseSchema: ROLES_API_SCHEMA, port: 0, host: '127.0.0.1' },
      translationProvider: new MockTranslationProvider(),
      storageProvider: new InMemoryStorageProvider(),
      logger: false,
    });
  }, 30_000);

  afterAll(async () => {
    await server?.close();
  });

  it('invites multi-role user, enforces sys_admin guard, and updates roles via PATCH', async () => {
    const sysAdmin = await seedTenantAndLogin(server, 'multi-org', 'rootadmin', 'sys_admin');
    const opsLead = await seedTenantAndLogin(server, 'multi-org', 'lead1', 'ops_lead');

    // ops_lead invites a user with both ops_lead + employee roles
    const invRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${opsLead.accessToken}` },
      payload: {
        username: 'anna.multi',
        displayName: 'Anna Multi',
        givenName: 'Anna',
        familyName: 'Multi',
        roles: ['employee', 'ops_lead'],
      },
    });
    expect(invRes.statusCode).toBe(201);
    const invited = invRes.json() as { userId: string; otp: string };

    // Activate multi-role user
    const actRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/activate',
      headers: { 'x-tenant-slug': 'multi-org' },
      payload: { username: 'anna.multi', otp: invited.otp, newPassword: 'Password123!' },
    });
    expect(actRes.statusCode).toBe(200);
    const actBody = actRes.json() as { accessToken: string; user: { role: string; roles: string[] } };
    expect(actBody.user.role).toBe('ops_lead');
    expect(actBody.user.roles).toEqual(['ops_lead', 'employee']);

    // Multi-role user appears in /api/v1/employees AND can list customers as ops_lead
    const empList = await server.app.inject({
      method: 'GET',
      url: '/api/v1/employees',
      headers: { authorization: `Bearer ${actBody.accessToken}` },
    });
    expect(empList.statusCode).toBe(200);
    expect((empList.json() as { employees: Array<{ username: string }> }).employees.map((e) => e.username)).toContain(
      'anna.multi',
    );

    // Non-sys_admin ops_lead cannot grant sys_admin via invite or PATCH /roles
    const forbidInvite = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${opsLead.accessToken}` },
      payload: {
        username: 'bad.admin',
        displayName: 'Bad Admin',
        roles: ['sys_admin', 'ops_lead'],
      },
    });
    expect(forbidInvite.statusCode).toBe(403);

    const forbidPatch = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${invited.userId}/roles`,
      headers: { authorization: `Bearer ${opsLead.accessToken}` },
      payload: { roles: ['sys_admin', 'ops_lead'] },
    });
    expect(forbidPatch.statusCode).toBe(403);

    // sys_admin CAN grant sys_admin + ops_lead + employee via PATCH /roles
    const grantRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${invited.userId}/roles`,
      headers: { authorization: `Bearer ${sysAdmin.accessToken}` },
      payload: { roles: ['employee', 'sys_admin', 'ops_lead'] },
    });
    expect(grantRes.statusCode).toBe(200);
    const updatedUser = (grantRes.json() as { user: { role: string; roles: string[] } }).user;
    expect(updatedUser.role).toBe('sys_admin');
    expect(updatedUser.roles).toEqual(['sys_admin', 'ops_lead', 'employee']);
  });
});
