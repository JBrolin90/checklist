import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Command } from 'commander';
import { createAuthRepo, createDb, createDbPool, runMigrations } from '@checklist/db';
import { generateOralOtp, hashOtp } from '@checklist/shared/otp';
import type { OutputWriter } from './api-commands.js';

function loadRootEnv(): Record<string, string> {
  const result: Record<string, string> = {};
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '.env'),
  ];
  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx <= 0) continue;
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!(k in result)) result[k] = v;
    }
    break;
  }
  return result;
}

function requireDatabaseUrl(): string {
  const fileEnv = loadRootEnv();
  const url = (process.env['DATABASE_URL'] ?? fileEnv['DATABASE_URL'])?.trim();
  if (!url) {
    throw new Error('DATABASE_URL environment variable (or root .env) is required for local DB commands.');
  }
  return url;
}

function resolveSchema(schemaFlag?: string): string {
  const fileEnv = loadRootEnv();
  return (schemaFlag ?? process.env['DATABASE_SCHEMA'] ?? fileEnv['DATABASE_SCHEMA'] ?? 'public').trim();
}

export function registerLocalCommands(
  program: Command,
  out: OutputWriter = (line) => console.log(line),
): void {
  program
    .command('migrate')
    .description('Apply PostgreSQL SQL migrations to the configured DATABASE_SCHEMA')
    .option('--schema <schema>', 'Target PostgreSQL schema (overrides DATABASE_SCHEMA)')
    .action(async (opts: { schema?: string }) => {
      const connectionString = requireDatabaseUrl();
      const schema = resolveSchema(opts.schema);
      const pool = createDbPool({ connectionString, schema });

      try {
        const result = await runMigrations(pool, schema);
        out(
          JSON.stringify(
            {
              schema: result.schema,
              applied: result.applied,
              skipped: result.skipped,
            },
            null,
            2,
          ),
        );
      } finally {
        await pool.end();
      }
    });

  program
    .command('bootstrap-admin')
    .description('Create initial tenant + sys_admin user directly in PostgreSQL and print an oral 8-char OTP')
    .option('--schema <schema>', 'Target PostgreSQL schema (overrides DATABASE_SCHEMA)')
    .option('--tenant-slug <slug>', 'Initial tenant slug', 'default')
    .option('--tenant-name <name>', 'Initial tenant display name', 'Default Organization')
    .option('--username <username>', 'Initial sys_admin username', 'sysadmin')
    .option('--display-name <name>', 'Initial sys_admin display name', 'System Administrator')
    .option('--otp-hours <hours>', 'OTP validity window in hours', '48')
    .action(
      async (opts: {
        schema?: string;
        tenantSlug: string;
        tenantName: string;
        username: string;
        displayName: string;
        otpHours: string;
      }) => {
        const connectionString = requireDatabaseUrl();
        const schema = resolveSchema(opts.schema);
        const otpHours = Number.parseInt(opts.otpHours, 10);
        if (!Number.isFinite(otpHours) || otpHours <= 0 || otpHours > 168) {
          throw new Error('--otp-hours must be an integer between 1 and 168');
        }

        const pool = createDbPool({ connectionString, schema });
        try {
          const db = createDb(pool);
          const authRepo = createAuthRepo(db);

          const existingTenant = await authRepo.findTenantBySlug(opts.tenantSlug);
          const tenant =
            existingTenant ??
            (await authRepo.createTenant({
              slug: opts.tenantSlug,
              name: opts.tenantName,
              defaultLanguage: 'en',
            }));

          const existingUser = await authRepo.findUserByUsername(tenant.id, opts.username);
          const user =
            existingUser ??
            (await authRepo.createUser(tenant.id, {
              username: opts.username,
              displayName: opts.displayName,
              role: 'sys_admin',
            }));

          const otp = generateOralOtp();
          const expiresAt = new Date(Date.now() + otpHours * 60 * 60 * 1000);
          await authRepo.createActivationOtp(tenant.id, {
            userId: user.id,
            otpHash: hashOtp(otp),
            expiresAt,
          });

          out(
            JSON.stringify(
              {
                schema,
                tenantId: tenant.id,
                tenantSlug: tenant.slug,
                userId: user.id,
                username: user.username,
                role: user.role,
                otp,
                expiresAt: expiresAt.toISOString(),
              },
              null,
              2,
            ),
          );
        } finally {
          await pool.end();
        }
      },
    );
}
