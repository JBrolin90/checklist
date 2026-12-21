import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['packages', 'apps'];
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.swift']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.expo', 'coverage', '.git']);
const WARN_LIMIT = 200;
const HARD_LIMIT = 299;

const violations = [];
const warnings = [];
let checked = 0;

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (EXTENSIONS.has(path.extname(entry.name))) {
      const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/).length;
      checked++;
      if (lines > HARD_LIMIT) {
        violations.push({ file: full, lines });
      } else if (lines > WARN_LIMIT) {
        warnings.push({ file: full, lines });
      }
    }
  }
}

for (const root of ROOTS) walk(root);

if (warnings.length > 0) {
  console.log(`Files over ~${WARN_LIMIT}-line target (within <300 hard limit):`);
  for (const w of warnings) console.log(`  WARN  ${w.lines} lines  ${w.file}`);
}

if (violations.length > 0) {
  console.error(`ERROR: Files exceeding ${HARD_LIMIT}-line hard limit:`);
  for (const v of violations) console.error(`  FAIL  ${v.lines} lines  ${v.file}`);
  process.exit(1);
}

console.log(`OK: Checked ${checked} code files — all strictly < 300 lines.`);
