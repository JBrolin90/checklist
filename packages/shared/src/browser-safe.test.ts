import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));

function collectImportedFiles(entryFile: string, visited = new Set<string>()): Set<string> {
  if (visited.has(entryFile) || !fs.existsSync(entryFile)) return visited;
  visited.add(entryFile);
  const content = fs.readFileSync(entryFile, 'utf8');
  const importRegex = /(?:from|import)\s+['"](\.[^'"]+)['"]/g;
  for (const match of content.matchAll(importRegex)) {
    const spec = match[1];
    if (!spec) continue;
    const rawTarget = path.resolve(path.dirname(entryFile), spec.replace(/\.js$/, '.ts'));
    const resolved = fs.existsSync(rawTarget)
      ? rawTarget
      : path.resolve(path.dirname(entryFile), spec.replace(/\.js$/, ''), 'index.ts');
    collectImportedFiles(resolved, visited);
  }
  return visited;
}

describe('@checklist/shared browser & React Native Metro purity', () => {
  it('never imports node:* built-ins from the root index entrypoint (keeps OTP in @checklist/shared/otp)', () => {
    const reachable = collectImportedFiles(path.join(SRC_DIR, 'index.ts'));
    expect(reachable.size).toBeGreaterThan(3);

    const offending: string[] = [];
    for (const file of reachable) {
      const text = fs.readFileSync(file, 'utf8');
      if (/from\s+['"]node:/.test(text)) {
        offending.push(path.relative(SRC_DIR, file));
      }
    }
    expect(offending).toEqual([]);
  });
});
