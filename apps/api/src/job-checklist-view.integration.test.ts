import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { createDbPool, resetTestSchema, runMigrations } from '@checklist/db';
import type { JobDto } from '@checklist/shared';
import { buildServer, type BuiltServer } from './server.js';
import {
  loadTestDatabaseUrl,
  MockTranslationProvider,
  MutableClock,
  seedTenantAndLogin,
} from './test-helpers.js';

const SCHEMA = 'checklist_job_view_test';

describe('Ops Lead job checklist modal & active/today scope', () => {
  let pool: Pool;
  let server: BuiltServer;
  const clock = new MutableClock('2026-12-19T10:00:00Z');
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

  it('lists scheduled/ongoing/today completed jobs and resolves library room links + overrides', async () => {
    const ops = await seedTenantAndLogin(server, 'jv-co', 'jvops', 'ops_lead');
    const emp = await seedTenantAndLogin(server, 'jv-co', 'jvemp', 'employee');

    const jtRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/job-types',
      headers: { authorization: `Bearer ${ops.accessToken}` },
      payload: { code: 'hemstadning', name: 'Hemstädning' },
    });
    const jobTypeId = (jtRes.json() as { jobType: { id: string } }).jobType.id;

    const cRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${ops.accessToken}` },
      payload: { name: 'Klara Holm', defaultJobTypeId: jobTypeId, defaultSiteName: 'Parkgatan 4' },
    });
    const { site } = cRes.json() as { site: { id: string } };

    // Create room block + 3 catalog items (default, excluded, added)
    const rbRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${ops.accessToken}` },
      payload: { code: 'kitchen_jv', name: 'Kök' },
    });
    const rbId = (rbRes.json() as { roomBlock: { id: string } }).roomBlock.id;

    const makeItem = async (code: string, sourceText: string) => {
      const res = await server.app.inject({
        method: 'POST',
        url: '/api/v1/catalog-items',
        headers: { authorization: `Bearer ${ops.accessToken}` },
        payload: { code, sourceLanguage: 'sv', sourceText, estimatedMinutes: 15 },
      });
      return (res.json() as { item: { id: string } }).item.id;
    };
    const keepId = await makeItem('wipe_counter', 'Torka bänkskiva');
    const dropId = await makeItem('mop_floor', 'Moppa golv');
    const addId = await makeItem('clean_microwave', 'Rengör mikrovågsugn');

    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/room-blocks/${rbId}/item-links`,
      headers: { authorization: `Bearer ${ops.accessToken}` },
      payload: {
        links: [
          { itemId: keepId, sortOrder: 10, isActive: true },
          { itemId: dropId, sortOrder: 20, isActive: true },
        ],
      },
    });

    const roomRes = await server.app.inject({
      method: 'POST',
      url: `/api/v1/sites/${site.id}/rooms`,
      headers: { authorization: `Bearer ${ops.accessToken}` },
      payload: { roomBlockId: rbId, label: 'Kök', floor: 0 },
    });
    const roomId = (roomRes.json() as { room: { id: string } }).room.id;

    // Exclude mop_floor and add clean_microwave on this specific room
    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/sites/${site.id}/rooms/${roomId}/items/${dropId}`,
      headers: { authorization: `Bearer ${ops.accessToken}` },
      payload: { action: 'exclude' },
    });
    await server.app.inject({
      method: 'PUT',
      url: `/api/v1/sites/${site.id}/rooms/${roomId}/items/${addId}`,
      headers: { authorization: `Bearer ${ops.accessToken}` },
      payload: { action: 'add' },
    });

    const createJob = async (scheduledDate: string) => {
      const res = await server.app.inject({
        method: 'POST',
        url: '/api/v1/jobs',
        headers: { authorization: `Bearer ${ops.accessToken}` },
        payload: {
          siteId: site.id,
          jobTypeId,
          scheduledDate,
          employeeUserIds: [emp.userId],
        },
      });
      expect(res.statusCode).toBe(201);
      return (res.json() as { job: { id: string } }).job.id;
    };

    const futureJobId = await createJob('2026-12-22');
    const todayCompletedId = await createJob('2026-12-19');
    const yesterdayCompletedId = await createJob('2026-12-18');
    const ongoingId = await createJob('2026-12-19');

    await pool.query(`UPDATE ${SCHEMA}.jobs SET status = 'completed' WHERE id = $1`, [todayCompletedId]);
    await pool.query(`UPDATE ${SCHEMA}.jobs SET status = 'completed' WHERE id = $1`, [yesterdayCompletedId]);
    await pool.query(`UPDATE ${SCHEMA}.jobs SET status = 'in_progress' WHERE id = $1`, [ongoingId]);

    // scope=active returns scheduled, in_progress, and today's completed — NOT yesterday's completed
    const listRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/jobs?scope=active',
      headers: { authorization: `Bearer ${ops.accessToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    const ids = (listRes.json() as { jobs: Array<{ id: string }> }).jobs.map((j) => j.id);
    expect(ids).toContain(futureJobId);
    expect(ids).toContain(todayCompletedId);
    expect(ids).toContain(ongoingId);
    expect(ids).not.toContain(yesterdayCompletedId);

    // Ops Lead fetches job detail checklist in English
    const detailRes = await server.app.inject({
      method: 'GET',
      url: `/api/v1/jobs/${futureJobId}?lang=en`,
      headers: { authorization: `Bearer ${ops.accessToken}` },
    });
    expect(detailRes.statusCode).toBe(200);
    const job = (detailRes.json() as { job: JobDto }).job;
    const itemKeys = (job.items ?? []).map((i) => i.itemKey);
    expect(itemKeys.some((k) => k.endsWith('wipe_counter'))).toBe(true);
    expect(itemKeys.some((k) => k.endsWith('clean_microwave'))).toBe(true);
    expect(itemKeys.some((k) => k.endsWith('mop_floor'))).toBe(false);
    expect(
      (job.items ?? []).find((i) => i.itemKey.endsWith('wipe_counter'))?.translatedText,
    ).toContain('Torka bänkskiva');
  });
});
