import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, createDbPool } from './client.js';
import { resetTestSchema, runMigrations } from './migrate.js';
import { createAuthRepo } from './repos/auth-repo.js';

const ROLES_TEST_SCHEMA = 'checklist_db_roles_test';

function resolveDbUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    '.env',
  );
  if (fs.existsSync(envPath)) {
    const match = fs.readFileSync(envPath, 'utf8').match(/^DATABASE_URL=(.+)$/m);
    if (match?.[1]) return match[1].trim().replace(/^['"]|['"]$/g, '');
  }
  throw new Error('DATABASE_URL required for DB integration test');
}

describe('@checklist/db multi-role PostgreSQL integration', () => {
  const pool = createDbPool({ connectionString: resolveDbUrl(), schema: ROLES_TEST_SCHEMA });
  const db = createDb(pool);
  const authRepo = createAuthRepo(db);

  beforeAll(async () => {
    await resetTestSchema(pool, ROLES_TEST_SCHEMA);
    await runMigrations(pool, ROLES_TEST_SCHEMA);
  }, 20_000);

  afterAll(async () => {
    await pool.end();
  });

  it('persists roles[], queries by ANY(roles), and updates roles cleanly', async () => {
    const tenant = await authRepo.createTenant({ slug: 'roles-org', name: 'Roles Org' });
    const multi = await authRepo.createUser(tenant.id, {
      username: 'ops.emp',
      displayName: 'Ops Employee',
      role: 'ops_lead',
      roles: ['ops_lead', 'employee'],
    });
    expect(multi.role).toBe('ops_lead');
    expect(multi.roles).toEqual(['ops_lead', 'employee']);

    const employees = await authRepo.listUsers(tenant.id, 'employee');
    expect(employees.map((u) => u.username)).toContain('ops.emp');

    const updated = await authRepo.updateUserRoles(tenant.id, multi.id, {
      role: 'sys_admin',
      roles: ['sys_admin', 'ops_lead', 'employee'],
    });
    expect(updated?.role).toBe('sys_admin');
    expect(updated?.roles).toEqual(['sys_admin', 'ops_lead', 'employee']);

    const admins = await authRepo.listUsers(tenant.id, 'sys_admin');
    expect(admins.map((u) => u.username)).toContain('ops.emp');
  });
});
