import type { Command } from 'commander';
import { createDbPool, validateSchemaName } from '@checklist/db';
import { OpenAiCompatibleTranslationProvider } from '@checklist/llm';
import {
  maskDatabaseUrl,
  maskSecret,
  readEnvFile,
  resolveEnvFilePath,
  upsertEnvFile,
} from '../env-file.js';
import type { OutputWriter } from './api-commands.js';

function printJson(out: OutputWriter, data: unknown): void {
  out(JSON.stringify(data, null, 2));
}

function parsePositiveInt(raw: string, flagName: string): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${flagName} must be a positive integer`);
  }
  return parsed;
}

function effectiveValue(
  fileEnv: Record<string, string>,
  key: string,
): string | undefined {
  const fromFile = fileEnv[key]?.trim();
  if (fromFile) return fromFile;
  const fromProc = process.env[key]?.trim();
  return fromProc || undefined;
}

export function registerConfigCommands(
  program: Command,
  out: OutputWriter = (line) => console.log(line),
): void {
  const configCmd = program
    .command('config')
    .description('View, update, and test local database and LLM configuration in .env');

  configCmd
    .command('db')
    .description('Configure and optionally test PostgreSQL connection settings in .env')
    .option('--url <postgresUrl>', 'PostgreSQL connection URL (DATABASE_URL)')
    .option('--schema <schema>', 'PostgreSQL schema name (DATABASE_SCHEMA)')
    .option('--test', 'Verify PostgreSQL connectivity and active schema', false)
    .action(async (opts: { url?: string; schema?: string; test?: boolean }) => {
      const envFile = resolveEnvFilePath();
      const updates: Record<string, string> = {};

      if (opts.url !== undefined) {
        const trimmedUrl = opts.url.trim();
        if (!trimmedUrl) {
          throw new Error('--url must be a non-empty PostgreSQL URL');
        }
        updates['DATABASE_URL'] = trimmedUrl;
      }

      if (opts.schema !== undefined) {
        updates['DATABASE_SCHEMA'] = validateSchemaName(opts.schema.trim());
      }

      if (Object.keys(updates).length > 0) {
        upsertEnvFile(envFile, updates);
      }

      const fileEnv = readEnvFile(envFile);
      const connectionString = effectiveValue(fileEnv, 'DATABASE_URL');
      const schema = validateSchemaName(effectiveValue(fileEnv, 'DATABASE_SCHEMA') ?? 'public');

      if (!opts.test) {
        printJson(out, {
          schema,
          databaseUrl: maskDatabaseUrl(connectionString),
          envFile,
        });
        return;
      }

      if (!connectionString) {
        throw new Error('DATABASE_URL is not configured. Pass --url <postgresUrl> first.');
      }

      const pool = createDbPool({ connectionString, schema });
      try {
        const res = await pool.query<{ schema: string; db_time: Date | string }>(
          'SELECT current_schema() AS schema, NOW() AS db_time',
        );
        const row = res.rows[0];
        const dbTime =
          row?.db_time instanceof Date ? row.db_time.toISOString() : String(row?.db_time ?? '');
        printJson(out, {
          ok: true,
          schema: row?.schema ?? schema,
          dbTime,
          databaseUrl: maskDatabaseUrl(connectionString),
          envFile,
        });
      } finally {
        await pool.end();
      }
    });

  configCmd
    .command('llm')
    .description('Configure and optionally test OpenAI-compatible LLM settings in .env')
    .option('--base-url <url>', 'OpenAI-compatible API base URL (LLM_BASE_URL)')
    .option('--model <model>', 'Model identifier (LLM_MODEL)')
    .option('--api-key <key>', 'Optional API key (LLM_API_KEY)')
    .option('--timeout-ms <ms>', 'Request timeout in milliseconds (LLM_TIMEOUT_MS)')
    .option('--fallback-base-url <url>', 'Fallback LLM base URL (LLM_FALLBACK_BASE_URL)')
    .option('--fallback-model <model>', 'Fallback LLM model (LLM_FALLBACK_MODEL)')
    .option('--fallback-api-key <key>', 'Fallback LLM API key (LLM_FALLBACK_API_KEY)')
    .option('--fallback-timeout-ms <ms>', 'Fallback LLM timeout in ms (LLM_FALLBACK_TIMEOUT_MS)')
    .option('--test', 'Run a live sample translation test against the configured LLM', false)
    .action(
      async (opts: {
        baseUrl?: string;
        model?: string;
        apiKey?: string;
        timeoutMs?: string;
        fallbackBaseUrl?: string;
        fallbackModel?: string;
        fallbackApiKey?: string;
        fallbackTimeoutMs?: string;
        test?: boolean;
      }) => {
        const envFile = resolveEnvFilePath();
        const updates: Record<string, string> = {};

        if (opts.baseUrl !== undefined) {
          const trimmed = opts.baseUrl.trim();
          if (!trimmed) throw new Error('--base-url must not be empty');
          updates['LLM_BASE_URL'] = trimmed;
        }
        if (opts.model !== undefined) {
          const trimmed = opts.model.trim();
          if (!trimmed) throw new Error('--model must not be empty');
          updates['LLM_MODEL'] = trimmed;
        }
        if (opts.apiKey !== undefined) {
          updates['LLM_API_KEY'] = opts.apiKey.trim();
        }
        if (opts.timeoutMs !== undefined) {
          updates['LLM_TIMEOUT_MS'] = String(parsePositiveInt(opts.timeoutMs, '--timeout-ms'));
        }
        if (opts.fallbackBaseUrl !== undefined) {
          updates['LLM_FALLBACK_BASE_URL'] = opts.fallbackBaseUrl.trim();
        }
        if (opts.fallbackModel !== undefined) {
          updates['LLM_FALLBACK_MODEL'] = opts.fallbackModel.trim();
        }
        if (opts.fallbackApiKey !== undefined) {
          updates['LLM_FALLBACK_API_KEY'] = opts.fallbackApiKey.trim();
        }
        if (opts.fallbackTimeoutMs !== undefined) {
          updates['LLM_FALLBACK_TIMEOUT_MS'] = String(
            parsePositiveInt(opts.fallbackTimeoutMs, '--fallback-timeout-ms'),
          );
        }

        if (Object.keys(updates).length > 0) {
          upsertEnvFile(envFile, updates);
        }

        const fileEnv = readEnvFile(envFile);
        const baseUrl = effectiveValue(fileEnv, 'LLM_BASE_URL');
        const model = effectiveValue(fileEnv, 'LLM_MODEL');
        const apiKey = effectiveValue(fileEnv, 'LLM_API_KEY');
        const rawTimeout = effectiveValue(fileEnv, 'LLM_TIMEOUT_MS');
        const timeoutMs = rawTimeout ? Number.parseInt(rawTimeout, 10) : 15_000;
        const fbBaseUrl = effectiveValue(fileEnv, 'LLM_FALLBACK_BASE_URL');
        const fbModel = effectiveValue(fileEnv, 'LLM_FALLBACK_MODEL');
        const fbApiKey = effectiveValue(fileEnv, 'LLM_FALLBACK_API_KEY');
        const rawFbTimeout = effectiveValue(fileEnv, 'LLM_FALLBACK_TIMEOUT_MS');
        const fbTimeoutMs = rawFbTimeout ? Number.parseInt(rawFbTimeout, 10) : 60_000;

        const fallbackSummary =
          fbBaseUrl || fbModel
            ? {
                fallback: {
                  baseUrl: fbBaseUrl ?? null,
                  model: fbModel ?? null,
                  apiKey: maskSecret(fbApiKey),
                  timeoutMs: Number.isFinite(fbTimeoutMs) ? fbTimeoutMs : 60_000,
                },
              }
            : {};

        if (!opts.test) {
          printJson(out, {
            baseUrl: baseUrl ?? null,
            model: model ?? null,
            apiKey: maskSecret(apiKey),
            timeoutMs: Number.isFinite(timeoutMs) ? timeoutMs : 15_000,
            ...fallbackSummary,
            envFile,
          });
          return;
        }

        if (!baseUrl || !model) {
          throw new Error(
            'LLM_BASE_URL and LLM_MODEL must be configured before running --test.',
          );
        }

        const provider = new OpenAiCompatibleTranslationProvider({
          baseUrl,
          model,
          apiKey,
          timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15_000,
          ...(fbBaseUrl && fbModel
            ? {
                fallback: {
                  baseUrl: fbBaseUrl,
                  model: fbModel,
                  apiKey: fbApiKey,
                  timeoutMs: Number.isFinite(fbTimeoutMs) && fbTimeoutMs > 0 ? fbTimeoutMs : 60_000,
                },
              }
            : {}),
        });
        const result = await provider.translateBatch(
          [{ key: 'sample', text: 'Torka köksbänkar', sourceLanguage: 'sv' }],
          'en',
          'checklist_item',
        );
        printJson(out, {
          ok: result.degradedKeys.length === 0,
          model: result.modelName,
          usedFallback: Boolean(result.usedFallback),
          sampleTranslated: result.translations['sample'] ?? null,
          degradedKeys: result.degradedKeys,
          baseUrl,
          apiKey: maskSecret(apiKey),
          timeoutMs: Number.isFinite(timeoutMs) ? timeoutMs : 15_000,
          ...fallbackSummary,
          envFile,
        });
      },
    );
}
