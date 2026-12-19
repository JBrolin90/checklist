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

const SCHEMA = 'checklist_job_types_test';

describe('Job Types inheritance, aliases, editingLanguage, and soft-delete', () => {
  let pool: Pool;
  let server: BuiltServer;
  const clock = new MutableClock('2026-05-01T08:00:00Z');
  const translator = new MockTranslationProvider();

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: SCHEMA });
    await resetTestSchema(pool, SCHEMA);
    const mig = await runMigrations(pool, SCHEMA);
    expect(mig.applied).toContain('0010_job_type_inheritance_and_aliases.sql');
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

  it('supports aliases, single-parent inheritance with cycle guard, manual EN edits, and soft-delete', async () => {
    const admin = await seedTenantAndLogin(server, 'jt-inh-co', 'jtadmin', 'sys_admin');
    const emp = await seedTenantAndLogin(server, 'jt-inh-co', 'jtemp', 'employee');

    const parentRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/job-types',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        code: 'storstadning',
        name: 'Storstädning',
        category: 'residential',
        aliases: ['Vårstädning', 'Julstädning', ' vårstädning '],
        defaultHourlyRateOre: 64_000,
      },
    });
    expect(parentRes.statusCode).toBe(201);
    const parent = (parentRes.json() as { jobType: { id: string; aliases: string[] } }).jobType;
    expect(parent.aliases).toEqual(['Vårstädning', 'Julstädning']);

    const childRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/job-types',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        code: 'varstadning',
        name: 'Vårstädning',
        parentJobTypeId: parent.id,
        category: 'residential',
      },
    });
    expect(childRes.statusCode).toBe(201);
    const child = (childRes.json() as { jobType: { id: string; parentJobTypeId: string } }).jobType;
    expect(child.parentJobTypeId).toBe(parent.id);

    // Self-parenting and cycles are rejected with 400
    const selfRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/job-types/${parent.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { parentJobTypeId: parent.id },
    });
    expect(selfRes.statusCode).toBe(400);

    const cycleRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/job-types/${parent.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { parentJobTypeId: child.id },
    });
    expect(cycleRes.statusCode).toBe(400);

    // Manual EN edit writes to translation_cache without overwriting SV name
    const patchEn = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/job-types/${parent.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        editingLanguage: 'en',
        name: 'Deep Cleaning',
        aliases: ['Vårstädning', 'Julstädning', 'Påskstädning'],
      },
    });
    expect(patchEn.statusCode).toBe(200);

    const listEn = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/job-types?lang=en',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as {
        jobTypes: Array<{
          id: string;
          name: string;
          translatedName: string;
          aliases: string[];
          linkedTemplateCount: number;
        }>;
      }
    ).jobTypes.find((jt) => jt.id === parent.id);
    expect(listEn).toMatchObject({
      name: 'Storstädning',
      translatedName: 'Deep Cleaning',
      aliases: ['Vårstädning', 'Julstädning', 'Påskstädning'],
      linkedTemplateCount: 0,
    });

    // DELETE enforces 403 for employee and soft-deactivates
    const delForbidden = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/job-types/${child.id}`,
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(delForbidden.statusCode).toBe(403);

    const delRes = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/job-types/${child.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json()).toMatchObject({ deleted: true, jobTypeId: child.id });

    const afterDel = (
      (await server.app.inject({
        method: 'GET',
        url: '/api/v1/job-types?lang=sv',
        headers: { authorization: `Bearer ${admin.accessToken}` },
      })).json() as { jobTypes: Array<{ id: string; isActive: boolean }> }
    ).jobTypes.find((jt) => jt.id === child.id);
    expect(afterDel?.isActive).toBe(false);
  });
});
