import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import { InMemoryStorageProvider } from '@checklist/storage';
import { buildServer, type BuiltServer } from './server.js';
import {
  buildMultipartJpeg,
  loadTestDatabaseUrl,
  MockTranslationProvider,
  MutableClock,
  seedTenantAndLogin,
  setupOpsScenario,
  TEST_SCHEMA,
} from './test-helpers.js';

describe('@checklist/api PostgreSQL integration', () => {
  let pool: Pool;
  let server: BuiltServer;
  let clock: MutableClock;
  let llm: MockTranslationProvider;
  let storage: InMemoryStorageProvider;

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: TEST_SCHEMA });
    await resetTestSchema(pool, TEST_SCHEMA);
    await runMigrations(pool, TEST_SCHEMA);

    clock = new MutableClock('2026-01-15T08:00:00.000Z');
    llm = new MockTranslationProvider();
    storage = new InMemoryStorageProvider();
    server = await buildServer({
      pool,
      clock,
      translationProvider: llm,
      storageProvider: storage,
      logger: false,
    });
  });

  afterAll(async () => {
    await server.close();
    await pool.end();
  });

  it('1. serves public health/ready/openapi and fails closed (401/403) across protected routes', async () => {
    expect((await server.app.inject({ method: 'GET', url: '/health' })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'GET', url: '/ready' })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'GET', url: '/openapi.json' })).statusCode).toBe(200);

    for (const url of ['/api/v1/auth/me', '/api/v1/customers', '/api/v1/jobs', '/api/v1/my-jobs/today']) {
      const res = await server.app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(401);
    }

    const adminA = await seedTenantAndLogin(server, 'sec-a', 'sec_ol_a', 'ops_lead');
    const empA = await seedTenantAndLogin(server, 'sec-a', 'sec_emp_a', 'employee');
    const adminB = await seedTenantAndLogin(server, 'sec-b', 'sec_ol_b', 'ops_lead');

    // Wrong role: employee cannot access admin/master-data endpoints
    const empCreateCust = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${empA.accessToken}` },
      payload: { name: 'Forbidden Co' },
    });
    expect(empCreateCust.statusCode).toBe(403);

    // Cross-tenant isolation: tenant B cannot read tenant A customer
    const custRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${adminA.accessToken}` },
      payload: { name: 'Tenant A Corp', defaultSiteName: 'HQ' },
    });
    expect(custRes.statusCode).toBe(201);
    const { customer } = custRes.json() as { customer: { id: string } };

    const crossTenant = await server.app.inject({
      method: 'GET',
      url: `/api/v1/customers/${customer.id}`,
      headers: { authorization: `Bearer ${adminB.accessToken}` },
    });
    expect(crossTenant.statusCode).toBe(404);
  });

  it('2. supports oral OTP invite -> activate -> login -> refresh rotation', async () => {
    const ol = await seedTenantAndLogin(server, 'otp-tenant', 'otp_ol', 'ops_lead');

    const inviteRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: { username: 'maria_emp', displayName: 'Maria', role: 'employee', preferredLanguage: 'es' },
    });
    expect(inviteRes.statusCode).toBe(201);
    const { otp } = inviteRes.json() as { otp: string };
    expect(otp).toHaveLength(8);

    const actRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/activate',
      headers: { 'x-tenant-slug': 'otp-tenant' },
      payload: { username: 'maria_emp', otp, newPassword: 'MyNewPassword99!' },
    });
    expect(actRes.statusCode).toBe(200);
    const actBody = actRes.json() as { accessToken: string; refreshToken: string; user: { username: string } };
    expect(actBody.user.username).toBe('maria_emp');

    // Reusing OTP must fail
    const reuseRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/activate',
      headers: { 'x-tenant-slug': 'otp-tenant' },
      payload: { username: 'maria_emp', otp, newPassword: 'AnotherPassword99!' },
    });
    expect(reuseRes.statusCode).toBe(401);

    // Login + refresh rotation
    const loginRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'x-tenant-slug': 'otp-tenant' },
      payload: { username: 'maria_emp', password: 'MyNewPassword99!' },
    });
    expect(loginRes.statusCode).toBe(200);
    const { refreshToken } = loginRes.json() as { refreshToken: string };

    const refRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken },
    });
    expect(refRes.statusCode).toBe(200);

    // Old refresh token is now revoked
    const oldRefRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken },
    });
    expect(oldRefRes.statusCode).toBe(401);
  });

  it('3 & 4. runs multi-site JIT overrides, LLM cache/degradation, multi-emp execution, photos, time GPS, signoff', async () => {
    const { ol, emp1, emp2, empUnassigned, custUser, otherCustUser, job } =
      await setupOpsScenario(server);

    // Ownership checks: unassigned employee & other customer rejected with 403
    expect((await server.app.inject({ method: 'GET', url: `/api/v1/jobs/${job.id}`, headers: { authorization: `Bearer ${empUnassigned.accessToken}` } })).statusCode).toBe(403);
    expect((await server.app.inject({ method: 'GET', url: `/api/v1/jobs/${job.id}`, headers: { authorization: `Bearer ${otherCustUser.accessToken}` } })).statusCode).toBe(403);

    // JIT snapshot + batched LLM call for es
    llm.calls = 0;
    const today1 = await server.app.inject({
      method: 'GET',
      url: '/api/v1/my-jobs/today?lang=es',
      headers: { authorization: `Bearer ${emp1.accessToken}` },
    });
    expect(today1.statusCode).toBe(200);
    const todayBody = today1.json() as { jobs: Array<{ items: Array<{ id: string; itemKey: string; translatedText: string; translated: boolean }> }> };
    expect(todayBody.jobs[0]!.items).toHaveLength(2); // desk + coffee (trash subtracted)
    expect(todayBody.jobs[0]!.items[0]!.translatedText).toBe('[es] Torka skrivbord');
    expect(llm.calls).toBe(1);

    // Cache hit: second call makes 0 LLM calls
    await server.app.inject({ method: 'GET', url: '/api/v1/my-jobs/today?lang=es', headers: { authorization: `Bearer ${emp2.accessToken}` } });
    expect(llm.calls).toBe(1);

    // Graceful degradation on LLM outage for uncached target language (en)
    llm.shouldFail = true;
    const degradedRes = await server.app.inject({
      method: 'GET',
      url: `/api/v1/jobs/${job.id}?lang=en`,
      headers: { authorization: `Bearer ${custUser.accessToken}` },
    });
    expect(degradedRes.statusCode).toBe(200);
    const degradedItem = (degradedRes.json() as { job: { items: Array<{ translated: boolean; translatedText: string; sourceText: string }> } }).job.items[0]!;
    expect(degradedItem.translated).toBe(false);
    expect(degradedItem.translatedText).toBe(degradedItem.sourceText);
    llm.shouldFail = false;

    // Multi-employee toggle (complete by emp1, uncomplete by emp2) + audit
    const itemId = todayBody.jobs[0]!.items[0]!.id;
    await server.app.inject({ method: 'PATCH', url: `/api/v1/jobs/${job.id}/items/${itemId}`, headers: { authorization: `Bearer ${emp1.accessToken}` }, payload: { isCompleted: true } });
    await server.app.inject({ method: 'PATCH', url: `/api/v1/jobs/${job.id}/items/${itemId}`, headers: { authorization: `Bearer ${emp2.accessToken}` }, payload: { isCompleted: false } });
    const events = await server.ctx.repos.execution.listItemEvents(ol.tenantId, job.id);
    expect(events.map((e) => e.action)).toEqual(['completed', 'uncompleted']);

    // Note translation + immutable JPEG photo upload (no DELETE route)
    const noteRes = await server.app.inject({
      method: 'POST',
      url: `/api/v1/jobs/${job.id}/notes?lang=en`,
      headers: { authorization: `Bearer ${emp1.accessToken}` },
      payload: { sourceLanguage: 'es', originalText: 'Falta jabón' },
    });
    expect(noteRes.statusCode).toBe(201);
    expect((noteRes.json() as { note: { translatedText: string } }).note.translatedText).toBe('[en] Falta jabón');

    const mp = buildMultipartJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]));
    const photoRes = await server.app.inject({
      method: 'POST',
      url: `/api/v1/jobs/${job.id}/photos`,
      headers: { authorization: `Bearer ${emp1.accessToken}`, 'content-type': mp.contentType },
      payload: mp.payload,
    });
    expect(photoRes.statusCode).toBe(201);
    const { photo } = photoRes.json() as { photo: { id: string } };
    expect((await server.app.inject({ method: 'GET', url: `/api/v1/jobs/${job.id}/photos/${photo.id}`, headers: { authorization: `Bearer ${custUser.accessToken}` } })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'DELETE', url: `/api/v1/jobs/${job.id}/photos/${photo.id}`, headers: { authorization: `Bearer ${emp1.accessToken}` } })).statusCode).toBe(404);

    // Time tracking Start/Stop with GPS metadata
    const startTime = await server.app.inject({
      method: 'POST',
      url: `/api/v1/jobs/${job.id}/time`,
      headers: { authorization: `Bearer ${emp1.accessToken}` },
      payload: { action: 'start', metadata: { source: 'gps_geofence', location: { latitude: 59.33, longitude: 18.06, accuracyMeters: 12 } } },
    });
    expect(startTime.statusCode).toBe(201);
    const stopTime = await server.app.inject({
      method: 'POST',
      url: `/api/v1/jobs/${job.id}/time`,
      headers: { authorization: `Bearer ${emp1.accessToken}` },
      payload: { action: 'stop', metadata: { source: 'manual_mobile' } },
    });
    expect(stopTime.statusCode).toBe(200);
    expect((stopTime.json() as { timeEntry: { startMetadata: { location?: { latitude: number } } } }).timeEntry.startMetadata.location?.latitude).toBe(59.33);

    // Customer signoff
    const signRes = await server.app.inject({
      method: 'POST',
      url: `/api/v1/jobs/${job.id}/signoff`,
      headers: { authorization: `Bearer ${custUser.accessToken}` },
      payload: { comment: 'Looks great' },
    });
    expect(signRes.statusCode).toBe(200);
    expect((signRes.json() as { job: { status: string } }).job.status).toBe('completed');
  });

  it('5. executes 23m warning -> 24m auto-inactivation -> +2y purge deleting stored photos', async () => {
    clock.set('2026-01-01T00:00:00.000Z');
    const ol = await seedTenantAndLogin(server, 'ret-tenant', 'ret_ol', 'ops_lead');
    const emp = await seedTenantAndLogin(server, 'ret-tenant', 'ret_emp', 'employee');

    const cust = await server.ctx.repos.master.createCustomer(ol.tenantId, { name: 'Dormant Co' });
    const site = await server.ctx.repos.master.createSite(ol.tenantId, { customerId: cust.id, name: 'Main' });
    const jt = await server.ctx.repos.master.createJobType(ol.tenantId, { code: 'RET', name: 'Retention Test' });
    const { job } = await server.ctx.jobService.createJob(ol.tenantId, {
      siteId: site.id,
      jobTypeId: jt.id,
      scheduledDate: '2026-01-01',
      employeeUserIds: [emp.userId],
    });
    const stored = await storage.put(ol.tenantId, `jobs/${job.id}`, Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg');
    await server.ctx.repos.execution.addJobPhoto(ol.tenantId, {
      jobId: job.id,
      uploadedByUserId: emp.userId,
      storageKey: stored.storageKey,
      sizeBytes: stored.sizeBytes,
      sha256: stored.sha256,
    });

    const freshToken = () =>
      server.ctx.tokens.signAccessToken({ userId: ol.userId, tenantId: ol.tenantId, role: 'ops_lead', username: 'ret_ol', customerId: null });

    // +23 months -> warning + O-L notification
    clock.set('2027-12-02T00:00:00.000Z');
    const warnRes = await server.app.inject({ method: 'POST', url: '/api/v1/retention/run', headers: { authorization: `Bearer ${freshToken()}` }, payload: { dryRun: false } });
    expect(warnRes.statusCode).toBe(200);
    expect((warnRes.json() as { summary: { warnedCustomerIds: string[] } }).summary.warnedCustomerIds).toContain(cust.id);
    const notifRes = await server.app.inject({ method: 'GET', url: '/api/v1/notifications', headers: { authorization: `Bearer ${freshToken()}` } });
    expect((notifRes.json() as { notifications: Array<{ kind: string }> }).notifications[0]!.kind).toBe('customer_inactivity_warning');

    // +24 months -> auto-inactivation
    clock.set('2028-01-02T00:00:00.000Z');
    const inactRes = await server.app.inject({ method: 'POST', url: '/api/v1/retention/run', headers: { authorization: `Bearer ${freshToken()}` }, payload: { dryRun: false } });
    expect(inactRes.statusCode).toBe(200);
    expect((inactRes.json() as { summary: { inactivatedCustomerIds: string[] } }).summary.inactivatedCustomerIds).toContain(cust.id);

    // +2 years after inactivation -> purge & delete photo from storage
    clock.set('2030-01-03T00:00:00.000Z');
    const purgeRes = await server.app.inject({ method: 'POST', url: '/api/v1/retention/run', headers: { authorization: `Bearer ${freshToken()}` }, payload: { dryRun: false } });
    expect(purgeRes.statusCode).toBe(200);
    const purgeSummary = (purgeRes.json() as { summary: { purgedCustomerIds: string[]; deletedPhotoCount: number } }).summary;
    expect(purgeSummary.purgedCustomerIds).toContain(cust.id);
    expect(purgeSummary.deletedPhotoCount).toBe(1);
    expect(await storage.exists(stored.storageKey)).toBe(false);
  });
});
