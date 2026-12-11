import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import {
  createAuthRepo,
  createDb,
  createDbPool,
  createExecutionRepo,
  createJobRepo,
  createMasterDataRepo,
  createRetentionRepo,
  createSyncRepo,
  createTemplateRepo,
  createTranslationRepo,
  resetTestSchema,
  runMigrations,
  type ChecklistDb,
} from './index.js';

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const rootEnv = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '.env');
  if (fs.existsSync(rootEnv)) {
    const content = fs.readFileSync(rootEnv, 'utf8');
    const match = content.match(/^DATABASE_URL=(.+)$/m);
    if (match?.[1]) return match[1].trim().replace(/^['"]|['"]$/g, '');
  }
  throw new Error('DATABASE_URL not found in environment or root .env');
}

const TEST_SCHEMA = process.env.TEST_DATABASE_SCHEMA || 'checklist_test';

describe('@checklist/db PostgreSQL integration', () => {
  let pool: Pool;
  let db: ChecklistDb;

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadDatabaseUrl(), schema: TEST_SCHEMA });
    await resetTestSchema(pool, TEST_SCHEMA);
    const first = await runMigrations(pool, TEST_SCHEMA);
    expect(first.applied).toContain('0001_initial.sql');
    expect(first.applied).toContain('0002_names_jobtypes_defaults.sql');
    const second = await runMigrations(pool, TEST_SCHEMA);
    expect(second.applied).toEqual([]);
    expect(second.skipped).toContain('0001_initial.sql');
    expect(second.skipped).toContain('0002_names_jobtypes_defaults.sql');
    db = createDb(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('enforces tenant isolation across users, customers, and sites (1:N)', async () => {
    const auth = createAuthRepo(db);
    const master = createMasterDataRepo(db);

    const tenantA = await auth.createTenant({ slug: 'tenant-a', name: 'Tenant A' });
    const tenantB = await auth.createTenant({ slug: 'tenant-b', name: 'Tenant B' });

    const custA = await master.createCustomer(tenantA.id, { name: 'Nordic Office AB' });
    await master.createCustomer(tenantB.id, { name: 'Other Corp' });
    const site1 = await master.createSite(tenantA.id, {
      customerId: custA.id,
      name: 'HQ Floor 1',
      address: 'Kungsgatan 1',
    });
    const site2 = await master.createSite(tenantA.id, {
      customerId: custA.id,
      name: 'HQ Floor 2',
      address: 'Kungsgatan 1',
    });

    expect(await master.listCustomers(tenantA.id)).toHaveLength(1);
    expect(await master.findCustomerById(tenantB.id, custA.id)).toBeNull();
    const sitesForA = await master.listSitesByCustomer(tenantA.id, custA.id);
    expect(sitesForA.map((s) => s.id).sort()).toEqual([site1.id, site2.id].sort());
    expect(await master.listSitesByCustomer(tenantB.id, custA.id)).toEqual([]);
  });

  it('supports templates, site overrides, JIT snapshots, execution audit, notes, and photos', async () => {
    const auth = createAuthRepo(db);
    const master = createMasterDataRepo(db);
    const templates = createTemplateRepo(db);
    const jobRepo = createJobRepo(db);
    const exec = createExecutionRepo(db);

    const tenant = await auth.createTenant({ slug: 'ops-tenant', name: 'Ops Tenant' });
    const emp = await auth.createUser(tenant.id, {
      username: 'maria',
      displayName: 'Maria Lopez',
      givenName: 'Maria',
      familyName: 'Lopez',
      role: 'employee',
      preferredLanguage: 'es',
    });
    expect(emp.givenName).toBe('Maria');
    expect(emp.familyName).toBe('Lopez');
    const jobType = await master.createJobType(tenant.id, {
      code: 'OFFICE',
      name: 'Office Cleaning',
      sourceLanguage: 'sv',
    });
    expect((await master.findJobTypeByCode(tenant.id, 'OFFICE'))?.sourceLanguage).toBe('sv');
    const cust = await master.createCustomer(tenant.id, {
      name: 'Anna Berg',
      givenName: 'Anna',
      familyName: 'Berg',
      defaultJobTypeId: jobType.id,
      defaultRequiresSignoff: true,
    });
    expect(cust.givenName).toBe('Anna');
    expect(cust.familyName).toBe('Berg');
    expect(cust.defaultJobTypeId).toBe(jobType.id);
    const custUser = await auth.createUser(tenant.id, {
      username: 'client1',
      displayName: 'Client User',
      role: 'customer',
      customerId: cust.id,
    });
    const site = await master.createSite(tenant.id, {
      customerId: cust.id,
      name: 'Main Office',
      address: 'Storgatan 5',
      defaultJobTypeId: jobType.id,
    });
    expect(site.defaultJobTypeId).toBe(jobType.id);
    const tpl = await templates.upsertTemplate(tenant.id, {
      jobTypeId: jobType.id,
      name: 'Office Standard',
    });
    expect((await templates.findTemplateByJobTypeId(tenant.id, jobType.id))?.id).toBe(tpl.id);
    const replaced = await templates.replaceTemplateItems(tenant.id, tpl.id, [
      { itemKey: 'vacuum', sourceLanguage: 'sv', sourceText: 'Dammsug golv', sortOrder: 1 },
    ]);
    expect(replaced).toHaveLength(1);
    const baseItem = replaced[0]!;
    await templates.createSiteOverride(tenant.id, {
      siteId: site.id,
      templateId: tpl.id,
      overrideType: 'add',
      sourceLanguage: 'es',
      sourceText: 'Limpiar cafetera',
      sortOrder: 2,
      cadenceInterval: 2,
      cadenceOffset: 0,
    });
    const overrides = await templates.listSiteOverrides(tenant.id, site.id, tpl.id);
    expect(overrides).toHaveLength(1);
    expect(overrides[0]?.cadenceInterval).toBe(2);

    const job = await jobRepo.createJob(tenant.id, {
      siteId: site.id,
      jobTypeId: jobType.id,
      scheduledDate: '2026-06-15',
      requiresSignoff: true,
    });
    await jobRepo.assignEmployees(tenant.id, job.id, [emp.id]);
    expect(await jobRepo.isEmployeeAssigned(tenant.id, job.id, emp.id)).toBe(true);

    const snapshot = await jobRepo.createChecklistSnapshot(tenant.id, job.id, [
      { itemKey: baseItem.itemKey, sourceLanguage: 'sv', sourceText: baseItem.sourceText, sortOrder: 1 },
    ]);
    const item = snapshot[0]!;
    const toggled = await exec.toggleChecklistItem(tenant.id, {
      jobId: job.id,
      itemId: item.id,
      actorUserId: emp.id,
      isCompleted: true,
    });
    expect(toggled?.item.isCompleted).toBe(true);
    expect(toggled?.item.version).toBe(2);
    expect(await exec.listItemEvents(tenant.id, job.id)).toHaveLength(1);

    const entry = await exec.startTimeEntry(tenant.id, {
      jobId: job.id,
      employeeUserId: emp.id,
      metadata: { source: 'manual_mobile', location: { latitude: 59.33, longitude: 18.06 } },
    });
    const stopped = await exec.stopTimeEntry(tenant.id, entry.id, {
      metadata: { source: 'manual_mobile' },
    });
    expect(stopped?.stoppedAt).toBeInstanceOf(Date);

    await exec.addJobNote(tenant.id, {
      jobId: job.id,
      jobChecklistItemId: item.id,
      authorUserId: emp.id,
      sourceLanguage: 'es',
      originalText: 'Falta jabón',
    });
    await exec.addJobPhoto(tenant.id, {
      jobId: job.id,
      uploadedByUserId: emp.id,
      storageKey: `${tenant.id}/2026/06/test.jpg`,
      sizeBytes: 12345,
      sha256: 'abc123',
    });
    expect(await exec.listJobNotes(tenant.id, job.id)).toHaveLength(1);
    expect(await exec.listJobPhotos(tenant.id, job.id)).toHaveLength(1);

    const signed = await jobRepo.recordCustomerSignoff(tenant.id, job.id, custUser.id);
    expect(signed?.status).toBe('completed');
    expect(signed?.signedOffByUserId).toBe(custUser.id);
  });

  it('upserts translation cache entries and executes 23m/24m/+2y retention transitions', async () => {
    const auth = createAuthRepo(db);
    const master = createMasterDataRepo(db);
    const translations = createTranslationRepo(db);
    const retention = createRetentionRepo(db);
    const sync = createSyncRepo(db);

    const tenant = await auth.createTenant({ slug: 'ret-tenant', name: 'Retention Tenant' });
    await translations.upsertTranslation(tenant.id, {
      contextType: 'checklist_item',
      sourceLanguage: 'sv',
      targetLanguage: 'es',
      sourceTextSha256: 'sha256-vacuum',
      sourceText: 'Dammsug golv',
      translatedText: 'Aspirar el suelo',
      modelName: 'Qwen4-35B',
    });
    await translations.upsertTranslation(tenant.id, {
      contextType: 'checklist_item',
      sourceLanguage: 'sv',
      targetLanguage: 'es',
      sourceTextSha256: 'sha256-vacuum',
      sourceText: 'Dammsug golv',
      translatedText: 'Aspirar los suelos',
      modelName: 'Qwen4-35B-v2',
    });
    const cached = await translations.lookupBatch(tenant.id, 'checklist_item', 'es', [
      { sourceLanguage: 'sv', sourceTextSha256: 'sha256-vacuum' },
    ]);
    expect(cached).toHaveLength(1);
    expect(cached[0]?.translatedText).toBe('Aspirar los suelos');

    const oldDate = new Date('2024-01-01T00:00:00Z');
    const cust = await master.createCustomer(tenant.id, { name: 'Dormant Client' });
    await master.updateCustomer(tenant.id, cust.id, { lastSessionAt: oldDate });

    const warnCutoff = new Date('2024-02-01T00:00:00Z');
    const dueWarn = await retention.findCustomersDueForWarning(tenant.id, warnCutoff);
    expect(dueWarn.map((c) => c.id)).toContain(cust.id);
    await retention.markCustomerWarned(tenant.id, cust.id, new Date('2025-12-01T00:00:00Z'));
    await retention.createNotification(tenant.id, {
      recipientRole: 'ops_lead',
      kind: 'customer_inactivity_warning',
      title: 'Customer inactive 23 months',
      body: 'Dormant Client will become inactive in 1 month.',
      entityType: 'customer',
      entityId: cust.id,
    });
    expect(await retention.listNotifications(tenant.id, 'ops_lead')).toHaveLength(1);

    const inactivatedAt = new Date('2026-01-01T00:00:00Z');
    const purgeAfterAt = new Date('2028-01-01T00:00:00Z');
    await retention.markCustomerInactive(tenant.id, cust.id, inactivatedAt, purgeAfterAt);
    const duePurge = await retention.findCustomersDueForPurge(
      tenant.id,
      new Date('2028-01-02T00:00:00Z'),
    );
    expect(duePurge.map((c) => c.id)).toContain(cust.id);
    const purged = await retention.purgeCustomerData(
      tenant.id,
      cust.id,
      new Date('2028-01-02T00:00:00Z'),
    );
    expect(purged?.status).toBe('purged');

    const run = await sync.startSyncRun(tenant.id, { externalSource: 'hems_econ', dryRun: true });
    const finished = await sync.finishSyncRun(tenant.id, run.id, {
      status: 'succeeded',
      summary: { customers: 10 },
    });
    expect(finished?.status).toBe('succeeded');
  });
});
