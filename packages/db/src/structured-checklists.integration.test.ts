import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import {
  createAuthRepo,
  createCatalogRepo,
  createDb,
  createDbPool,
  createMasterDataRepo,
  createSiteStructureRepo,
  createTemplateRepo,
  resetTestSchema,
  runMigrations,
  seedSwedishCatalog,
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

const TEST_SCHEMA = 'checklist_structured_test';

describe('@checklist/db structured checklists integration', () => {
  let pool: Pool;
  let db: ChecklistDb;

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadDatabaseUrl(), schema: TEST_SCHEMA });
    await resetTestSchema(pool, TEST_SCHEMA);
    const mig = await runMigrations(pool, TEST_SCHEMA);
    expect(mig.applied).toContain('0005_structured_checklists_pricing.sql');
    db = createDb(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('seeds Swedish standard catalog idempotently and supports site rooms & tenant isolation', async () => {
    const auth = createAuthRepo(db);
    const catalog = createCatalogRepo(db);
    const master = createMasterDataRepo(db);
    const tplRepo = createTemplateRepo(db);
    const siteStruct = createSiteStructureRepo(db);

    const tenantA = await auth.createTenant({ slug: 'sv-clean-a', name: 'Clean A' });
    const tenantB = await auth.createTenant({ slug: 'sv-clean-b', name: 'Clean B' });

    const dryRun = await seedSwedishCatalog(db, tenantA.id, { dryRun: true });
    expect(dryRun.dryRun).toBe(true);
    expect(dryRun.jobTypesCreated).toBeGreaterThanOrEqual(6);
    expect(await catalog.listRoomBlocks(tenantA.id)).toHaveLength(0);

    const first = await seedSwedishCatalog(db, tenantA.id);
    expect(first.dryRun).toBe(false);
    expect(first.roomBlocksCreated).toBeGreaterThanOrEqual(9);
    expect(first.addonsCreated).toBeGreaterThanOrEqual(6);
    expect(first.templatesCreated).toBeGreaterThanOrEqual(6);

    // Running again is 100% idempotent
    const second = await seedSwedishCatalog(db, tenantA.id);
    expect(second.jobTypesCreated).toBe(0);
    expect(second.roomBlocksCreated).toBe(0);
    expect(second.addonsCreated).toBe(0);
    expect(second.templatesCreated).toBe(0);

    // Tenant B remains completely isolated
    expect(await catalog.listRoomBlocks(tenantB.id)).toHaveLength(0);

    // Verify 12 job types including inheritance (Vårstädning -> Storstädning) and aliases
    const jobTypes = await master.listJobTypes(tenantA.id);
    expect(jobTypes).toHaveLength(12);
    const storJt = jobTypes.find((j) => j.code === 'storstadning');
    const varJt = jobTypes.find((j) => j.code === 'varstadning');
    const hemJt = jobTypes.find((j) => j.code === 'hemstadning');
    const provJt = jobTypes.find((j) => j.code === 'provstadning');
    expect(storJt?.aliases).toEqual(['Vårstädning', 'Julstädning']);
    expect(varJt?.parentJobTypeId).toBe(storJt!.id);
    expect(provJt?.parentJobTypeId).toBe(hemJt!.id);

    // Verify 12 premise types across residential, commercial, and property categories
    const templates = await tplRepo.listTemplates(tenantA.id);
    expect(templates).toHaveLength(12);
    const rok1 = templates.find((t) => t.name === '1 ROK');
    const rok3 = templates.find((t) => t.name === '3 ROK');
    const smallOffice = templates.find((t) => t.name === 'Litet kontor');
    const stairwellElev = templates.find((t) => t.name === 'Trapphus med hiss');
    expect(rok1?.category).toBe('residential');
    expect(rok3?.category).toBe('residential');
    expect(smallOffice?.category).toBe('commercial');
    expect(stairwellElev?.category).toBe('property');

    // Verify explicit room quantities on 3 ROK (2x sovrum)
    const sovrum = await catalog.findRoomBlockByCode(tenantA.id, 'sovrum');
    expect(sovrum).not.toBeNull();
    const rok3Blocks = await catalog.listTemplateBlocks(tenantA.id, rok3!.id);
    expect(rok3Blocks.find((b) => b.roomBlockId === sovrum!.id)?.defaultQuantity).toBe(2);

    // Create site with 2x Badrum and recurring add-on config
    const cust = await master.createCustomer(tenantA.id, {
      name: 'Anna Andersson',
      isRutEligible: true,
    });
    const site = await master.createSite(tenantA.id, {
      customerId: cust.id,
      name: 'Villa Solsidan',
      areaSqm: 120,
      isRutEligible: true,
      travelFeeOre: 10_000,
    });

    const bathBlock = await catalog.findRoomBlockByCode(tenantA.id, 'badrum');
    expect(bathBlock).not.toBeNull();
    await siteStruct.createSiteRoom(tenantA.id, {
      siteId: site.id,
      roomBlockId: bathBlock!.id,
      label: 'Badrum Övervåning',
      quantityIndex: 1,
      sortOrder: 10,
    });
    await siteStruct.createSiteRoom(tenantA.id, {
      siteId: site.id,
      roomBlockId: bathBlock!.id,
      label: 'Gäst-WC',
      quantityIndex: 2,
      sortOrder: 20,
    });

    const rooms = await siteStruct.listSiteRooms(tenantA.id, site.id);
    expect(rooms.map((r) => r.label)).toEqual(['Badrum Övervåning', 'Gäst-WC']);

    const oven = await catalog.findAddonByCode(tenantA.id, 'ugn_invandigt');
    expect(oven).not.toBeNull();
    const cfg = await siteStruct.upsertSiteAddonConfig(tenantA.id, {
      siteId: site.id,
      addonId: oven!.id,
      isRecurring: true,
      cadenceInterval: 4,
      cadenceOffset: 0,
      customPriceOre: 44_000,
    });
    expect(cfg.customPriceOre).toBe(44_000);
  });
});
