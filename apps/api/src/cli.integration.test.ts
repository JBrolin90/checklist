import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbPool, resetTestSchema } from '@checklist/db';
import { InMemoryStorageProvider } from '@checklist/storage';
import { createProgram } from '@checklist/cli';
import { buildServer, type BuiltServer } from './server.js';
import { loadTestDatabaseUrl, MockTranslationProvider } from './test-helpers.js';

const CLI_TEST_SCHEMA = 'checklist_cli_test';

/**
 * Live CLI-to-API contract integration test (zero mocked HTTP URLs).
 * Runs every real `checklist-admin` CLI command against a live Fastify server
 * backed by the PostgreSQL `checklist_test` schema so route/payload drift is caught immediately.
 */
describe('checklist-admin CLI <-> live Fastify API integration', () => {
  const databaseUrl = loadTestDatabaseUrl();
  let server: BuiltServer;
  let baseUrl: string;
  let tmpDir: string;
  let tokenFilePath: string;
  let syncCalls = 0;

  async function runCli(args: string[]): Promise<string> {
    const lines: string[] = [];
    const program = createProgram({
      clientOptions: { baseUrl, tokenPath: tokenFilePath },
      out: (line) => lines.push(line),
    });
    await program.parseAsync(['node', 'checklist-admin', ...args]);
    return lines.join('\n');
  }

  beforeAll(async () => {
    const setupPool = createDbPool({ connectionString: databaseUrl, schema: CLI_TEST_SCHEMA });
    await resetTestSchema(setupPool, CLI_TEST_SCHEMA);
    await setupPool.end();

    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'checklist-cli-int-'));
    tokenFilePath = path.join(tmpDir, 'token.json');

    server = await buildServer({
      config: { databaseUrl, databaseSchema: CLI_TEST_SCHEMA, port: 0, host: '127.0.0.1' },
      translationProvider: new MockTranslationProvider(),
      storageProvider: new InMemoryStorageProvider(),
      masterDataSyncProvider: {
        async sync(_tenantId, options) {
          syncCalls++;
          return {
            dryRun: options.dryRun,
            summary: { source: 'hems_econ', dryRun: options.dryRun, jobTypes: { total: 17 } },
          };
        },
      },
      logger: false,
    });
    baseUrl = await server.app.listen({ port: 0, host: '127.0.0.1' });
  }, 30_000);

  afterAll(async () => {
    await server?.close();
    if (tmpDir) await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('runs local migrate + bootstrap-admin (.env auto-load) and all live Admin API commands', async () => {
    const prevDbUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    let bootstrapOtp = '';
    try {
      const migrateOut = JSON.parse(await runCli(['migrate', '--schema', CLI_TEST_SCHEMA])) as {
        schema: string;
        applied: string[];
      };
      expect(migrateOut.schema).toBe(CLI_TEST_SCHEMA);
      expect(migrateOut.applied).toContain('0001_initial.sql');

      const bootOut = JSON.parse(
        await runCli([
          'bootstrap-admin',
          '--schema',
          CLI_TEST_SCHEMA,
          '--tenant-slug',
          'default',
          '--tenant-name',
          'CLI Integration Org',
          '--username',
          'sysadmin',
          '--display-name',
          'Sys Admin',
        ]),
      ) as { username: string; role: string; otp: string };
      expect(bootOut.username).toBe('sysadmin');
      expect(bootOut.role).toBe('sys_admin');
      expect(bootOut.otp).toHaveLength(8);
      bootstrapOtp = bootOut.otp;
    } finally {
      if (prevDbUrl !== undefined) process.env.DATABASE_URL = prevDbUrl;
    }

    const healthOut = JSON.parse(await runCli(['health'])) as { status: string };
    expect(healthOut.status).toBe('ok');

    const activateOut = await runCli(['activate', 'sysadmin', bootstrapOtp, 'AdminPass123!']);
    expect(activateOut).toContain('Activated and logged in as sysadmin (sys_admin)');

    const loginOut = await runCli(['login', 'sysadmin', 'AdminPass123!']);
    expect(loginOut).toContain('Logged in as sysadmin (sys_admin)');

    const inviteOut = JSON.parse(
      await runCli(['invite-user', 'opslead', 'Operations Lead', 'ops_lead', '--lang', 'sv']),
    ) as { userId: string; username: string; otp: string; expiresAt: string };
    expect(inviteOut.username).toBe('opslead');
    expect(inviteOut.otp).toHaveLength(8);

    const usersOut = JSON.parse(await runCli(['list-users'])) as { users: Array<{ username: string }> };
    expect(usersOut.users.map((u) => u.username)).toEqual(expect.arrayContaining(['sysadmin', 'opslead']));

    const customersOut = JSON.parse(await runCli(['list-customers'])) as { customers: unknown[] };
    expect(Array.isArray(customersOut.customers)).toBe(true);

    const jobTypesOut = JSON.parse(await runCli(['list-job-types'])) as { jobTypes: unknown[] };
    expect(Array.isArray(jobTypesOut.jobTypes)).toBe(true);

    const syncOut = JSON.parse(await runCli(['sync-hems', '--dry-run'])) as {
      result: { dryRun: boolean };
    };
    expect(syncOut.result.dryRun).toBe(true);
    expect(syncCalls).toBe(1);

    const retentionOut = JSON.parse(await runCli(['run-retention', '--dry-run'])) as {
      summary: { dryRun: boolean };
    };
    expect(retentionOut.summary.dryRun).toBe(true);

    const deactivateOut = JSON.parse(await runCli(['deactivate-user', inviteOut.userId])) as {
      user: { isActive: boolean };
    };
    expect(deactivateOut.user.isActive).toBe(false);
  });
});
