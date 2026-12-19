import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import { InMemoryStorageProvider } from '@checklist/storage';
import { buildServer, type BuiltServer } from './server.js';
import {
  loadTestDatabaseUrl,
  MockTranslationProvider,
  MutableClock,
  seedTenantAndLogin,
} from './test-helpers.js';

const ENH_SCHEMA = 'checklist_enh_test';

describe('@checklist/api V1 enhancements integration', () => {
  let pool: Pool;
  let server: BuiltServer;
  let llm: MockTranslationProvider;

  const authed = (
    token: string,
    method: 'GET' | 'POST' | 'PATCH',
    url: string,
    payload?: Record<string, unknown>,
  ) =>
    server.app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${token}` },
      ...(payload ? { payload } : {}),
    });

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: ENH_SCHEMA });
    await resetTestSchema(pool, ENH_SCHEMA);
    await runMigrations(pool, ENH_SCHEMA);

    llm = new MockTranslationProvider();
    server = await buildServer({
      pool,
      clock: new MutableClock('2026-02-01T08:00:00.000Z'),
      translationProvider: llm,
      storageProvider: new InMemoryStorageProvider(),
      logger: false,
    });
  });

  afterAll(async () => {
    await server.close();
    await pool.end();
  });

  it('1. translates job types via TranslationOrchestrator, caches them, and degrades gracefully', async () => {
    const ol = await seedTenantAndLogin(server, 'jt-tenant', 'jt_ol', 'ops_lead');

    const createRes = await authed(ol.accessToken, 'POST', '/api/v1/job-types', {
      code: 'HEM_STAD',
      name: 'Hemstädning',
    });
    expect(createRes.statusCode).toBe(201);
    expect((createRes.json() as { jobType: { sourceLanguage: string } }).jobType.sourceLanguage).toBe('sv');

    llm.calls = 0;
    const first = await authed(ol.accessToken, 'GET', '/api/v1/job-types?lang=en');
    expect(first.statusCode).toBe(200);
    const firstBody = first.json() as {
      viewerLanguage: string;
      jobTypes: Array<{ name: string; sourceLanguage: string; translatedName: string; translated: boolean }>;
    };
    expect(firstBody.viewerLanguage).toBe('en');
    expect(firstBody.jobTypes[0]).toMatchObject({
      name: 'Hemstädning',
      sourceLanguage: 'sv',
      translatedName: '[en] Hemstädning',
      translated: true,
    });
    expect(llm.calls).toBe(1);

    // Second call hits PG translation_cache
    expect((await authed(ol.accessToken, 'GET', '/api/v1/job-types?lang=en')).statusCode).toBe(200);
    expect(llm.calls).toBe(1);

    // Graceful degradation on LLM outage for uncached locale
    llm.shouldFail = true;
    const degraded = await authed(ol.accessToken, 'GET', '/api/v1/job-types?lang=es');
    llm.shouldFail = false;
    expect(degraded.statusCode).toBe(200);
    expect(
      (degraded.json() as { jobTypes: Array<{ translatedName: string; translated: boolean }> }).jobTypes[0],
    ).toMatchObject({ translatedName: 'Hemstädning', translated: false });
  });

  it('2. stores and returns givenName/familyName on employees, auth/me, and customers', async () => {
    const ol = await seedTenantAndLogin(server, 'names-tenant', 'names_ol', 'ops_lead');

    const inviteRes = await authed(ol.accessToken, 'POST', '/api/v1/auth/invite', {
      username: 'anna_emp',
      displayName: 'Anna Lindqvist',
      givenName: 'Anna',
      familyName: 'Lindqvist',
      role: 'employee',
    });
    expect(inviteRes.statusCode).toBe(201);
    const { otp } = inviteRes.json() as { otp: string };

    const actRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/activate',
      headers: { 'x-tenant-slug': 'names-tenant' },
      payload: { username: 'anna_emp', otp, newPassword: 'Password123!' },
    });
    expect(actRes.statusCode).toBe(200);
    const actBody = actRes.json() as {
      accessToken: string;
      user: { givenName: string | null; familyName: string | null };
    };
    expect(actBody.user).toMatchObject({ givenName: 'Anna', familyName: 'Lindqvist' });

    const meRes = await authed(actBody.accessToken, 'GET', '/api/v1/auth/me');
    expect(meRes.statusCode).toBe(200);
    expect((meRes.json() as { user: Record<string, unknown> }).user).toMatchObject({
      givenName: 'Anna',
      familyName: 'Lindqvist',
    });

    const empRes = await authed(ol.accessToken, 'GET', '/api/v1/employees');
    expect(empRes.statusCode).toBe(200);
    const { employees } = empRes.json() as { employees: Array<Record<string, unknown>> };
    expect(employees).toHaveLength(1);
    expect(employees[0]).toMatchObject({
      username: 'anna_emp',
      givenName: 'Anna',
      familyName: 'Lindqvist',
    });

    const custRes = await authed(ol.accessToken, 'POST', '/api/v1/customers', {
      name: 'Erik Svensson',
      givenName: 'Erik',
      familyName: 'Svensson',
    });
    expect(custRes.statusCode).toBe(201);
    const listCust = await authed(ol.accessToken, 'GET', '/api/v1/customers');
    expect(listCust.statusCode).toBe(200);
    expect((listCust.json() as { customers: Array<Record<string, unknown>> }).customers[0]).toMatchObject({
      givenName: 'Erik',
      familyName: 'Svensson',
    });
  });

  it('3. resolves defaultJobTypeId from site/customer and allows per-job override', async () => {
    const ol = await seedTenantAndLogin(server, 'def-tenant', 'def_ol', 'ops_lead');
    const emp = await seedTenantAndLogin(server, 'def-tenant', 'def_emp', 'employee');

    const jt1 = ((await authed(ol.accessToken, 'POST', '/api/v1/job-types', { code: 'STD', name: 'Standard' })).json() as {
      jobType: { id: string };
    }).jobType;
    const jt2 = ((await authed(ol.accessToken, 'POST', '/api/v1/job-types', { code: 'DEEP', name: 'Deep Clean' })).json() as {
      jobType: { id: string };
    }).jobType;

    const cRes = await authed(ol.accessToken, 'POST', '/api/v1/customers', {
      name: 'Default Co',
      defaultSiteName: 'HQ',
    });
    const { customer, site } = cRes.json() as { customer: { id: string }; site: { id: string } };

    // Neither site nor customer has defaultJobTypeId -> 400
    const missingRes = await authed(ol.accessToken, 'POST', '/api/v1/jobs', {
      siteId: site.id,
      scheduledDate: '2026-02-02',
      employeeUserIds: [emp.userId],
    });
    expect(missingRes.statusCode).toBe(400);

    // Set customer defaultJobTypeId -> omitting jobTypeId uses customer default
    await authed(ol.accessToken, 'PATCH', `/api/v1/customers/${customer.id}`, { defaultJobTypeId: jt1.id });
    const fromCust = await authed(ol.accessToken, 'POST', '/api/v1/jobs', {
      siteId: site.id,
      scheduledDate: '2026-02-03',
      employeeUserIds: [emp.userId],
    });
    expect(fromCust.statusCode).toBe(201);
    expect((fromCust.json() as { job: { jobTypeId: string } }).job.jobTypeId).toBe(jt1.id);

    // Explicit jobTypeId overrides customer default
    const override = await authed(ol.accessToken, 'POST', '/api/v1/jobs', {
      siteId: site.id,
      jobTypeId: jt2.id,
      scheduledDate: '2026-02-04',
      employeeUserIds: [emp.userId],
    });
    expect(override.statusCode).toBe(201);
    expect((override.json() as { job: { jobTypeId: string } }).job.jobTypeId).toBe(jt2.id);
  });

  it('4. imports templates via POST /api/v1/templates/import (dryRun + create + replace)', async () => {
    const ol = await seedTenantAndLogin(server, 'imp-tenant', 'imp_ol', 'ops_lead');
    await authed(ol.accessToken, 'POST', '/api/v1/job-types', { code: 'WINDOW', name: 'Fönsterputs' });

    const basePayload = {
      version: 1,
      jobTypeCode: 'WINDOW',
      templateName: 'Window Checklist',
      defaultSourceLanguage: 'sv',
      items: [
        { itemKey: 'glass', sourceLanguage: 'sv', sourceText: 'Putsa glas', sortOrder: 1 },
        { itemKey: 'frame', sourceLanguage: 'sv', sourceText: 'Torka karmar', sortOrder: 2 },
      ],
    };

    const dryCreate = await authed(ol.accessToken, 'POST', '/api/v1/templates/import', {
      payload: basePayload,
      dryRun: true,
    });
    expect(dryCreate.statusCode).toBe(200);
    expect(dryCreate.json()).toMatchObject({ dryRun: true, action: 'create', itemCount: 2 });

    const liveCreate = await authed(ol.accessToken, 'POST', '/api/v1/templates/import', {
      payload: basePayload,
      dryRun: false,
    });
    expect(liveCreate.statusCode).toBe(201);
    expect(liveCreate.json()).toMatchObject({ dryRun: false, action: 'create' });

    const liveReplace = await authed(ol.accessToken, 'POST', '/api/v1/templates/import', {
      payload: {
        ...basePayload,
        templateName: 'Window Checklist v2',
        items: [{ itemKey: 'glass_v2', sourceLanguage: 'sv', sourceText: 'Putsa alla rutor', sortOrder: 1 }],
      },
      dryRun: false,
    });
    expect(liveReplace.statusCode).toBe(200);
    const replaced = liveReplace.json() as {
      action: string;
      template: { name: string };
      items: Array<{ itemKey: string }>;
    };
    expect(replaced.action).toBe('update');
    expect(replaced.template.name).toBe('Window Checklist v2');
    expect(replaced.items).toHaveLength(1);
    expect(replaced.items[0]!.itemKey).toBe('glass_v2');
  });

  it('5. persists optional dwellingType on POST and PATCH /api/v1/sites', async () => {
    const ol = await seedTenantAndLogin(server, 'dwell-tenant', 'dwell_ol', 'ops_lead');
    const cRes = await authed(ol.accessToken, 'POST', '/api/v1/customers', {
      name: 'Villa Owner',
      defaultSiteName: 'Main Home',
    });
    const { customer } = cRes.json() as { customer: { id: string } };

    const createSite = await authed(ol.accessToken, 'POST', '/api/v1/sites', {
      customerId: customer.id,
      name: 'Summer Cottage',
      dwellingType: 'cabin',
    });
    expect(createSite.statusCode).toBe(201);
    const created = (createSite.json() as { site: { id: string; dwellingType: string | null } }).site;
    expect(created.dwellingType).toBe('cabin');

    const patchSite = await authed(ol.accessToken, 'PATCH', `/api/v1/sites/${created.id}`, {
      dwellingType: 'villa',
    });
    expect(patchSite.statusCode).toBe(200);
    expect((patchSite.json() as { site: { dwellingType: string | null } }).site.dwellingType).toBe('villa');

    const clearSite = await authed(ol.accessToken, 'PATCH', `/api/v1/sites/${created.id}`, {
      dwellingType: null,
    });
    expect(clearSite.statusCode).toBe(200);
    expect((clearSite.json() as { site: { dwellingType: string | null } }).site.dwellingType).toBeNull();
  });
});
