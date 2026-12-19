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

const SCHEMA = 'checklist_schedules_test';

describe('Site / Premise recurring schedules API', () => {
  let pool: Pool;
  let server: BuiltServer;
  const clock = new MutableClock('2026-05-01T08:00:00Z');
  const translator = new MockTranslationProvider();

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: SCHEMA });
    await resetTestSchema(pool, SCHEMA);
    const mig = await runMigrations(pool, SCHEMA);
    expect(mig.applied).toContain('0012_site_schedules.sql');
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

  it('supports CRUD for multiple schedule patterns with RBAC guard', async () => {
    const admin = await seedTenantAndLogin(server, 'sch-co', 'schadmin', 'sys_admin');
    const emp = await seedTenantAndLogin(server, 'sch-co', 'schemp', 'employee');

    const cRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { name: 'Schedule Customer', defaultSiteName: 'Main Home' },
    });
    const { site } = cRes.json() as { site: { id: string } };

    const empRecRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/employee-records',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { displayName: 'Anna Cleaner' },
    });
    const empRecId = (empRecRes.json() as { employee: { id: string } }).employee.id;

    // Employee role cannot read or mutate schedules
    const forbiddenGet = await server.app.inject({
      method: 'GET',
      url: '/api/v1/site-schedules',
      headers: { authorization: `Bearer ${emp.accessToken}` },
    });
    expect(forbiddenGet.statusCode).toBe(403);

    // Create every_n_weeks rule
    const r1Res = await server.app.inject({
      method: 'POST',
      url: `/api/v1/sites/${site.id}/schedules`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        scheduleKind: 'every_n_weeks',
        intervalValue: 2,
        weekdays: [4],
        defaultDurationMinutes: 180,
        defaultEmployeeId: empRecId,
        anchorDate: '2026-11-26',
      },
    });
    expect(r1Res.statusCode).toBe(201);
    const r1 = (r1Res.json() as { schedule: { id: string; defaultEmployeeName: string } }).schedule;
    expect(r1.defaultEmployeeName).toBe('Anna Cleaner');

    // Create nth_weekday_of_month rule on same premise
    const r2Res = await server.app.inject({
      method: 'POST',
      url: `/api/v1/sites/${site.id}/schedules`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        scheduleKind: 'nth_weekday_of_month',
        intervalValue: 1,
        weekOfMonth: 2,
        weekdays: [2],
        defaultDurationMinutes: 240,
      },
    });
    expect(r2Res.statusCode).toBe(201);
    const r2Id = (r2Res.json() as { schedule: { id: string } }).schedule.id;

    // List all rules for site
    const listRes = await server.app.inject({
      method: 'GET',
      url: `/api/v1/sites/${site.id}/schedules`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    expect((listRes.json() as { schedules: unknown[] }).schedules).toHaveLength(2);

    // Update rule
    const patchRes = await server.app.inject({
      method: 'PATCH',
      url: `/api/v1/site-schedules/${r2Id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { weekOfMonth: -1, defaultDurationMinutes: 300 },
    });
    expect(patchRes.statusCode).toBe(200);
    expect((patchRes.json() as { schedule: { weekOfMonth: number; defaultDurationMinutes: number } }).schedule).toMatchObject({
      weekOfMonth: -1,
      defaultDurationMinutes: 300,
    });

    // Delete rule
    const delRes = await server.app.inject({
      method: 'DELETE',
      url: `/api/v1/site-schedules/${r1.id}`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json()).toMatchObject({ deleted: true, scheduleId: r1.id });
  });

  it('populates default site rooms from a premise type template (idempotent unless replace=true)', async () => {
    const admin = await seedTenantAndLogin(server, 'pop-co', 'popadmin', 'sys_admin');
    const cRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { name: 'Villa Family', customerType: 'private', defaultSiteName: 'Villa' },
    });
    const { site } = cRes.json() as { site: { id: string } };

    const rbRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/room-blocks',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { code: 'sovrum_pop', name: 'Sovrum', category: 'residential', baseMinutes: 10 },
    });
    const roomBlockId = (rbRes.json() as { roomBlock: { id: string } }).roomBlock.id;

    const tplRes = await server.app.inject({
      method: 'POST',
      url: '/api/v1/templates',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        name: '3 ROK',
        category: 'residential',
        defaultSourceLanguage: 'sv',
        items: [],
        blocks: [{ roomBlockId, defaultQuantity: 2, sortOrder: 10 }],
      },
    });
    const templateId = (tplRes.json() as { template: { id: string } }).template.id;

    const first = await server.app.inject({
      method: 'POST',
      url: `/api/v1/sites/${site.id}/rooms/populate-from-template`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { templateId },
    });
    expect(first.statusCode).toBe(201);
    const firstBody = first.json() as { skipped: boolean; createdCount: number; rooms: Array<{ label: string }> };
    expect(firstBody.skipped).toBe(false);
    expect(firstBody.createdCount).toBe(2);
    expect(firstBody.rooms.map((r) => r.label)).toEqual(['Sovrum 1', 'Sovrum 2']);

    // Second call skips without overwriting customized rooms
    const second = await server.app.inject({
      method: 'POST',
      url: `/api/v1/sites/${site.id}/rooms/populate-from-template`,
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { templateId },
    });
    expect(second.statusCode).toBe(200);
    expect((second.json() as { skipped: boolean }).skipped).toBe(true);
  });
});
