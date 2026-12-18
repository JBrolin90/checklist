import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import type { JobDto, SiteResolvedChecklistResponseDto } from '@checklist/shared';
import { buildServer, type BuiltServer } from './server.js';
import {
  loadTestDatabaseUrl,
  MockTranslationProvider,
  MutableClock,
  seedTenantAndLogin,
} from './test-helpers.js';

const SCHEMA = 'checklist_structured_api_test';

describe('Structured Checklists, Pricing & Privacy E2E Integration', () => {
  let pool: Pool;
  let server: BuiltServer;
  const clock = new MutableClock('2026-05-01T08:00:00Z');
  const translator = new MockTranslationProvider();

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: SCHEMA });
    await resetTestSchema(pool, SCHEMA);
    await runMigrations(pool, SCHEMA);
    server = await buildServer({
      pool,
      clock,
      translationProvider: translator,
      logger: false,
    });
  });

  afterAll(async () => {
    await server.close();
    await pool.end();
  });

  it('seeds Swedish catalog, resolves 2x Badrum + modify + add-on + RUT pricing, and strips prices from employees', async () => {
    const admin = await seedTenantAndLogin(server, 'sv-api', 'admin1', 'sys_admin');
    const ol = await seedTenantAndLogin(server, 'sv-api', 'ol1', 'ops_lead');
    const emp = await seedTenantAndLogin(server, 'sv-api', 'emp1', 'employee');

    // Only sys_admin can seed catalog
    const forbiddenSeed = await server.app.inject({
      method: 'POST',
      url: '/api/v1/admin/seed-catalog',
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: {},
    });
    expect(forbiddenSeed.statusCode).toBe(403);

    const seedRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/admin/seed-catalog',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {},
    });
    expect(seedRes.statusCode).toBe(200);

    // Fetch job types, room blocks, and add-ons
    const jtRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/job-types?lang=sv',
      headers: { authorization: `Bearer ${ol.accessToken}` },
    });
    const jobTypes = (jtRes.json() as { jobTypes: Array<{ id: string; code: string }> }).jobTypes;
    const hemJt = jobTypes.find((j) => j.code === 'hemstadning')!;

    const rbRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${ol.accessToken}` },
    });
    const roomBlocks = (rbRes.json() as {
      roomBlocks: Array<{ id: string; code: string; items: Array<{ id: string; itemKey: string }> }>;
    }).roomBlocks;
    const bathBlock = roomBlocks.find((b) => b.code === 'badrum_wc')!;
    const drainItem = bathBlock.items.find((i) => i.itemKey === 'golvbrunn_rensning')!;

    const addonsRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/addons',
      headers: { authorization: `Bearer ${ol.accessToken}` },
    });
    const addons = (addonsRes.json() as { addons: Array<{ id: string; code: string }> }).addons;
    const ovenAddon = addons.find((a) => a.code === 'ugn_invandigt')!;

    // Create customer + RUT site (85 m2, 100 kr travel fee)
    const custRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: {
        name: 'Karin Lind',
        defaultJobTypeId: hemJt.id,
        isRutEligible: true,
        defaultRequiresSignoff: true,
        defaultSiteName: 'Lägenhet Södermalm',
      },
    });
    expect(custRes.statusCode).toBe(201);
    const { customer, site } = custRes.json() as {
      customer: { id: string };
      site: { id: string };
    };
    const custUser = await seedTenantAndLogin(server, 'sv-api', 'cust_karin', 'customer', customer.id);

    await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/sites/${site.id}`,
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: { areaSqm: 85, isRutEligible: true, travelFeeOre: 10_000, firstVisitExtraMinutes: 15 },
    });

    // Add 2x Badrum rooms to site
    const r1 = await server.app.inject({
      method: 'POST',
      url: `/api/v1/sites/${site.id}/rooms`,
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: { roomBlockId: bathBlock.id, label: 'Stora Badrummet', quantityIndex: 1, sortOrder: 10 },
    });
    expect(r1.statusCode).toBe(201);
    const r2 = await server.app.inject({
      method: 'POST',
      url: `/api/v1/sites/${site.id}/rooms`,
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: { roomBlockId: bathBlock.id, label: 'Gäst-WC', quantityIndex: 2, sortOrder: 20 },
    });
    expect(r2.statusCode).toBe(201);
    const guestWcId = (r2.json() as { room: { id: string } }).room.id;

    // Modify golvbrunn_rensning on Gäst-WC to every 2nd visit (offset 1 -> skip on visit #1)
    const resolvedBefore = await server.app.inject({
      method: 'GET',
      url: `/api/v1/sites/${site.id}/resolved-checklist?visitNumber=1`,
      headers: { authorization: `Bearer ${ol.accessToken}` },
    });
    const beforeBody = resolvedBefore.json() as SiteResolvedChecklistResponseDto;
    const tplId = beforeBody.effectiveTemplate!.id;

    const modRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/site-overrides',
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: {
        siteId: site.id,
        templateId: tplId,
        overrideType: 'modify',
        targetRoomBlockItemId: drainItem.id,
        siteRoomId: guestWcId,
        frequencyType: 'every_n_visits',
        cadenceInterval: 2,
        cadenceOffset: 1,
      },
    });
    expect(modRes.statusCode).toBe(201);

    // Preview Visit #1 vs Visit #2
    const v1Res = await server.app.inject({
      method: 'GET',
      url: `/api/v1/sites/${site.id}/resolved-checklist?visitNumber=1&addonIds=${ovenAddon.id}`,
      headers: { authorization: `Bearer ${ol.accessToken}` },
    });
    const v1 = v1Res.json() as SiteResolvedChecklistResponseDto;
    expect(v1.siteRooms?.map((r) => r.label)).toEqual(['Stora Badrummet', 'Gäst-WC']);
    expect(v1.resolvedItems.some((i) => i.roomLabel === 'Gäst-WC' && i.itemKey.includes('golvbrunn'))).toBe(false);
    expect(v1.resolvedItems.some((i) => i.origin === 'addon')).toBe(true);
    expect(v1.estimatedMinutes).toBeGreaterThan(200);
    expect(v1.priceEstimate?.isRutEligible).toBe(true);
    expect(v1.priceEstimate?.rutDiscountOre).toBeGreaterThan(0);

    // Dispatch job for Visit #1 with oven add-on
    const jobRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/jobs',
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: {
        siteId: site.id,
        jobTypeId: hemJt.id,
        scheduledDate: '2026-05-01',
        employeeUserIds: [emp.userId],
        addons: [{ addonId: ovenAddon.id, quantity: 1 }],
      },
    });
    expect(jobRes.statusCode).toBe(201);
    const jobId = (jobRes.json() as { job: { id: string } }).job.id;

    // Employee views job in English: gets translated instructions/prerequisites & estimatedMinutes, NEVER prices!
    const empDetailRes = await server.app.inject({
      method: 'GET',
      url: `/api/v1/jobs/${jobId}?lang=en`,
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(empDetailRes.statusCode).toBe(200);
    const empJob = (empDetailRes.json() as { job: JobDto }).job;
    expect(empJob.estimatedMinutes).toBeGreaterThan(200);
    expect('priceSnapshot' in empJob).toBe(false);
    expect(empJob.addons?.[0]?.appliedPriceOre ?? null).toBeNull();
    const ovenItem = empJob.items?.find((i) => i.origin === 'addon');
    expect(ovenItem?.translatedPrerequisites).toBe('Remove loose baking pans before cleaning');

    // Catalog routes return pre-seeded translations from cache + room-block scoping
    const rbEnRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/room-blocks?lang=en',
      headers: { authorization: `Bearer ${ol.accessToken}` },
    });
    expect(rbEnRes.statusCode).toBe(200);
    const rbEn = (rbEnRes.json() as { roomBlocks: Array<{ code: string; translatedName: string; items: Array<{ itemKey: string; translatedText: string }> }> }).roomBlocks;
    expect(rbEn.find((b) => b.code === 'kok')?.translatedName).toBe('Kitchen');
    expect(
      rbEn.find((b) => b.code === 'alla_rum')?.items.find((i) => i.itemKey === 'dammsug_golv')?.translatedText,
    ).toBe('Vacuum floors and rugs');

    // Sys Admin can update tenant occupancy/pet duration defaults; Ops Lead gets 403
    const olDurRes = await server.app.inject({
      method: 'PUT',
      url: '/api/v1/admin/settings/duration',
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: { baselineOccupants: 1, extraMinutesPerOccupant: 7, extraMinutesPerPet: 12 },
    });
    expect(olDurRes.statusCode).toBe(403);

    const adminDurRes = await server.app.inject({
      method: 'PUT',
      url: '/api/v1/admin/settings/duration',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { baselineOccupants: 1, extraMinutesPerOccupant: 7, extraMinutesPerPet: 12 },
    });
    expect(adminDurRes.statusCode).toBe(200);
    expect((adminDurRes.json() as { settings: { extraMinutesPerPet: number } }).settings.extraMinutesPerPet).toBe(12);

    // Employee is forbidden from customer add-on catalog & room-block admin routes
    const empCatalogRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/catalog/addons',
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(empCatalogRes.statusCode).toBe(403);

    // Customer views job and add-on catalog: sees RUT prices
    const custDetailRes = await server.app.inject({
      method: 'GET',
      url: `/api/v1/jobs/${jobId}?lang=sv`,
      headers: { authorization: `Bearer ${custUser.accessToken}` },
    });
    expect(custDetailRes.statusCode).toBe(200);
    const custJob = (custDetailRes.json() as { job: JobDto }).job;
    expect(custJob.priceSnapshot?.isRutEligible).toBe(true);
    expect(custJob.priceSnapshot?.customerPayableOre).toBeGreaterThan(0);

    const custCatalogRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/catalog/addons?lang=en',
      headers: { authorization: `Bearer ${custUser.accessToken}` },
    });
    expect(custCatalogRes.statusCode).toBe(200);
    const custAddons = (custCatalogRes.json() as { addons: Array<{ code: string; effectivePayableOre: number }> }).addons;
    expect(custAddons.length).toBeGreaterThanOrEqual(6);
    expect(custAddons.find((a) => a.code === 'ugn_invandigt')?.effectivePayableOre).toBe(25_000); // 250 kr after RUT

    // Complete calendar item (golvbrunn) and verify next-day snapshot skips it until next month
    const drainSnapshotItem = empJob.items?.find((i) => i.frequencyType === 'calendar');
    expect(drainSnapshotItem).toBeDefined();
    const toggleRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/jobs/${jobId}/items/${drainSnapshotItem!.id}`,
      headers: { authorization: `Bearer ${emp.accessToken}` },
      payload: { isCompleted: true },
    });
    expect(toggleRes.statusCode).toBe(200);

    // Preview next visit 7 days later: calendar monthly item is skipped!
    const v2Res = await server.app.inject({
      method: 'GET',
      url: `/api/v1/sites/${site.id}/resolved-checklist?visitNumber=2&scheduledDate=2026-05-08`,
      headers: { authorization: `Bearer ${ol.accessToken}` },
    });
    const v2 = v2Res.json() as SiteResolvedChecklistResponseDto;
    expect(v2.resolvedItems.some((i) => i.itemKey === drainSnapshotItem!.itemKey)).toBe(false);
  });
});
