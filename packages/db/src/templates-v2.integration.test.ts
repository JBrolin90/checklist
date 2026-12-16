import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import {
  createAuthRepo,
  createDb,
  createDbPool,
  createJobRepo,
  createMasterDataRepo,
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

const TPL_SCHEMA = 'checklist_tpl_test';

describe('@checklist/db templates v2 & migration 0004 integration', () => {
  let pool: Pool;
  let db: ChecklistDb;

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadDatabaseUrl(), schema: TPL_SCHEMA });
    await resetTestSchema(pool, TPL_SCHEMA);
    const res = await runMigrations(pool, TPL_SCHEMA);
    expect(res.applied).toContain('0004_templates_sections_base_checklists.sql');
    db = createDb(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('supports many-to-many template<->job_type links, exclusive defaults, sections, and base templates', async () => {
    const auth = createAuthRepo(db);
    const master = createMasterDataRepo(db);
    const templates = createTemplateRepo(db);
    const jobRepo = createJobRepo(db);
    const translations = createTranslationRepo(db);

    const tenant = await auth.createTenant({ slug: 'tpl-v2-tenant', name: 'Tpl V2' });
    const jtHome = await master.createJobType(tenant.id, { code: 'HOME', name: 'Hemstädning' });
    const jtDeep = await master.createJobType(tenant.id, { code: 'DEEP', name: 'Storstädning' });

    // Create template A linked to both HOME (default) and DEEP (non-default)
    const tplA = await templates.createTemplate(tenant.id, {
      name: 'Standard Base',
      description: 'Reusable across home and deep clean',
      defaultSourceLanguage: 'sv',
      jobTypeLinks: [
        { jobTypeId: jtHome.id, isDefault: true },
        { jobTypeId: jtDeep.id, isDefault: false },
      ],
    });
    expect(tplA.jobTypeId).toBe(jtHome.id);

    const linksA = await templates.listTemplateJobTypes(tenant.id, tplA.id);
    expect(linksA).toHaveLength(2);
    expect((await templates.findDefaultTemplateByJobType(tenant.id, jtHome.id))?.id).toBe(tplA.id);
    expect(await templates.findDefaultTemplateByJobType(tenant.id, jtDeep.id)).toBeNull();
    expect((await templates.findTemplateByJobType(tenant.id, jtDeep.id))?.id).toBe(tplA.id);

    // Create template B as new default for HOME — must replace tplA's default cleanly
    const tplB = await templates.createTemplate(tenant.id, {
      name: 'Premium Home',
      jobTypeLinks: [{ jobTypeId: jtHome.id, isDefault: true }],
    });
    expect((await templates.findDefaultTemplateByJobType(tenant.id, jtHome.id))?.id).toBe(tplB.id);

    const updatedLinksA = await templates.listTemplateJobTypes(tenant.id, tplA.id);
    expect(updatedLinksA.find((l) => l.jobTypeId === jtHome.id)?.isDefault).toBe(false);

    // Standalone template with 0 job types
    const standalone = await templates.createTemplate(tenant.id, { name: 'Custom Only' });
    expect(standalone.jobTypeId).toBeNull();

    // Section names on template items, site overrides, and snapshots
    const items = await templates.replaceTemplateItems(tenant.id, tplA.id, [
      { itemKey: 'kok_diskho', sectionName: 'Kök', sourceLanguage: 'sv', sourceText: 'Rengör diskho', sortOrder: 10 },
    ]);
    expect(items[0]?.sectionName).toBe('Kök');

    const cust = await master.createCustomer(tenant.id, {
      name: 'Lisa Larsson',
      defaultJobTypeId: jtHome.id,
      baseTemplateId: tplB.id,
    });
    expect(cust.baseTemplateId).toBe(tplB.id);

    const site = await master.createSite(tenant.id, {
      customerId: cust.id,
      name: 'Villa',
      baseTemplateId: tplA.id,
    });
    expect(site.baseTemplateId).toBe(tplA.id);

    const ov = await templates.createSiteOverride(tenant.id, {
      siteId: site.id,
      templateId: tplA.id,
      overrideType: 'add',
      sectionName: 'Badrum',
      sourceLanguage: 'sv',
      sourceText: 'Putsa spegel',
      sortOrder: 20,
    });
    expect(ov.sectionName).toBe('Badrum');

    const updatedOv = await templates.updateSiteOverride(tenant.id, ov.id, {
      sourceText: 'Putsa spegel noggrant',
    });
    expect(updatedOv?.sourceText).toBe('Putsa spegel noggrant');

    const job = await jobRepo.createJob(tenant.id, {
      siteId: site.id,
      jobTypeId: jtHome.id,
      templateId: tplA.id,
      scheduledDate: '2026-12-15',
    });
    expect(job.templateId).toBe(tplA.id);

    const snap = await jobRepo.createChecklistSnapshot(tenant.id, job.id, [
      {
        itemKey: 'kok_diskho',
        sectionName: 'Kök',
        sourceLanguage: 'sv',
        sourceText: 'Rengör diskho',
        sortOrder: 0,
      },
    ]);
    expect(snap[0]?.sectionName).toBe('Kök');

    await translations.upsertTranslation(tenant.id, {
      contextType: 'checklist_section',
      sourceLanguage: 'sv',
      targetLanguage: 'en',
      sourceTextSha256: 'sha-kok',
      sourceText: 'Kök',
      translatedText: 'Kitchen',
      modelName: 'test',
    });
  });
});
