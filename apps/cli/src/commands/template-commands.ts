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

function resolveLlmSettings(): {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
} {
  const fileEnv = readEnvFile();
  const baseUrl = (process.env['LLM_BASE_URL'] ?? fileEnv['LLM_BASE_URL'])?.trim() || undefined;
  const apiKey = (process.env['LLM_API_KEY'] ?? fileEnv['LLM_API_KEY'])?.trim() || undefined;
  const model = (process.env['LLM_MODEL'] ?? fileEnv['LLM_MODEL'])?.trim() || undefined;
  const rawTimeout = (process.env['LLM_TIMEOUT_MS'] ?? fileEnv['LLM_TIMEOUT_MS'])?.trim();
  const parsedTimeout = rawTimeout ? Number.parseInt(rawTimeout, 10) : undefined;
  const timeoutMs =
    parsedTimeout !== undefined && Number.isFinite(parsedTimeout) && parsedTimeout > 0
      ? parsedTimeout
      : undefined;
  return { baseUrl, apiKey, model, timeoutMs };
}

export function registerTemplateCommands(
  program: Command,
  getClient: () => AdminHttpClient,
  out: OutputWriter = (line) => console.log(line),
): void {
  program
    .command('import-template <filePath>')
    .description('Import a checklist template from canonical JSON or raw document (.docx/.xlsx/.pdf/.txt)')
    .option('--job-type-code <code>', 'Target job type code')
    .option('--job-type-id <uuid>', 'Target job type UUID')
    .option('--template-name <name>', 'Override template name')
    .option('--lang <locale>', 'Default source language (en|sv|es)')
    .option('--dry-run', 'Validate import against the API without persisting changes', false)
    .option('--out <jsonPath>', 'Write canonical template JSON to disk before importing')
    .action(
      async (
        filePath: string,
        opts: {
          jobTypeCode?: string;
          jobTypeId?: string;
          templateName?: string;
          lang?: string;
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

        const payload = {
          ...loaded,
          ...(opts.jobTypeCode ? { jobTypeCode: opts.jobTypeCode } : {}),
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
        });
        printJson(out, result);
      },
    );
}
