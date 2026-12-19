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

const SCHEMA = 'checklist_premise_types_test';

describe('Premise Types (checklist_templates) category, editingLanguage, blockCount, and soft-delete', () => {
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

  it('persists category updates, tracks live blockCount, writes non-source edits to translation_cache, and soft-deletes', async () => {
    const admin = await seedTenantAndLogin(server, 'pt-co', 'ptadmin', 'sys_admin');
    const emp = await seedTenantAndLogin(server, 'pt-co', 'ptemp', 'employee');

    const roomRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'sovrum_pt', name: 'Sovrum', category: 'residential', baseMinutes: 5 },
    });
    const roomId = (roomRes.json() as { roomBlock: { id: string } }).roomBlock.id;

    const tplRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/templates',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        name: '2 ROK',
        category: 'residential',
        defaultSourceLanguage: 'sv',
        items: [],
        blocks: [{ roomBlockId: roomId, defaultQuantity: 1, sortOrder: 10 }],
      },
    });
    expect(tplRes.statusCode).toBe(201);
    const tplId = (tplRes.json() as { template: { id: string } }).template.id;

    // PATCH category + manual non-source EN translation
    const patchRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/templates/${tplId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        editingLanguage: 'en',
        name: '1BR Apartment (2 ROK)',
        category: 'commercial',
      },
    });
    expect(patchRes.statusCode).toBe(200);

    const listEn = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/templates?lang=en',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as {
        templates: Array<{
          id: string;
          name: string;
          translatedName: string;
          category: string;
          blockCount: number;
          isActive: boolean;
        }>;
      }
    ).templates.find((t) => t.id === tplId);

    expect(listEn).toMatchObject({
      name: '2 ROK',
      translatedName: '1BR Apartment (2 ROK)',
      category: 'commercial',
      blockCount: 1,
      isActive: true,
    });

    // DELETE enforces 403 for employee and soft-deactivates
    const delForbidden = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/templates/${tplId}`,
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(delForbidden.statusCode).toBe(403);

    const delRes = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/templates/${tplId}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json()).toMatchObject({ deleted: true, templateId: tplId });

    const afterDel = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/templates?lang=sv',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { templates: Array<{ id: string; isActive: boolean }> }
    ).templates.find((t) => t.id === tplId);
    expect(afterDel?.isActive).toBe(false);
  });
});
