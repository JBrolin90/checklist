import { Pool, type PoolConfig } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as coreSchema from './schema/core.js';
import * as checklistSchema from './schema/checklist.js';
import * as systemSchema from './schema/system.js';

export const dbSchema = {
  ...coreSchema,
  ...checklistSchema,
  ...systemSchema,
};

export type ChecklistDb = NodePgDatabase<typeof dbSchema>;

const SCHEMA_NAME_RE = /^[a-z_][a-z0-9_]*$/;

export function validateSchemaName(schema: string): string {
  if (!SCHEMA_NAME_RE.test(schema)) {
    throw new Error(
      `Invalid PostgreSQL schema name "${schema}": must match ${SCHEMA_NAME_RE.source}`,
    );
  }
  return schema;
}

export interface DbPoolOptions {
  connectionString: string;
  schema?: string;
  max?: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
}

export function createDbPool(options: DbPoolOptions): Pool {
  const safeSchema = validateSchemaName(options.schema ?? 'public');
  const poolConfig: PoolConfig = {
    connectionString: options.connectionString,
    max: options.max ?? 10,
    idleTimeoutMillis: options.idleTimeoutMillis ?? 30_000,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 10_000,
    options: `-c search_path=${safeSchema}`,
  };
  return new Pool(poolConfig);
}

export function createDb(pool: Pool): ChecklistDb {
  return drizzle(pool, { schema: dbSchema });
}
