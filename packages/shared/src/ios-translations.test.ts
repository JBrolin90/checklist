import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { enMessages, esMessages, svMessages } from './i18n/index.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('iOS Translations.json parity', () => {
  it('contains every en/sv/es translation key from @checklist/shared', () => {
    const jsonPath = path.join(REPO_ROOT, 'apps', 'ios', 'ChecklistField', 'Resources', 'Translations.json');
    expect(fs.existsSync(jsonPath)).toBe(true);
    const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as {
      en: Record<string, string>;
      sv: Record<string, string>;
      es: Record<string, string>;
    };

    expect(data.en).toEqual(enMessages);
    expect(data.sv).toEqual(svMessages);
    expect(data.es).toEqual(esMessages);
  });
});
