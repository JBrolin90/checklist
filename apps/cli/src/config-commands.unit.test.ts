import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  maskDatabaseUrl,
  maskSecret,
  readEnvFile,
  upsertEnvFile,
} from './env-file.js';
import { createProgram } from './index.js';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const originalEnvFile = process.env['CHECKLIST_ENV_FILE'];

afterEach(() => {
  if (originalEnvFile === undefined) {
    delete process.env['CHECKLIST_ENV_FILE'];
  } else {
    process.env['CHECKLIST_ENV_FILE'] = originalEnvFile;
  }
});

describe('env-file helpers', () => {
  it('upserts keys while preserving comments and existing untouched entries', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'checklist-env-test-'));
    const envPath = path.join(tmpDir, '.env');
    try {
      await fs.writeFile(
        envPath,
        '# Database config\nDATABASE_SCHEMA=old_schema\nKEEP_ME=hello\n',
        'utf8',
      );
      upsertEnvFile(envPath, {
        DATABASE_SCHEMA: 'checklist_v2',
        LLM_MODEL: 'gpt-4o-mini',
      });

      const raw = await fs.readFile(envPath, 'utf8');
      expect(raw).toContain('# Database config');
      expect(raw).toContain('KEEP_ME=hello');
      expect(raw).toContain('DATABASE_SCHEMA=checklist_v2');
      expect(raw).toContain('LLM_MODEL=gpt-4o-mini');

      const parsed = readEnvFile(envPath);
      expect(parsed).toEqual({
        DATABASE_SCHEMA: 'checklist_v2',
        KEEP_ME: 'hello',
        LLM_MODEL: 'gpt-4o-mini',
      });
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('masks database passwords and API secrets safely', () => {
    expect(maskDatabaseUrl('postgres://admin:superSecret123@db.local:5432/app')).toBe(
      'postgres://admin:***@db.local:5432/app',
    );
    expect(maskDatabaseUrl('postgres://admin@db.local:5432/app')).toBe(
      'postgres://admin@db.local:5432/app',
    );
    expect(maskDatabaseUrl(undefined)).toBeNull();

    expect(maskSecret('sk-1234567890')).toBe('sk***90');
    expect(maskSecret('short')).toBe('***');
    expect(maskSecret('')).toBeNull();
  });
});

describe('config db and config llm commands', () => {
  it('updates temp .env via CHECKLIST_ENV_FILE and prints masked config JSON', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'checklist-cfg-test-'));
    const envPath = path.join(tmpDir, '.env');
    process.env['CHECKLIST_ENV_FILE'] = envPath;

    const outputs: string[] = [];
    const program = createProgram({ out: (line) => outputs.push(line) });

    try {
      await program.parseAsync([
        'node', 'checklist-admin', 'config', 'db',
        '--url', 'postgres://user:myPass@localhost:5432/checklist',
        '--schema', 'checklist_prod',
      ]);

      const dbOut = JSON.parse(outputs[0]!) as Record<string, unknown>;
      expect(dbOut).toEqual({
        schema: 'checklist_prod',
        databaseUrl: 'postgres://user:***@localhost:5432/checklist',
        envFile: envPath,
      });

      await program.parseAsync([
        'node', 'checklist-admin', 'config', 'llm',
        '--base-url', 'http://127.0.0.1:8000/v1',
        '--model', 'Qwen/Qwen3.5-9B',
        '--api-key', 'sk-secret-key-99',
        '--timeout-ms', '25000',
      ]);

      const llmOut = JSON.parse(outputs[1]!) as Record<string, unknown>;
      expect(llmOut).toEqual({
        baseUrl: 'http://127.0.0.1:8000/v1',
        model: 'Qwen/Qwen3.5-9B',
        apiKey: 'sk***99',
        timeoutMs: 25000,
        envFile: envPath,
      });

      const saved = readEnvFile(envPath);
      expect(saved['DATABASE_URL']).toBe('postgres://user:myPass@localhost:5432/checklist');
      expect(saved['DATABASE_SCHEMA']).toBe('checklist_prod');
      expect(saved['LLM_BASE_URL']).toBe('http://127.0.0.1:8000/v1');
      expect(saved['LLM_MODEL']).toBe('Qwen/Qwen3.5-9B');
      expect(saved['LLM_API_KEY']).toBe('sk-secret-key-99');
      expect(saved['LLM_TIMEOUT_MS']).toBe('25000');

      await program.parseAsync([
        'node', 'checklist-admin', 'config', 'llm',
        '--fallback-base-url', 'https://openrouter.ai/api/v1',
        '--fallback-model', 'qwen/qwen4-35b-a3b',
        '--fallback-api-key', 'or-secret-key-42',
        '--fallback-timeout-ms', '60000',
      ]);

      const fbOut = JSON.parse(outputs[2]!) as Record<string, unknown>;
      expect(fbOut['fallback']).toEqual({
        baseUrl: 'https://openrouter.ai/api/v1',
        model: 'qwen/qwen4-35b-a3b',
        apiKey: 'or***42',
        timeoutMs: 60000,
      });
      const updated = readEnvFile(envPath);
      expect(updated['LLM_FALLBACK_BASE_URL']).toBe('https://openrouter.ai/api/v1');
      expect(updated['LLM_FALLBACK_MODEL']).toBe('qwen/qwen4-35b-a3b');
      expect(updated['LLM_FALLBACK_API_KEY']).toBe('or-secret-key-42');
      expect(updated['LLM_FALLBACK_TIMEOUT_MS']).toBe('60000');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('import-template command', () => {
  it('reads canonical JSON, writes --out, and posts payload with dryRun to API', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'checklist-tpl-test-'));
    const inputPath = path.join(tmpDir, 'template.json');
    const outPath = path.join(tmpDir, 'out', 'canonical.json');

    const canonical = {
      version: 1 as const,
      jobTypeCode: 'HOME_STD',
      templateName: 'Standard Home Cleaning',
      defaultSourceLanguage: 'sv' as const,
      items: [
        {
          itemKey: 'wipe_counters',
          sourceLanguage: 'sv' as const,
          sourceText: 'Torka köksbänkar',
          sortOrder: 1,
        },
      ],
    };

    try {
      await fs.writeFile(inputPath, JSON.stringify(canonical, null, 2), 'utf8');

      const outputs: string[] = [];
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ dryRun: true, created: false, itemCount: 1 }));

      const program = createProgram({
        clientOptions: {
          baseUrl: 'https://checklist.example.com',
          token: 'admin-jwt',
          fetchImpl: fetchMock,
        },
        out: (line) => outputs.push(line),
      });

      await program.parseAsync([
        'node',
        'checklist-admin',
        'import-template',
        inputPath,
        '--dry-run',
        '--out',
        outPath,
      ]);

      const written = JSON.parse(await fs.readFile(outPath, 'utf8')) as unknown;
      expect(written).toEqual(canonical);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        'https://checklist.example.com/api/v1/templates/import',
      );
      expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
        JSON.stringify({ payload: canonical, dryRun: true }),
      );
      expect(JSON.parse(outputs[0]!)).toEqual({ dryRun: true, created: false, itemCount: 1 });
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
