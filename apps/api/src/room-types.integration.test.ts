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

const SCHEMA = 'checklist_room_types_test';

describe('Room Types library editingLanguage, live linkedItemCount, and soft-delete', () => {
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

  it('tracks live linkedItemCount, supports manual non-source editing, and soft-deletes with unlink', async () => {
    const admin = await seedTenantAndLogin(server, 'rt-co', 'rtadmin', 'sys_admin');
    const emp = await seedTenantAndLogin(server, 'rt-co', 'rtemp', 'employee');

    const blockRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'balkong', name: 'Balkong', category: 'residential', baseMinutes: 5, sourceLanguage: 'sv' },
    });
    expect(blockRes.statusCode).toBe(201);
    const blockId = (blockRes.json() as { roomBlock: { id: string } }).roomBlock.id;

    const itemRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/catalog-items',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'sopa_balkong', sourceLanguage: 'sv', sourceText: 'Sopa balkongen', estimatedMinutes: 6 },
    });
    const itemId = (itemRes.json() as { item: { id: string } }).item.id;

    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${blockId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId, sortOrder: 10 }] },
    });

    // Manual edit in EN persists to translation_cache without overwriting Swedish name
    const editEn = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/room-blocks/${blockId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { editingLanguage: 'en', name: 'Terrace / Balcony', baseMinutes: 8 },
    });
    expect(editEn.statusCode).toBe(200);

    const listEn = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/room-blocks?lang=en',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { roomBlocks: Array<{ id: string; name: string; translatedName: string; baseMinutes: number; linkedItemCount: number }> }
    ).roomBlocks.find((b) => b.id === blockId);

    expect(listEn).toMatchObject({
      name: 'Balkong',
      translatedName: 'Terrace / Balcony',
      baseMinutes: 8,
      linkedItemCount: 1,
    });

    // Create parent + child room block inheriting items & verify cycle guard
    const bedroomRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'sovrum_base', name: 'Sovrum', category: 'residential', baseMinutes: 5 },
    });
    const bedroomId = (bedroomRes.json() as { roomBlock: { id: string } }).roomBlock.id;
    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${bedroomId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId, sortOrder: 10 }] },
    });

    const guestRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        code: 'gastrum',
        name: 'Gästrum',
        category: 'residential',
        parentRoomBlockId: bedroomId,
      },
    });
    expect(guestRes.statusCode).toBe(201);
    const guestId = (guestRes.json() as { roomBlock: { id: string } }).roomBlock.id;

    // Effective linkedItemCount includes inherited items
    const afterInherit = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/room-blocks?lang=sv',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as {
        roomBlocks: Array<{ id: string; parentRoomBlockId: string | null; linkedItemCount: number; inheritedItemCount: number }>;
      }
    ).roomBlocks.find((b) => b.id === guestId);
    expect(afterInherit).toMatchObject({
      parentRoomBlockId: bedroomId,
      linkedItemCount: 1,
      inheritedItemCount: 1,
    });

    const guestLinks = (
      (await server.app.inject({
        method: 'GET',
        url: `/api/v1/room-blocks/${guestId}/item-links`,
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as {
        links: unknown[];
        inheritedLinks: Array<{ itemId: string; sourceRoomBlockId: string; sourceRoomBlockName: string }>;
      }
    );
    expect(guestLinks.links).toHaveLength(0);
    expect(guestLinks.inheritedLinks).toMatchObject([
      { itemId, sourceRoomBlockId: bedroomId, sourceRoomBlockName: 'Sovrum' },
    ]);

    // Subtract (exclude) an inherited item from the child via isActive: false
    const exclRes = await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${guestId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId, sortOrder: 10, isActive: false }] },
    });
    expect(exclRes.statusCode).toBe(200);
    const afterExcl = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/room-blocks?lang=sv',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as {
        roomBlocks: Array<{ id: string; linkedItemCount: number; inheritedItemCount: number }>;
      }
    ).roomBlocks.find((b) => b.id === guestId);
    expect(afterExcl).toMatchObject({ linkedItemCount: 0, inheritedItemCount: 0 });
    const guestLinksAfterExcl = (
      (await server.app.inject({
        method: 'GET',
        url: `/api/v1/room-blocks/${guestId}/item-links`,
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { inheritedLinks: unknown[] }
    );
    expect(guestLinksAfterExcl.inheritedLinks).toHaveLength(0);

    // Cycle & self-parent guards return 400
    const selfParent = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/room-blocks/${bedroomId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { parentRoomBlockId: bedroomId },
    });
    expect(selfParent.statusCode).toBe(400);

    const cycleRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/room-blocks/${bedroomId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { parentRoomBlockId: guestId },
    });
    expect(cycleRes.statusCode).toBe(400);

    // DELETE enforces 403 for employee, soft-deactivates room block, and unlinks item links
    const delForbidden = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/room-blocks/${blockId}`,
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(delForbidden.statusCode).toBe(403);

    const delRes = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/room-blocks/${blockId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json()).toMatchObject({
      deleted: true,
      blockId,
      unlinkedItemsCount: 1,
    });

    const afterDel = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/room-blocks?lang=sv',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { roomBlocks: Array<{ id: string; isActive: boolean; linkedItemCount: number }> }
    ).roomBlocks.find((b) => b.id === blockId);
    expect(afterDel).toMatchObject({ isActive: false, linkedItemCount: 0 });
  });
});
