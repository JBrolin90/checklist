import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootPkgPath = path.resolve(__dirname, '../../package.json');
const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8')) as { version?: string };

function resolveBuildIdentifier(): string {
  const envNum = process.env.CHECKLIST_BUILD_NUMBER?.trim();
  const envSha = process.env.CHECKLIST_BUILD_SHA?.trim();
  if (envNum) {
    return envSha ? `${envNum} (${envSha})` : envNum;
  }
  try {
    const count = execSync('git rev-list --count HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    const sha = execSync('git rev-parse --short HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    if (count && sha) return `${count} (${sha})`;
    if (count) return count;
  } catch {
    // Fallback below when .git is unavailable (e.g. rsynced remote build without env vars)
  }
  const iso = new Date().toISOString();
  return `${iso.slice(0, 10).replace(/-/g, '')}.${iso.slice(11, 16).replace(':', '')}`;
}

const appRelease = process.env.CHECKLIST_RELEASE?.trim() || `v${rootPkg.version ?? '0.1.0'}`;
const appBuild = resolveBuildIdentifier();

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_RELEASE__: JSON.stringify(appRelease),
    __APP_BUILD__: JSON.stringify(appBuild),
  },
  resolve: {
    alias: {
      'node:crypto': path.resolve(__dirname, 'src/shims/node-crypto-browser.ts'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/ready': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});
