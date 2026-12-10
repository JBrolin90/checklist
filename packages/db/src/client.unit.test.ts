import { describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { validateSchemaName } from './client.js';
import { resetTestSchema } from './migrate.js';

describe('validateSchemaName', () => {
  it('accepts valid lowercase PostgreSQL schema names', () => {
    expect(validateSchemaName('public')).toBe('public');
    expect(validateSchemaName('checklist_v2')).toBe('checklist_v2');
    expect(validateSchemaName('checklist_test')).toBe('checklist_test');
    expect(validateSchemaName('_internal_1')).toBe('_internal_1');
  });

  it('rejects invalid or SQL-injection schema names', () => {
    expect(() => validateSchemaName('')).toThrow(/Invalid PostgreSQL schema name/);
    expect(() => validateSchemaName('1abc')).toThrow(/Invalid PostgreSQL schema name/);
    expect(() => validateSchemaName('ChecklistV2')).toThrow(/Invalid PostgreSQL schema name/);
    expect(() => validateSchemaName('checklist-test')).toThrow(/Invalid PostgreSQL schema name/);
    expect(() => validateSchemaName('public; DROP TABLE users;--')).toThrow(
      /Invalid PostgreSQL schema name/,
    );
  });
});

describe('resetTestSchema safety guard', () => {
  const dummyPool = {} as Pool;

  it('refuses to reset non-test schemas such as public or checklist_v2', async () => {
    await expect(resetTestSchema(dummyPool, 'public')).rejects.toThrow(/only schemas ending with "_test"/);
    await expect(resetTestSchema(dummyPool, 'checklist_v2')).rejects.toThrow(
      /only schemas ending with "_test"/,
    );
    await expect(resetTestSchema(dummyPool, 'checklist_test_prod')).rejects.toThrow(
      /only schemas ending with "_test"/,
    );
  });

  it('rejects invalid schema names before touching the pool', async () => {
    await expect(resetTestSchema(dummyPool, 'bad;name_test')).rejects.toThrow(
      /Invalid PostgreSQL schema name/,
    );
  });
});
