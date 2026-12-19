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

const SCHEMA = 'checklist_invite_premises_test';

describe('Customer/Employee invitations & unconnected premises (0015)', () => {
  let pool: Pool;
  let server: BuiltServer;
  const clock = new MutableClock('2026-06-01T08:00:00Z');
  const translator = new MockTranslationProvider();

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: SCHEMA });
    await resetTestSchema(pool, SCHEMA);
    const mig = await runMigrations(pool, SCHEMA);
    expect(mig.applied).toContain('0015_nullable_site_customer.sql');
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

  it('supports unconnected premises, customer/employee OTP invites, dual-role merging, and RBAC', async () => {
    const admin = await seedTenantAndLogin(server, 'inv-co', 'invadmin', 'sys_admin');
    const regularEmp = await seedTenantAndLogin(server, 'inv-co', 'invemp', 'employee');

    // RBAC: employee cannot invite or create premises
    const empInviteDenied = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${regularEmp.accessToken}` },
      payload: { username: 'nope.user', displayName: 'Nope', roles: ['employee'] },
    });
    expect(empInviteDenied.statusCode).toBe(403);

    const empSiteDenied = await server.app.inject({
      method: 'POST',
      url: '/api/v1/sites',
      headers: { authorization: `Bearer ${regularEmp.accessToken}` },
      payload: { name: 'Forbidden Site' },
    });
    expect(empSiteDenied.statusCode).toBe(403);

    // Create customer + job type + template
    const jtRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/job-types',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'hemstadning', name: 'Hemstädning' },
    });
    expect(jtRes.statusCode).toBe(201);
    const jobTypeId = (jtRes.json() as { jobType: { id: string } }).jobType.id;

    const cRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { name: 'Maja Andersson', defaultJobTypeId: jobTypeId },
    });
    expect(cRes.statusCode).toBe(201);
    const customerId = (cRes.json() as { customer: { id: string } }).customer.id;

    // Create unconnected premise (customerId: null)
    const siteRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/sites',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { customerId: null, name: 'Storgatan 1, Uppsala', address: 'Storgatan 1, 753 20 Uppsala' },
    });
    expect(siteRes.statusCode).toBe(201);
    const site = (siteRes.json() as { site: { id: string; customerId: string | null } }).site;
    expect(site.customerId).toBeNull();

    // Job creation on unconnected premise MUST fail with 400
    const badJobRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/jobs',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        siteId: site.id,
        jobTypeId,
        scheduledDate: '2026-06-05',
        employeeUserIds: [regularEmp.userId],
      },
    });
    expect(badJobRes.statusCode).toBe(400);
    expect(badJobRes.body).toContain('Premise must be connected to a customer');

    // Connect premise to customer via PATCH
    const connectRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/sites/${site.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { customerId },
    });
    expect(connectRes.statusCode).toBe(200);
    expect((connectRes.json() as { site: { customerId: string | null } }).site.customerId).toBe(customerId);

    // Create job on connected premise
    const jobRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/jobs',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        siteId: site.id,
        jobTypeId,
        scheduledDate: '2026-06-05',
        employeeUserIds: [regularEmp.userId],
      },
    });
    expect(jobRes.statusCode).toBe(201);
    const jobId = (jobRes.json() as { job: { id: string } }).job.id;

    // Invite customer & activate; verify customer can see the job progress
    const custInvite = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        username: 'maja.andersson',
        displayName: 'Maja Andersson',
        roles: ['customer'],
        customerId,
      },
    });
    expect(custInvite.statusCode).toBe(201);
    const custOtp = (custInvite.json() as { otp: string }).otp;

    const custAct = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/activate',
      headers: { 'x-tenant-slug': 'inv-co' },
      payload: { username: 'maja.andersson', otp: custOtp, newPassword: 'Password123!' },
    });
    expect(custAct.statusCode).toBe(200);
    const custToken = (custAct.json() as { accessToken: string }).accessToken;

    const custJobs = await server.app.inject({
      method: 'GET',
      url: '/api/v1/jobs',
      headers: { authorization: `Bearer ${custToken}` },
    });
    expect(custJobs.statusCode).toBe(200);
    expect((custJobs.json() as { jobs: Array<{ id: string }> }).jobs.map((j) => j.id)).toContain(jobId);

    // Invite employee record linked to employeeId
    const empRecRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/employee-records',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { displayName: 'Erik Dual' },
    });
    expect(empRecRes.statusCode).toBe(201);
    const empRecId = (empRecRes.json() as { employee: { id: string } }).employee.id;

    const empInvite = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        username: 'erik.dual',
        displayName: 'Erik Dual',
        roles: ['employee'],
        employeeId: empRecId,
      },
    });
    expect(empInvite.statusCode).toBe(201);
    const empUserId = (empInvite.json() as { userId: string }).userId;

    // Verify user appears in /api/v1/employees (assignable for checklists) and employeeId persisted
    const empList = await server.app.inject({
      method: 'GET',
      url: '/api/v1/employees',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    const matchedEmp = (empList.json() as { employees: Array<{ id: string; employeeId: string | null }> }).employees.find(
      (e) => e.id === empUserId,
    );
    expect(matchedEmp?.employeeId).toBe(empRecId);

    // Re-invite same username as customer -> merges roles & preserves BOTH links
    const dualInvite = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        username: 'erik.dual',
        displayName: 'Erik Dual',
        roles: ['customer'],
        customerId,
      },
    });
    expect(dualInvite.statusCode).toBe(201);

    const allUsers = await server.app.inject({
      method: 'GET',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    const dualUser = (
      allUsers.json() as {
        users: Array<{ id: string; roles: string[]; customerId: string | null; employeeId: string | null }>;
      }
    ).users.find((u) => u.id === empUserId);
    expect(dualUser?.roles).toEqual(expect.arrayContaining(['employee', 'customer']));
    expect(dualUser?.customerId).toBe(customerId);
    expect(dualUser?.employeeId).toBe(empRecId);

    // Disconnect premise via PATCH customerId: null
    const discRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/sites/${site.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { customerId: null },
    });
    expect(discRes.statusCode).toBe(200);
    expect((discRes.json() as { site: { customerId: string | null } }).site.customerId).toBeNull();
  });
});
