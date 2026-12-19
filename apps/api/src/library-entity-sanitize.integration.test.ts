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

const SCHEMA = 'checklist_entity_sanitize_test';

describe('Scoped Library entity sanitize endpoints (room_types, premise_types, job_types)', () => {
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

  it('enforces RBAC (403 for employee) and applies rename/recategorize/deactivate/RUT updates safely', async () => {
    const admin = await seedTenantAndLogin(server, 'ent-san', 'entadmin', 'sys_admin');
    const emp = await seedTenantAndLogin(server, 'ent-san', 'entemp', 'employee');

    const roomId = (
      (await server.app.inject({
        method: 'POST',
        url: '/api/v1/room-blocks',
        headers: { authorization: `Bearer ${admin.accessToken}` },
        payload: { code: 'bad_old', name: 'Badrum Old', category: 'commercial' },
      })).json() as { roomBlock: { id: string } }
    ).roomBlock.id;

    const tplId = (
      (await server.app.inject({
        method: 'POST',
        url: '/api/v1/templates',
        headers: { authorization: `Bearer ${admin.accessToken}` },
        payload: {
          name: 'Hemstädning Legacy',
          category: 'residential',
          blocks: [{ roomBlockId: roomId, defaultQuantity: 1, sortOrder: 10 }],
        },
      })).json() as { template: { id: string } }
    ).template.id;

    const jtId = (
      (await server.app.inject({
        method: 'POST',
        url: '/api/v1/job-types',
        headers: { authorization: `Bearer ${admin.accessToken}` },
        payload: { code: 'kontor_old', name: 'Kontor', category: 'residential', defaultIsRutEligible: true },
      })).json() as { jobType: { id: string } }
    ).jobType.id;

    // 403 for employee
    const empPreview = await server.app.inject({
      method: 'POST',
      url: '/api/v1/library/sanitize/room_types/preview',
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(empPreview.statusCode).toBe(403);

    const empApply = await server.app.inject({
      method: 'POST',
      url: '/api/v1/library/sanitize/job_types/apply',
      headers: { authorization: `Bearer ${emp.accessToken}` },
      payload: { changes: [] },
    });
    expect(empApply.statusCode).toBe(403);

    // Apply room_types rename + recategorize
    const roomApply = await server.app.inject({
      method: 'POST',
      url: '/api/v1/library/sanitize/room_types/apply',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        changes: [
          {
            action: 'rename',
            targetId: roomId,
            suggestedCode: 'badrum',
            suggestedName: 'Badrum',
            suggestedCategory: 'residential',
          },
        ],
      },
    });
    expect(roomApply.statusCode).toBe(200);
    expect(roomApply.json()).toEqual({ updatedCount: 1, deactivatedCount: 0 });

    // Apply premise_types deactivate (job-type-named template)
    const tplApply = await server.app.inject({
      method: 'POST',
      url: '/api/v1/library/sanitize/premise_types/apply',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { changes: [{ action: 'deactivate', targetId: tplId }] },
    });
    expect(tplApply.statusCode).toBe(200);
    expect(tplApply.json()).toEqual({ updatedCount: 0, deactivatedCount: 1 });

    // Apply job_types category + RUT fix
    const jtApply = await server.app.inject({
      method: 'POST',
      url: '/api/v1/library/sanitize/job_types/apply',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        changes: [
          {
            action: 'recategorize',
            targetId: jtId,
            suggestedCategory: 'commercial',
            suggestedIsRutEligible: false,
          },
        ],
      },
    });
    expect(jtApply.statusCode).toBe(200);
    expect(jtApply.json()).toEqual({ updatedCount: 1, deactivatedCount: 0 });

    const rooms = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/room-blocks?lang=sv',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { roomBlocks: Array<{ id: string; code: string; name: string; category: string }> }
    ).roomBlocks;
    expect(rooms.find((r) => r.id === roomId)).toMatchObject({
      code: 'badrum',
      name: 'Badrum',
      category: 'residential',
    });

    const jts = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/job-types?lang=sv',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { jobTypes: Array<{ id: string; category: string; defaultIsRutEligible: boolean }> }
    ).jobTypes;
    expect(jts.find((j) => j.id === jtId)).toMatchObject({
      category: 'commercial',
      defaultIsRutEligible: false,
    });

    // Executable split on room_types: distributes item links, remaps template_blocks, deactivates compound room
    const item1Id = (
      (await server.app.inject({
        method: 'POST',
        url: '/api/v1/catalog-items',
        headers: { authorization: `Bearer ${admin.accessToken}` },
        payload: { code: 'sp_dusch', sourceLanguage: 'sv', sourceText: 'Rengör duschkabinen' },
      })).json() as { item: { id: string } }
    ).item.id;
    const item2Id = (
      (await server.app.inject({
        method: 'POST',
        url: '/api/v1/catalog-items',
        headers: { authorization: `Bearer ${admin.accessToken}` },
        payload: { code: 'sp_wc', sourceLanguage: 'sv', sourceText: 'Desinficera toalettstolen' },
      })).json() as { item: { id: string } }
    ).item.id;
    const comboId = (
      (await server.app.inject({
        method: 'POST',
        url: '/api/v1/room-blocks',
        headers: { authorization: `Bearer ${admin.accessToken}` },
        payload: { code: 'badrum_wc_combo', name: 'Badrum & WC', category: 'residential' },
      })).json() as { roomBlock: { id: string } }
    ).roomBlock.id;
    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${comboId}/item-links`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { links: [{ itemId: item1Id, sortOrder: 10 }, { itemId: item2Id, sortOrder: 20 }] },
    });

    const splitRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/library/sanitize/room_types/apply',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        changes: [
          {
            action: 'split',
            targetId: comboId,
            suggestedSplits: [
              { code: 'badrum_sp', name: 'Badrum', category: 'residential', itemIds: [item1Id] },
              { code: 'wc_sp', name: 'WC', category: 'residential', itemIds: [item2Id] },
            ],
          },
        ],
      },
    });
    expect(splitRes.statusCode).toBe(200);
    expect(splitRes.json()).toEqual({ updatedCount: 2, deactivatedCount: 1 });

    const afterSplit = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/room-blocks?lang=sv',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { roomBlocks: Array<{ id: string; code: string; isActive: boolean; linkedItemCount: number }> }
    ).roomBlocks;
    expect(afterSplit.find((r) => r.id === comboId)?.isActive).toBe(false);
    expect(afterSplit.find((r) => r.code === 'badrum_sp')?.linkedItemCount).toBe(1);
    expect(afterSplit.find((r) => r.code === 'wc_sp')?.linkedItemCount).toBe(1);
  });
});
