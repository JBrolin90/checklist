import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import type { SiteDispatchHintDto } from '@checklist/shared';
import { buildServer, type BuiltServer } from './server.js';
import {
  loadTestDatabaseUrl,
  MockTranslationProvider,
  MutableClock,
  seedTenantAndLogin,
} from './test-helpers.js';

const SCHEMA = 'checklist_jobs_dispatch_test';

describe('Jobs start time, dispatch hints & customer email/phone (0016)', () => {
  let pool: Pool;
  let server: BuiltServer;
  const clock = new MutableClock('2026-12-19T08:00:00Z');
  const translator = new MockTranslationProvider();

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: SCHEMA });
    await resetTestSchema(pool, SCHEMA);
    const mig = await runMigrations(pool, SCHEMA);
    expect(mig.applied).toContain('0016_customer_contact_and_job_start_time.sql');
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

  it('persists customer contact fields, job scheduledStartTime, and serves RBAC-guarded dispatch hints', async () => {
    const admin = await seedTenantAndLogin(server, 'jd-co', 'jdadmin', 'sys_admin');
    const emp = await seedTenantAndLogin(server, 'jd-co', 'jdemp', 'employee');

    // RBAC: employee cannot access dispatch hints
    const forbidden = await server.app.inject({
      method: 'GET',
      url: '/api/v1/sites/dispatch-hints',
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(forbidden.statusCode).toBe(403);

    const jtRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/job-types',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'hemstadning', name: 'Hemstädning' },
    });
    const jobTypeId = (jtRes.json() as { jobType: { id: string } }).jobType.id;

    // Customer email/phone CRUD
    const cRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        name: 'Anna Lind',
        email: 'anna.lind@example.se',
        phone: '070-111 22 33',
        defaultJobTypeId: jobTypeId,
        defaultSiteName: 'Storgatan 12',
      },
    });
    expect(cRes.statusCode).toBe(201);
    const { customer, site } = cRes.json() as {
      customer: { id: string; email: string | null; phone: string | null };
      site: { id: string };
    };
    expect(customer.email).toBe('anna.lind@example.se');
    expect(customer.phone).toBe('070-111 22 33');

    // Update email via PATCH
    const patchRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/customers/${customer.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { email: 'anna.updated@example.se' },
    });
    expect(patchRes.statusCode).toBe(200);
    expect((patchRes.json() as { customer: { email: string | null } }).customer.email).toBe(
      'anna.updated@example.se',
    );

    // Create job with scheduledStartTime
    const jobRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/jobs',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        siteId: site.id,
        jobTypeId,
        scheduledDate: '2026-12-21',
        scheduledStartTime: '09:30',
        employeeUserIds: [emp.userId],
      },
    });
    expect(jobRes.statusCode).toBe(201);
    const createdJob = (jobRes.json() as { job: { id: string; scheduledStartTime: string | null } }).job;
    expect(createdJob.scheduledStartTime).toBe('09:30');

    // List jobs by date returns scheduledStartTime
    const listRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/jobs?date=2026-12-21',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    const foundJob = (listRes.json() as { jobs: Array<{ id: string; scheduledStartTime: string | null }> }).jobs.find(
      (j) => j.id === createdJob.id,
    );
    expect(foundJob?.scheduledStartTime).toBe('09:30');

    // Dispatch hints return lastEmployeeUserIds from the live job
    const hintsRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/sites/dispatch-hints',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(hintsRes.statusCode).toBe(200);
    const hint = (hintsRes.json() as { hints: SiteDispatchHintDto[] }).hints.find(
      (h) => h.siteId === site.id,
    );
    expect(hint?.lastEmployeeUserIds).toEqual([emp.userId]);
    expect(hint?.lastJobDate).toBe('2026-12-21');

    // Duplicate-dispatch guard: same site/jobType/date/startTime returns 409 Conflict
    const dupRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/jobs',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        siteId: site.id,
        jobTypeId,
        scheduledDate: '2026-12-21',
        scheduledStartTime: '09:30',
        employeeUserIds: [emp.userId],
      },
    });
    expect(dupRes.statusCode).toBe(409);

    // Different start time succeeds (201)
    const laterRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/jobs',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        siteId: site.id,
        jobTypeId,
        scheduledDate: '2026-12-21',
        scheduledStartTime: '13:00',
        employeeUserIds: [emp.userId],
      },
    });
    expect(laterRes.statusCode).toBe(201);
    const laterJobId = (laterRes.json() as { job: { id: string } }).job.id;

    // RBAC: employee cannot delete a job
    const empDelRes = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/jobs/${createdJob.id}`,
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(empDelRes.statusCode).toBe(403);

    // Started (in_progress) job cannot be deleted (409)
    await pool.query(`UPDATE ${SCHEMA}.jobs SET status = 'in_progress' WHERE id = $1`, [laterJobId]);
    const delActiveRes = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/jobs/${laterJobId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(delActiveRes.statusCode).toBe(409);

    // Admin can delete unstarted scheduled job and re-create that slot
    const delRes = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/jobs/${createdJob.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json()).toEqual({ deleted: true, jobId: createdJob.id });

    const recreateRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/jobs',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        siteId: site.id,
        jobTypeId,
        scheduledDate: '2026-12-21',
        scheduledStartTime: '09:30',
        employeeUserIds: [emp.userId],
      },
    });
    expect(recreateRes.statusCode).toBe(201);
  });
});
