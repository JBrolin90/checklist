import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import type { SiteRoomItemDto } from '@checklist/shared';
import { buildServer, type BuiltServer } from './server.js';
import {
  loadTestDatabaseUrl,
  MockTranslationProvider,
  MutableClock,
  seedTenantAndLogin,
} from './test-helpers.js';

const SCHEMA = 'checklist_room_items_test';

describe('Per-room checklist item overrides API', () => {
  let pool: Pool;
  let server: BuiltServer;
  const clock = new MutableClock('2026-05-01T08:00:00Z');
  const translator = new MockTranslationProvider();

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: SCHEMA });
    await resetTestSchema(pool, SCHEMA);
    const mig = await runMigrations(pool, SCHEMA);
    expect(mig.applied).toContain('0014_site_room_item_overrides.sql');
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

  it('returns default + inherited translated items, supports exclude/add/restore, and guards RBAC', async () => {
    const admin = await seedTenantAndLogin(server, 'ri-co', 'riadmin', 'sys_admin');
    const emp = await seedTenantAndLogin(server, 'ri-co', 'riemp', 'employee');

    const cRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { name: 'Room Item Customer', defaultSiteName: 'Villa Sol' },
    });
    const { site } = cRes.json() as { site: { id: string } };

    // Create parent and child room blocks
    const parentRbRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'all_rooms', name: 'Alla rum' },
    });
    expect(parentRbRes.statusCode).toBe(201);
    const parentRbId = (parentRbRes.json() as { roomBlock: { id: string } }).roomBlock.id;

    const childRbRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'kitchen_test', name: 'Kök', parentRoomBlockId: parentRbId },
    });
    expect(childRbRes.statusCode).toBe(201);
    const childRbId = (childRbRes.json() as { roomBlock: { id: string } }).roomBlock.id;

    // Create 3 catalog items: inherited, default, extra
    const makeItem = async (code: string, sourceText: string) => {
      const res = await server.app.inject({
        method: 'POST',
        url: '/api/v1/catalog-items',
        headers: { authorization: `Bearer ${admin.accessToken}` },
        payload: { code, sourceLanguage: 'sv', sourceText, estimatedMinutes: 10 },
      });
      expect(res.statusCode).toBe(201);
      return (res.json() as { item: { id: string } }).item.id;
    };
    const inheritedItemId = await makeItem('vacuum_floor', 'Dammsug golvet');
    const defaultItemId = await makeItem('wipe_sink', 'Torka diskbänk');
    const extraItemId = await makeItem('clean_oven', 'Rengör ugn');

    // Link inherited item to parent and default item to child
    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${parentRbId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId: inheritedItemId, sortOrder: 10, isActive: true }] },
    });
    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${childRbId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId: defaultItemId, sortOrder: 10, isActive: true }] },
    });

    // Create site room using child room block
    const roomRes = await server.app.inject({
      method: 'POST',
      url: `/api/v1/sites/${site.id}/rooms`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { roomBlockId: childRbId, label: 'Kök', floor: 0 },
    });
    expect(roomRes.statusCode).toBe(201);
    const roomId = (roomRes.json() as { room: { id: string } }).room.id;

    // Employee RBAC: forbidden on GET / PUT / DELETE
    for (const [method, url, payload] of [
      ['GET', `/api/v1/sites/${site.id}/rooms/${roomId}/items`, undefined],
      ['PUT', `/api/v1/sites/${site.id}/rooms/${roomId}/items/${defaultItemId}`, { action: 'exclude' }],
      ['DELETE', `/api/v1/sites/${site.id}/rooms/${roomId}/items/${defaultItemId}`, undefined],
    ] as const) {
      const forbidden = await server.app.inject({
        method,
        url,
        headers: { authorization: `Bearer ${emp.accessToken}` },
        ...(payload ? { payload } : {}),
      });
      expect(forbidden.statusCode).toBe(403);
    }

    // Initial GET returns default + inherited items translated to en
    const list1 = await server.app.inject({
      method: 'GET',
      url: `/api/v1/sites/${site.id}/rooms/${roomId}/items?lang=en`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(list1.statusCode).toBe(200);
    const items1 = (list1.json() as { items: SiteRoomItemDto[] }).items;
    expect(items1).toHaveLength(2);
    expect(items1.find((i) => i.itemId === defaultItemId)?.origin).toBe('default');
    expect(items1.find((i) => i.itemId === inheritedItemId)?.origin).toBe('inherited');
    expect(items1.find((i) => i.itemId === defaultItemId)?.translatedText).toContain('Torka diskbänk');

    // Exclude default item
    const exRes = await server.app.inject({
      method: 'PUT',
      url: `/api/v1/sites/${site.id}/rooms/${roomId}/items/${defaultItemId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { action: 'exclude' },
    });
    expect(exRes.statusCode).toBe(200);

    // Add extra item
    const addRes = await server.app.inject({
      method: 'PUT',
      url: `/api/v1/sites/${site.id}/rooms/${roomId}/items/${extraItemId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { action: 'add' },
    });
    expect(addRes.statusCode).toBe(200);

    const list2 = await server.app.inject({
      method: 'GET',
      url: `/api/v1/sites/${site.id}/rooms/${roomId}/items?lang=en`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    const items2 = (list2.json() as { items: SiteRoomItemDto[] }).items;
    expect(items2.find((i) => i.itemId === defaultItemId)?.excluded).toBe(true);
    expect(items2.find((i) => i.itemId === extraItemId)?.origin).toBe('added');

    // Restore excluded item and remove added item via DELETE
    const del1 = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/sites/${site.id}/rooms/${roomId}/items/${defaultItemId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(del1.statusCode).toBe(200);

    const del2 = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/sites/${site.id}/rooms/${roomId}/items/${extraItemId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(del2.statusCode).toBe(200);

    const list3 = await server.app.inject({
      method: 'GET',
      url: `/api/v1/sites/${site.id}/rooms/${roomId}/items?lang=en`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    const items3 = (list3.json() as { items: SiteRoomItemDto[] }).items;
    expect(items3).toHaveLength(2);
    expect(items3.find((i) => i.itemId === defaultItemId)?.excluded).toBe(false);
    expect(items3.find((i) => i.itemId === extraItemId)).toBeUndefined();
  });
});
