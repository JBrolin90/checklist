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

const SCHEMA = 'checklist_library_api_test';

describe('Phase 7 Library, Decoupled Employees & Dual User Linking Integration', () => {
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
    await server?.close();
    await pool.end();
  });

  it('supports dual Customer+Employee user linking, unified catalog_items, sparse room links, and fail-closed RBAC', async () => {
    const admin = await seedTenantAndLogin(server, 'lib-co', 'libadmin', 'sys_admin');
    const emp = await seedTenantAndLogin(server, 'lib-co', 'dualuser', 'employee');

    // Seed Swedish catalog (also verifies migration 0007 + room/item tables)
    const seedRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/admin/seed-catalog',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { dryRun: false },
    });
    expect(seedRes.statusCode).toBe(200);

    // Create a Customer AND an Employee record and link BOTH to the same User
    const custRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { name: 'Dual Person (Private)', customerType: 'private' },
    });
    expect(custRes.statusCode).toBe(201);
    const customerId = (custRes.json() as { customer: { id: string } }).customer.id;

    const empRecRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/employee-records',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { displayName: 'Dual Person (Staff)', email: 'dual@example.com' },
    });
    expect(empRecRes.statusCode).toBe(201);
    const employeeId = (empRecRes.json() as { employee: { id: string } }).employee.id;

    const linkRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${emp.userId}/links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { customerId, employeeId },
    });
    expect(linkRes.statusCode).toBe(200);
    expect((linkRes.json() as { user: { customerId: string; employeeId: string } }).user).toMatchObject({
      customerId,
      employeeId,
    });

    // Employee role cannot access admin employee directory, customer links, or catalog-items library
    const empForbidden = await server.app.inject({
      method: 'GET',
      url: '/api/v1/employee-records',
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(empForbidden.statusCode).toBe(403);
    const empCustForbidden = await server.app.inject({
      method: 'GET',
      url: `/api/v1/employee-records/${employeeId}/customers`,
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(empCustForbidden.statusCode).toBe(403);

    const empCustEmpty = await server.app.inject({
      method: 'GET',
      url: `/api/v1/employee-records/${employeeId}/customers`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(empCustEmpty.statusCode).toBe(200);
    expect(empCustEmpty.json()).toEqual({ customers: [] });
    const itemForbidden = await server.app.inject({
      method: 'GET',
      url: '/api/v1/catalog-items',
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(itemForbidden.statusCode).toBe(403);

    // Unified catalog_items + cached EN translation + sparse room_block_item_links override
    const itemRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        code: 'vacuum_shared',
        sourceLanguage: 'sv',
        sourceText: 'Dammsugning av golv och mattor',
        estimatedMinutes: 15,
        customerBookable: true,
        defaultPriceOre: 20_000,
      },
    });
    expect(itemRes.statusCode).toBe(201);
    const itemId = (itemRes.json() as { item: { id: string } }).item.id;

    const itemsEnRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/catalog-items?lang=en',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(itemsEnRes.statusCode).toBe(200);
    const found = (itemsEnRes.json() as { items: Array<{ id: string; translatedText: string }> }).items.find(
      (i) => i.id === itemId,
    );
    expect(found?.translatedText).toBe('Vacuum floors and rugs');

    const rbRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    const bedroomId = (rbRes.json() as { roomBlocks: Array<{ id: string; code: string }> }).roomBlocks.find(
      (b) => b.code === 'sovrum',
    )!.id;

    const linkItemRes = await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${bedroomId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId, sortOrder: 10, overrideEstimatedMinutes: 8 }] },
    });
    expect(linkItemRes.statusCode).toBe(200);
    const linked = (linkItemRes.json() as { links: Array<{ overrideEstimatedMinutes: number }> }).links;
    expect(linked[0]?.overrideEstimatedMinutes).toBe(8);

    // Job type category + hidden toggle
    const jtRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/job-types',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'legacy_transport', name: 'Transport', category: 'commercial' },
    });
    const jtId = (jtRes.json() as { jobType: { id: string } }).jobType.id;
    const hideRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/job-types/${jtId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { isActive: false },
    });
    expect(hideRes.statusCode).toBe(200);
    expect((hideRes.json() as { jobType: { isActive: boolean; category: string } }).jobType).toMatchObject({
      isActive: false,
      category: 'commercial',
    });

    // Editing an item in non-source language ('en') persists to translation_cache (source='manual')
    // without overwriting canonical Swedish sourceText.
    const editEnRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/catalog-items/${itemId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        editingLanguage: 'en',
        sourceText: 'Vacuum all floors and carpets',
        estimatedMinutes: 12,
      },
    });
    expect(editEnRes.statusCode).toBe(200);
    const svCheck = await server.app.inject({
      method: 'GET',
      url: '/api/v1/catalog-items?lang=sv',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    const svItem = (svCheck.json() as { items: Array<{ id: string; sourceText: string; translatedText: string; estimatedMinutes: number }> }).items.find(
      (i) => i.id === itemId,
    );
    expect(svItem?.sourceText).toBe('Dammsugning av golv och mattor');
    expect(svItem?.translatedText).toBe('Dammsugning av golv och mattor');
    expect(svItem?.estimatedMinutes).toBe(12);

    const enCheck = await server.app.inject({
      method: 'GET',
      url: '/api/v1/catalog-items?lang=en',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    const enItem = (enCheck.json() as { items: Array<{ id: string; sourceText: string; translatedText: string }> }).items.find(
      (i) => i.id === itemId,
    );
    expect(enItem?.sourceText).toBe('Dammsugning av golv och mattor');
    expect(enItem?.translatedText).toBe('Vacuum all floors and carpets');

    // Sanitize endpoints enforce RBAC (403 for employee)
    const sanitizePreviewForbidden = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items/sanitize/preview',
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(sanitizePreviewForbidden.statusCode).toBe(403);
    const sanitizeApplyForbidden = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items/sanitize/apply',
      headers: { authorization: `Bearer ${emp.accessToken}` },
      payload: { actions: [] },
    });
    expect(sanitizeApplyForbidden.statusCode).toBe(403);

    // Apply split action transactionally: creates 2 new items, remaps room_block_item_links,
    // and soft-deactivates the replaced source item (never hard-deletes).
    const applyRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items/sanitize/apply',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        actions: [
          {
            action: 'split',
            sourceItemIds: [itemId],
            resultItems: [
              { code: 'dammsug_golvet', sourceText: 'Dammsug golvet', estimatedMinutes: 7 },
              { code: 'dammsug_mattorna', sourceText: 'Dammsug mattorna', estimatedMinutes: 5 },
            ],
            reason: 'Split compound vacuum task into atomic imperative items',
          },
        ],
      },
    });
    expect(applyRes.statusCode).toBe(200);
    expect(applyRes.json()).toMatchObject({
      createdCount: 2,
      updatedCount: 0,
      deactivatedCount: 1,
      remappedLinksCount: 2,
    });

    const postSanitizeItems = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/catalog-items?lang=sv',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { items: Array<{ id: string; code: string; isActive: boolean; sourceText: string }> }
    ).items;
    expect(postSanitizeItems.find((i) => i.id === itemId)?.isActive).toBe(false);
    expect(postSanitizeItems.find((i) => i.code === 'dammsug_golvet')?.sourceText).toBe('Dammsug golvet');
    expect(postSanitizeItems.find((i) => i.code === 'dammsug_mattorna')?.sourceText).toBe('Dammsug mattorna');

    const postLinks = (
      (await server.app.inject({
        method: 'GET',
        url: `/api/v1/room-blocks/${bedroomId}/item-links`,
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { links: Array<{ itemId: string }> }
    ).links;
    const linkedIds = new Set(postLinks.map((l) => l.itemId));
    expect(linkedIds.has(itemId)).toBe(false);
    expect(linkedIds.has(postSanitizeItems.find((i) => i.code === 'dammsug_golvet')!.id)).toBe(true);
    expect(linkedIds.has(postSanitizeItems.find((i) => i.code === 'dammsug_mattorna')!.id)).toBe(true);
  });
});
