import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/g;

function walkFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (/\.(ts|tsx|css)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out;
}

describe('@checklist/ui-design token discipline', () => {
  it('forbids hardcoded hex color literals in apps/web/src and apps/mobile/src', () => {
    const clientDirs = [
      path.join(REPO_ROOT, 'apps', 'web', 'src'),
      path.join(REPO_ROOT, 'apps', 'mobile', 'src'),
    ];
    const violations: string[] = [];

    for (const dir of clientDirs) {
      for (const file of walkFiles(dir)) {
        const content = fs.readFileSync(file, 'utf8');
        const matches = content.match(HEX_COLOR_RE);
        if (matches && matches.length > 0) {
          violations.push(`${path.relative(REPO_ROOT, file)}: ${matches.join(', ')}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
