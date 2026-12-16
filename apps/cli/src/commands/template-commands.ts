import fs from 'node:fs/promises';
import path from 'node:path';
import type { Command } from 'commander';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@checklist/shared';
import { loadOrConvertTemplate } from '@checklist/template-import';
import { readEnvFile } from '../env-file.js';
import type { AdminHttpClient } from '../http-client.js';
import type { OutputWriter } from './api-commands.js';

function printJson(out: OutputWriter, data: unknown): void {
  out(JSON.stringify(data, null, 2));
}

function parseLocale(raw: string): SupportedLocale {
  if ((SUPPORTED_LOCALES as readonly string[]).includes(raw)) {
    return raw as SupportedLocale;
  }
  throw new Error(
    `Invalid language "${raw}". Expected one of: ${SUPPORTED_LOCALES.join(', ')}`,
  );
}

function envVal(fileEnv: Record<string, string>, key: string): string | undefined {
  return (process.env[key] ?? fileEnv[key])?.trim() || undefined;
}

function resolveLlmSettings(): {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  fallback?: { baseUrl: string; apiKey?: string; model: string; timeoutMs?: number };
} {
  const fileEnv = readEnvFile();
  const baseUrl = envVal(fileEnv, 'LLM_BASE_URL');
  const apiKey = envVal(fileEnv, 'LLM_API_KEY');
  const model = envVal(fileEnv, 'LLM_MODEL');
  const rawTimeout = envVal(fileEnv, 'LLM_TIMEOUT_MS');
  const parsedTimeout = rawTimeout ? Number.parseInt(rawTimeout, 10) : undefined;
  const timeoutMs =
    parsedTimeout !== undefined && Number.isFinite(parsedTimeout) && parsedTimeout > 0
      ? parsedTimeout
      : undefined;

  const fbBaseUrl = envVal(fileEnv, 'LLM_FALLBACK_BASE_URL');
  const fbModel = envVal(fileEnv, 'LLM_FALLBACK_MODEL');
  const fbApiKey = envVal(fileEnv, 'LLM_FALLBACK_API_KEY');
  const rawFbTimeout = envVal(fileEnv, 'LLM_FALLBACK_TIMEOUT_MS');
  const parsedFbTimeout = rawFbTimeout ? Number.parseInt(rawFbTimeout, 10) : undefined;
  const fallback =
    fbBaseUrl && fbModel
      ? {
          baseUrl: fbBaseUrl,
          apiKey: fbApiKey,
          model: fbModel,
          timeoutMs:
            parsedFbTimeout !== undefined && Number.isFinite(parsedFbTimeout) && parsedFbTimeout > 0
              ? parsedFbTimeout
              : undefined,
        }
      : undefined;

  return { baseUrl, apiKey, model, timeoutMs, ...(fallback ? { fallback } : {}) };
}

export function registerTemplateCommands(
  program: Command,
  getClient: () => AdminHttpClient,
  out: OutputWriter = (line) => console.log(line),
): void {
  program
    .command('import-template <filePath>')
    .description(
      'Import a checklist template from canonical JSON or raw document (.pdf/.docx/.odp/.odt/.xlsx/.csv/.txt)',
    )
    .option('--job-type-code <code>', 'Target job type code')
    .option('--job-type-codes <codes>', 'Comma-separated target job type codes')
    .option('--job-type-id <uuid>', 'Target job type UUID')
    .option('--template-name <name>', 'Override template name')
    .option('--lang <locale>', 'Default source language (en|sv|es)')
    .option('--create-new', 'Always create a new template instead of upserting default', false)
    .option('--dry-run', 'Validate import against the API without persisting changes', false)
    .option('--out <jsonPath>', 'Write canonical template JSON to disk before importing')
    .action(
      async (
        filePath: string,
        opts: {
          jobTypeCode?: string;
          jobTypeCodes?: string;
          jobTypeId?: string;
          templateName?: string;
          lang?: string;
          createNew?: boolean;
          dryRun?: boolean;
          out?: string;
        },
      ) => {
        const llm = resolveLlmSettings();
        const defaultSourceLanguage = opts.lang ? parseLocale(opts.lang) : undefined;

        const loaded = await loadOrConvertTemplate(filePath, {
          ...llm,
          jobTypeCode: opts.jobTypeCode,
          jobTypeId: opts.jobTypeId,
          templateName: opts.templateName,
          defaultSourceLanguage,
        });

        const parsedCodes = opts.jobTypeCodes
          ? opts.jobTypeCodes
              .split(',')
              .map((c) => c.trim())
              .filter(Boolean)
          : undefined;

        const payload = {
          ...loaded,
          ...(opts.jobTypeCode ? { jobTypeCode: opts.jobTypeCode } : {}),
          ...(parsedCodes && parsedCodes.length > 0 ? { jobTypeCodes: parsedCodes } : {}),
          ...(opts.jobTypeId ? { jobTypeId: opts.jobTypeId } : {}),
          ...(opts.templateName ? { templateName: opts.templateName } : {}),
          ...(defaultSourceLanguage ? { defaultSourceLanguage } : {}),
        };

        if (opts.out) {
          const outPath = path.resolve(opts.out);
          await fs.mkdir(path.dirname(outPath), { recursive: true });
          await fs.writeFile(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
        }

        const result = await getClient().post<Record<string, unknown>>('/api/v1/templates/import', {
          payload,
          dryRun: Boolean(opts.dryRun),
          ...(opts.createNew ? { mode: 'create' } : {}),
        });
        printJson(out, result);
      },
    );
}
