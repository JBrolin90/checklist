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

const SCHEMA = 'checklist_library_sanitize_test';

describe('Library sanitizer dedupe, single-item check, linkedRoomBlockIds & chunked translation', () => {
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

  it('reuses existing active items on split collisions, detects duplicates on check-single, and supports cache-only + translate-pending chunking', async () => {
    const admin = await seedTenantAndLogin(server, 'san-co', 'sanadmin', 'sys_admin');
    const emp = await seedTenantAndLogin(server, 'san-co', 'sanemp', 'employee');

    await server.app.inject({
      method: 'POST',
      url: '/api/v1/admin/seed-catalog',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { dryRun: false },
    });

    const rbRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    const blocks = (rbRes.json() as { roomBlocks: Array<{ id: string; code: string }> }).roomBlocks;
    const bathId = blocks.find((b) => b.code === 'badrum_wc')!.id;
    const laundryId = blocks.find((b) => b.code === 'tvattstuga')!.id;

    // Create two compound items in different room blocks that both produce "Rengör golvbrunnen"
    const aRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'bad_combo', sourceLanguage: 'sv', sourceText: 'Rengör golvbrunn och duschvägg' },
    });
    const bRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'tvatt_combo', sourceLanguage: 'sv', sourceText: 'Rengör golvbrunn och luddfilter' },
    });
    const aId = (aRes.json() as { item: { id: string } }).item.id;
    const bId = (bRes.json() as { item: { id: string } }).item.id;

    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${bathId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId: aId, sortOrder: 10 }] },
    });
    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${laundryId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId: bId, sortOrder: 10 }] },
    });

    // Apply two split actions that both contain "Rengör golvbrunnen" -> must NOT create `_2`!
    const applyRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items/sanitize/apply',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        actions: [
          {
            action: 'split',
            sourceItemIds: [aId],
            resultItems: [
              { code: 'rengor_golvbrunn', sourceText: 'Rengör golvbrunnen', estimatedMinutes: 4 },
              { code: 'rengor_duschvagg', sourceText: 'Rengör duschväggen', estimatedMinutes: 8 },
            ],
          },
          {
            action: 'split',
            sourceItemIds: [bId],
            resultItems: [
              { code: 'rengor_golvbrunn_dup', sourceText: 'Rengör golvbrunnen', instructions: 'Lyft ur sil', estimatedMinutes: 10 },
              { code: 'rengor_luddfilter', sourceText: 'Rengör luddfiltret', estimatedMinutes: 3 },
            ],
          },
        ],
      },
    });
    expect(applyRes.statusCode).toBe(200);
    expect(applyRes.json()).toMatchObject({
      createdCount: 3,
      deactivatedCount: 2,
    });

    // Cache-only hydration returns missingTranslationItemIds immediately & linkedRoomBlockIds accurately
    const cacheRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/catalog-items?lang=es&hydrate=cache',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(cacheRes.statusCode).toBe(200);
    const cacheJson = cacheRes.json() as {
      items: Array<{ id: string; code: string; isActive: boolean; instructions: string | null; linkedRoomBlockIds: string[] }>;
      missingTranslationItemIds: string[];
    };
    const drains = cacheJson.items.filter((i) => i.isActive && i.code.startsWith('rengor_golvbrunn'));
    expect(drains).toHaveLength(1);
    expect(drains[0]?.instructions).toBe('Lyft ur sil');
    expect(drains[0]?.linkedRoomBlockIds.sort()).toEqual([bathId, laundryId].sort());
    expect(cacheJson.missingTranslationItemIds).toContain(drains[0]!.id);

    // Chunked translate-pending caches the translation
    const trRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items/translate-pending',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { lang: 'es', itemIds: [drains[0]!.id] },
    });
    expect(trRes.statusCode).toBe(200);
    expect((trRes.json() as { translatedItems: Array<{ translated: boolean }> }).translatedItems[0]?.translated).toBe(true);

    // check-single detects exact duplicate deterministically & enforces 403 for employee
    const empForbidden = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items/sanitize/check-single',
      headers: { authorization: `Bearer ${emp.accessToken}` },
      payload: { sourceText: 'Rengör golvbrunnen' },
    });
    expect(empForbidden.statusCode).toBe(403);

    const dupCheck = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items/sanitize/check-single',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { sourceText: '  rengör golvbrunnen! ' },
    });
    expect(dupCheck.statusCode).toBe(200);
    expect((dupCheck.json() as { status: string; existingDuplicates: Array<{ code: string }> })).toMatchObject({
      status: 'duplicate',
      existingDuplicates: [{ code: 'rengor_golvbrunn' }],
    });

    // DELETE soft-deactivates item, unlinks room_block_item_links, and enforces 403 for employee
    const delForbidden = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/catalog-items/${drains[0]!.id}`,
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(delForbidden.statusCode).toBe(403);

    const delRes = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/catalog-items/${drains[0]!.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json()).toMatchObject({
      deleted: true,
      itemId: drains[0]!.id,
      unlinkedRoomBlocksCount: 2,
    });

    const afterDel = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/catalog-items?hydrate=cache',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { items: Array<{ id: string; isActive: boolean; linkedRoomBlockIds: string[] }> }
    ).items.find((i) => i.id === drains[0]!.id);
    expect(afterDel?.isActive).toBe(false);
    expect(afterDel?.linkedRoomBlockIds).toEqual([]);

    // Rename collision merges into the existing active item instead of creating `_2`/`_3`
    const c1 = (
      (await server.app.inject({
        method: 'POST',
        url: '/api/v1/catalog-items',
        headers: { authorization: `Bearer ${admin.accessToken}` },
        payload: { code: 'dammsug_old_a', sourceLanguage: 'sv', sourceText: 'Dammsugning rum A' },
      })).json() as { item: { id: string } }
    ).item.id;
    const c2 = (
      (await server.app.inject({
        method: 'POST',
        url: '/api/v1/catalog-items',
        headers: { authorization: `Bearer ${admin.accessToken}` },
        payload: { code: 'dammsug_old_b', sourceLanguage: 'sv', sourceText: 'Dammsugning rum B' },
      })).json() as { item: { id: string } }
    ).item.id;
    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${bathId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId: c1, sortOrder: 10 }, { itemId: c2, sortOrder: 20 }] },
    });
    const renameMergeRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items/sanitize/apply',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        actions: [
          {
            action: 'rename',
            sourceItemIds: [c1],
            resultItems: [{ code: 'dammsug_golvet_test', sourceText: 'Dammsug golvet test' }],
          },
          {
            action: 'rename',
            sourceItemIds: [c2],
            resultItems: [{ code: 'dammsug_golvet_test', sourceText: 'Dammsug golvet test' }],
          },
        ],
      },
    });
    expect(renameMergeRes.statusCode).toBe(200);
    const mergedMatches = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/catalog-items?hydrate=cache',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { items: Array<{ id: string; code: string; isActive: boolean }> }
    ).items.filter((i) => i.isActive && i.code.startsWith('dammsug_golvet_test'));
    expect(mergedMatches).toHaveLength(1);
    expect(mergedMatches[0]?.code).toBe('dammsug_golvet_test');
  });
});
