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

const SCHEMA = 'checklist_admin_settings_test';

describe('System Admin overview counts, HEMS_Econ config & sync run summaries (0018)', () => {
  let pool: Pool;
  let server: BuiltServer;
  const clock = new MutableClock('2026-12-20T12:00:00Z');
  const translator = new MockTranslationProvider();

  beforeAll(async () => {
    pool = createDbPool({ connectionString: loadTestDatabaseUrl(), schema: SCHEMA });
    await resetTestSchema(pool, SCHEMA);
    const mig = await runMigrations(pool, SCHEMA);
    expect(mig.applied).toContain('0018_tenant_hems_connection.sql');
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

  it('returns connected counts, guards & encrypts HEMS_Econ credentials, and returns sync run summaries', async () => {
    const admin = await seedTenantAndLogin(server, 'adm-co', 'admroot', 'sys_admin');
    const ol = await seedTenantAndLogin(server, 'adm-co', 'admops', 'ops_lead');

    // Create 2 customers (connect 1) and 2 employees (connect 1)
    const c1 = await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { name: 'Connected Cust' },
    });
    const c1Id = (c1.json() as { customer: { id: string } }).customer.id;
    await server.app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { name: 'Unconnected Cust' },
    });

    const e1 = await server.app.inject({
      method: 'POST',
      url: '/api/v1/employee-records',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { displayName: 'Connected Emp' },
    });
    const e1Id = (e1.json() as { employee: { id: string } }).employee.id;
    await server.app.inject({
      method: 'POST',
      url: '/api/v1/employee-records',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: { displayName: 'Unconnected Emp' },
    });

    await server.app.inject({
      method: 'POST',
      url: '/api/v1/auth/invite',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        username: 'dual.person',
        displayName: 'Dual Person',
        roles: ['customer', 'employee'],
        customerId: c1Id,
        employeeId: e1Id,
      },
    });

    const ovRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/admin/overview',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(ovRes.statusCode).toBe(200);
    const counts = (ovRes.json() as {
      counts: { customers: number; connectedCustomers: number; employees: number; connectedEmployees: number };
    }).counts;
    expect(counts.customers).toBe(2);
    expect(counts.connectedCustomers).toBe(1);
    expect(counts.employees).toBe(2);
    expect(counts.connectedEmployees).toBe(1);

    // RBAC: ops_lead cannot read or write HEMS settings
    expect((await server.app.inject({
      method: 'GET',
      url: '/api/v1/admin/settings/hems',
      headers: { authorization: `Bearer ${ol.accessToken}` },
    })).statusCode).toBe(403);
    expect((await server.app.inject({
      method: 'PUT',
      url: '/api/v1/admin/settings/hems',
      headers: { authorization: `Bearer ${ol.accessToken}` },
      payload: { host: '127.0.0.1', port: 1433, database: 'HEMS_Econ', user: 'sa', password: 'secret' },
    })).statusCode).toBe(403);

    // sys_admin saves HEMS settings; password encrypted at rest and never exposed
    const putRes = await server.app.inject({
      method: 'PUT',
      url: '/api/v1/admin/settings/hems',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        host: '192.168.2.99',
        port: 1433,
        database: 'HEMS_Econ',
        user: 'hems_reader',
        password: 'SuperSecretPassword!1',
        trustServerCertificate: true,
      },
    });
    expect(putRes.statusCode).toBe(200);
    const savedSettings = (putRes.json() as { settings: Record<string, unknown> }).settings;
    expect(savedSettings).toMatchObject({
      host: '192.168.2.99',
      port: 1433,
      database: 'HEMS_Econ',
      user: 'hems_reader',
      hasPassword: true,
      source: 'db',
    });
    expect('password' in savedSettings).toBe(false);

    const rawRow = await pool.query<{ hems_sql_password_enc: string }>(
      `SELECT hems_sql_password_enc FROM ${SCHEMA}.tenants WHERE slug = 'adm-co' LIMIT 1`,
    );
    const enc = rawRow.rows[0]!.hems_sql_password_enc;
    expect(enc).toBeTruthy();
    expect(enc).not.toContain('SuperSecretPassword!1');

    // Updating without password preserves encrypted password
    const patchRes = await server.app.inject({
      method: 'PUT',
      url: '/api/v1/admin/settings/hems',
      headers: { authorization: `Bearer ${admin.accessToken}` },
      payload: {
        host: '192.168.2.100',
        port: 1433,
        database: 'HEMS_Econ',
        user: 'hems_reader',
        trustServerCertificate: true,
      },
    });
    expect(patchRes.statusCode).toBe(200);
    const rawRow2 = await pool.query<{ hems_sql_password_enc: string }>(
      `SELECT hems_sql_password_enc FROM ${SCHEMA}.tenants WHERE slug = 'adm-co' LIMIT 1`,
    );
    expect(rawRow2.rows[0]!.hems_sql_password_enc).toBe(enc);

    // Sync runs endpoint exposes source + summary
    const tenantId = (await pool.query<{ id: string }>(
      `SELECT id FROM ${SCHEMA}.tenants WHERE slug = 'adm-co' LIMIT 1`,
    )).rows[0]!.id;
    await pool.query(
      `INSERT INTO ${SCHEMA}.sync_runs (tenant_id, external_source, dry_run, status, summary) VALUES ($1, 'hems_econ', true, 'succeeded', $2::jsonb)`,
      [tenantId, JSON.stringify({ customers: { total: 2, active: 2, inactive: 0, upserted: 2 } })],
    );
    const runsRes = await server.app.inject({
      method: 'GET',
      url: '/api/v1/sync/runs',
      headers: { authorization: `Bearer ${admin.accessToken}` },
    });
    expect(runsRes.statusCode).toBe(200);
    const firstRun = (runsRes.json() as { runs: Array<{ source: string; summary: { customers: { total: number } } }> }).runs[0]!;
    expect(firstRun.source).toBe('hems_econ');
    expect(firstRun.summary.customers.total).toBe(2);
  });
});
