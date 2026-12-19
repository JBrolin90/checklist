import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface ApiConfig {
  port: number;
  host: string;
  nodeEnv: string;
  databaseUrl: string;
  databaseSchema: string;
  jwtSecret: string;
  refreshSecret: string;
  llmBaseUrl: string;
  llmModel: string;
  llmApiKey: string;
  llmTimeoutMs: number;
  llmMaxTokens: number;
  llmFallback?: {
    baseUrl: string;
    model: string;
    apiKey: string;
    timeoutMs: number;
  };
  photoStorageDir: string;
  retentionWarnMonths: number;
  retentionInactivateMonths: number;
  retentionPurgeYears: number;
  enableRetentionTimer: boolean;
  hemsSql?: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
    trustServerCertificate: boolean;
  };
}

function loadDotEnvFile(): Record<string, string> {
  const result: Record<string, string> = {};
  const candidatePaths = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '.env'),
  ];

  for (const filePath of candidatePaths) {
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx <= 0) continue;
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!(key in result)) {
        result[key] = val;
      }
    }
    break;
  }
  return result;
}

function envStr(fileEnv: Record<string, string>, key: string, fallback: string): string {
  return process.env[key] ?? fileEnv[key] ?? fallback;
}

function envInt(fileEnv: Record<string, string>, key: string, fallback: number): number {
  const raw = process.env[key] ?? fileEnv[key];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(overrides: Partial<ApiConfig> = {}): ApiConfig {
  const fileEnv = loadDotEnvFile();
  return {
    port: envInt(fileEnv, 'PORT', 3001),
    host: envStr(fileEnv, 'HOST', '0.0.0.0'),
    nodeEnv: envStr(fileEnv, 'NODE_ENV', 'development'),
    databaseUrl: envStr(
      fileEnv,
      'DATABASE_URL',
      'postgres://checklist:checklist@127.0.0.1:5432/checklist',
    ),
    databaseSchema: envStr(fileEnv, 'DATABASE_SCHEMA', 'checklist_v2'),
    jwtSecret: envStr(
      fileEnv,
      'AUTH_JWT_SECRET',
      'dev-only-change-in-production-jwt-secret-min-32-chars',
    ),
    refreshSecret: envStr(
      fileEnv,
      'AUTH_REFRESH_SECRET',
      'dev-only-change-in-production-refresh-secret-min-32-chars',
    ),
    llmBaseUrl: envStr(fileEnv, 'LLM_BASE_URL', 'http://127.0.0.1:9931/v1'),
    llmModel: envStr(fileEnv, 'LLM_MODEL', 'Qwen4-35B-Quality'),
    llmApiKey: envStr(fileEnv, 'LLM_API_KEY', ''),
    llmTimeoutMs: envInt(fileEnv, 'LLM_TIMEOUT_MS', 30_000),
    llmMaxTokens: envInt(fileEnv, 'LLM_MAX_TOKENS', 32_768),
    ...(envStr(fileEnv, 'LLM_FALLBACK_BASE_URL', '').trim() &&
    envStr(fileEnv, 'LLM_FALLBACK_MODEL', '').trim()
      ? {
          llmFallback: {
            baseUrl: envStr(fileEnv, 'LLM_FALLBACK_BASE_URL', '').trim(),
            model: envStr(fileEnv, 'LLM_FALLBACK_MODEL', '').trim(),
            apiKey: envStr(fileEnv, 'LLM_FALLBACK_API_KEY', '').trim(),
            timeoutMs: envInt(fileEnv, 'LLM_FALLBACK_TIMEOUT_MS', 60_000),
          },
        }
      : {}),
    photoStorageDir: envStr(fileEnv, 'PHOTO_STORAGE_DIR', './uploads'),
    retentionWarnMonths: envInt(fileEnv, 'RETENTION_WARN_MONTHS', 23),
    retentionInactivateMonths: envInt(fileEnv, 'RETENTION_INACTIVATE_MONTHS', 24),
    retentionPurgeYears: envInt(fileEnv, 'RETENTION_PURGE_YEARS', 2),
    enableRetentionTimer: envStr(fileEnv, 'ENABLE_RETENTION_TIMER', 'false') === 'true',
    ...(envStr(fileEnv, 'HEMS_SQL_HOST', '') &&
    envStr(fileEnv, 'HEMS_SQL_USER', '') &&
    envStr(fileEnv, 'HEMS_SQL_PASSWORD', '')
      ? {
          hemsSql: {
            host: envStr(fileEnv, 'HEMS_SQL_HOST', ''),
            port: envInt(fileEnv, 'HEMS_SQL_PORT', 1433),
            database: envStr(fileEnv, 'HEMS_SQL_DATABASE', 'HEMS_Econ'),
            user: envStr(fileEnv, 'HEMS_SQL_USER', ''),
            password: envStr(fileEnv, 'HEMS_SQL_PASSWORD', ''),
            trustServerCertificate: envStr(fileEnv, 'HEMS_SQL_TRUST_CERT', 'true') === 'true',
          },
        }
      : {}),
    ...overrides,
  };
}
