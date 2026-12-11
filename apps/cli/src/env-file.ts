import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT_ENV = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  '.env',
);

export function resolveEnvFilePath(): string {
  const override = process.env['CHECKLIST_ENV_FILE']?.trim();
  if (override) {
    return path.resolve(override);
  }
  const cwdEnv = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(cwdEnv)) {
    return cwdEnv;
  }
  if (fs.existsSync(REPO_ROOT_ENV)) {
    return REPO_ROOT_ENV;
  }
  return REPO_ROOT_ENV;
}

export function readEnvFile(filePath: string = resolveEnvFilePath()): Record<string, string> {
  const result: Record<string, string> = {};
  if (!fs.existsSync(filePath)) {
    return result;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    result[key] = val;
  }
  return result;
}

function formatEnvValue(value: string): string {
  if (/[\s#"']/.test(value)) {
    const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return `"${escaped}"`;
  }
  return value;
}

export function upsertEnvFile(filePath: string, updates: Record<string, string>): void {
  const pending = new Map<string, string>(Object.entries(updates));
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const existingLines = fs.existsSync(filePath)
    ? fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
    : [];

  while (existingLines.length > 0 && existingLines[existingLines.length - 1] === '') {
    existingLines.pop();
  }

  const outputLines: string[] = [];
  for (const rawLine of existingLines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      outputLines.push(rawLine);
      continue;
    }
    const idx = rawLine.indexOf('=');
    if (idx <= 0) {
      outputLines.push(rawLine);
      continue;
    }
    const key = rawLine.slice(0, idx).trim();
    const nextValue = pending.get(key);
    if (nextValue !== undefined) {
      outputLines.push(`${key}=${formatEnvValue(nextValue)}`);
      pending.delete(key);
    } else {
      outputLines.push(rawLine);
    }
  }

  for (const [key, value] of pending.entries()) {
    outputLines.push(`${key}=${formatEnvValue(value)}`);
  }

  const content = outputLines.length > 0 ? `${outputLines.join('\n')}\n` : '';
  fs.writeFileSync(filePath, content, { encoding: 'utf8', mode: 0o600 });
  fs.chmodSync(filePath, 0o600);
}

export function maskSecret(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 6) return '***';
  return `${trimmed.slice(0, 2)}***${trimmed.slice(-2)}`;
}

export function maskDatabaseUrl(url: string | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  return trimmed.replace(/^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^:/@]+):([^@]*)@/, '$1:***@');
}
