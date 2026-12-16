import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig HEMS_SQL environment parsing', () => {
  const keys = [
    'HEMS_SQL_HOST',
    'HEMS_SQL_PORT',
    'HEMS_SQL_DATABASE',
    'HEMS_SQL_USER',
    'HEMS_SQL_PASSWORD',
    'HEMS_SQL_TRUST_CERT',
    'LLM_FALLBACK_BASE_URL',
    'LLM_FALLBACK_MODEL',
    'LLM_FALLBACK_API_KEY',
    'LLM_FALLBACK_TIMEOUT_MS',
  ] as const;

  const saved: Record<string, string | undefined> = {};
  for (const k of keys) saved[k] = process.env[k];

  afterEach(() => {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it('builds hemsSql config when host, user, and password are provided', () => {
    process.env.HEMS_SQL_HOST = '192.168.2.9';
    process.env.HEMS_SQL_PORT = '1433';
    process.env.HEMS_SQL_DATABASE = 'HEMS_Econ';
    process.env.HEMS_SQL_USER = 'sa_readonly';
    process.env.HEMS_SQL_PASSWORD = 'secret';
    process.env.HEMS_SQL_TRUST_CERT = 'true';

    const cfg = loadConfig();
    expect(cfg.hemsSql).toEqual({
      host: '192.168.2.9',
      port: 1433,
      database: 'HEMS_Econ',
      user: 'sa_readonly',
      password: 'secret',
      trustServerCertificate: true,
    });
  });

  it('omits hemsSql when required credentials are explicitly empty', () => {
    process.env.HEMS_SQL_HOST = '';
    process.env.HEMS_SQL_USER = '';
    process.env.HEMS_SQL_PASSWORD = '';

    const cfg = loadConfig();
    expect(cfg.hemsSql).toBeUndefined();
  });

  it('builds llmFallback config when fallback baseUrl and model are set and omits when empty', () => {
    process.env.LLM_FALLBACK_BASE_URL = 'https://openrouter.ai/api/v1';
    process.env.LLM_FALLBACK_MODEL = 'qwen/qwen4-35b-a3b';
    process.env.LLM_FALLBACK_API_KEY = 'or-key-123';
    process.env.LLM_FALLBACK_TIMEOUT_MS = '75000';

    const withFallback = loadConfig();
    expect(withFallback.llmFallback).toEqual({
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'qwen/qwen4-35b-a3b',
      apiKey: 'or-key-123',
      timeoutMs: 75_000,
    });

    process.env.LLM_FALLBACK_BASE_URL = '';
    process.env.LLM_FALLBACK_MODEL = '';
    const withoutFallback = loadConfig();
    expect(withoutFallback.llmFallback).toBeUndefined();
  });
});
