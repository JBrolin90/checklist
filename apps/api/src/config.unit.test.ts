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
});
