import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { validateSchemaName } from './client.js';

export interface MigrationResult {
  schema: string;
  applied: string[];
  skipped: string[];
}

function getMigrationsDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '..', 'migrations');
}

export async function runMigrations(
  pool: Pool,
  schema: string,
  migrationsDir: string = getMigrationsDir(),
): Promise<MigrationResult> {
  const safeSchema = validateSchemaName(schema);
  const client = await pool.connect();
  const applied: string[] = [];
  const skipped: string[] = [];

  try {
    await client.query(`CREATE SCHEMA IF NOT EXISTS "${safeSchema}"`);
    await client.query(`SET search_path TO "${safeSchema}"`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const existingRows = await client.query<{ id: string }>('SELECT id FROM _migrations');
    const existing = new Set(existingRows.rows.map((r) => r.id));

    const entries = await fs.readdir(migrationsDir);
    const sqlFiles = entries.filter((f) => f.endsWith('.sql')).sort();

    for (const file of sqlFiles) {
      if (existing.has(file)) {
        skipped.push(file);
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO _migrations (id) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    return { schema: safeSchema, applied, skipped };
  } finally {
    client.release();
  }
}

export async function resetTestSchema(pool: Pool, schema: string): Promise<void> {
  const safeSchema = validateSchemaName(schema);
  if (!safeSchema.endsWith('_test')) {
    throw new Error(
      `Refusing to reset schema "${safeSchema}": only schemas ending with "_test" may be reset`,
    );
  }

  const client = await pool.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS "${safeSchema}" CASCADE`);
    await client.query(`CREATE SCHEMA "${safeSchema}"`);
  } finally {
    client.release();
  }
}
