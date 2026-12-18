---
title: Development Environment & Local Lab Services
pillar: development
status: active
updated: 2026-12-18
sources:
  - .env.example
  - package.json
  - scripts/translate-ui.ts
  - deploy/systemd/checklist-api.service
related:
  - codebase-and-packages.md
  - testing-and-quality.md
  - ../04-deployments/linux-server-mini-pc.md
  - ../05-operations/localization-and-llm.md
---

# Development Environment & Local Lab Services

## 1. Workstation Prerequisites
- **OS:** Fedora Linux (verified on `desk-lap`)
- **Node.js:** `>= 22.0.0` (verified on `v22.23.4`) with `npm` workspaces
- **PDF Extraction:** `/usr/bin/pdftotext` (`poppler-utils`) for PDF template imports
- **Android Native Builds (optional for APK builds):** Temurin JDK 21 in `~/Android/jdk-21` and Android SDK in `~/Android/Sdk` (see [Android Deployment](../04-deployments/android-deployment.md))

---

## 2. Connected Lab Services (Dev Environment)

| Service | Host & Port | Purpose in Dev | Notes |
|---|---|---|---|
| **Hosted Dev Web & API** | `http://192.168.2.9` (`:80` Caddy → `127.0.0.1:3001` API) | Live LAN dev SPA & Fastify API | Managed via `systemd` (`checklist-api.service` + `caddy.service`) against `checklist_v2` |
| **Dev PostgreSQL** | `192.168.2.9:5432` | Database `checklist`, dev schema `checklist_v2` | Docker container `checklist-postgres` (PG 16 Alpine); isolated from `public` and `*_test` schemas |
| **Local `llama.cpp` LLM** | `192.168.2.5:9931/v1` | `Qwen4-35B-Quality` translation & template import | OpenAI-compatible HTTP endpoint (+ optional OpenRouter fallback) |
| **`HEMS_Econ` SQL Server** | `192.168.2.9:1433` | Read-only master data sync source | Docker container `sincera-db` (SQL Server 2022) |

Copy [.env.example](../../.env.example) to `.env` (gitignored, mode `0600`) or configure it interactively via `checklist-admin config db` and `checklist-admin config llm`.

---

## 3. Common Developer Commands

```bash
# Install all workspace dependencies
npm install

# Topological build (packages first, then cli, api, web)
npm run build

# Typecheck all 12 workspaces
npm run typecheck

# Run development servers (separate terminal tabs)
npm run dev:api      # Fastify API with tsx watch on :3001
npm run dev:web      # Vite SPA on :5173 (proxies /api, /health, /ready -> :3001)
npm run dev:mobile   # Expo Metro dev server (if testing in Expo Go)

# Run Sys Admin CLI locally against .env / dev API
npm run cli -- --help

# Generate/update static UI locale JSON from English using the configured LLM
npx tsx scripts/translate-ui.ts sv
```

---

## 4. Hosted LAN Dev Server (`192.168.2.9` via `systemd` + Caddy)

Alongside running local dev servers on `desk-lap`, an always-on LAN dev instance runs on **`192.168.2.9`** (`docker`), isolated from production `sincera-mini` (`192.168.2.20`) and wired to the `checklist_v2` dev schema.

### Provisioned System Layout

| Component | Configuration |
|---|---|
| **Host OS & Hardware** | Debian GNU/Linux 13 (`trixie`, x86_64, hostname `docker`), 3.8 GiB RAM (co-hosts Docker containers `checklist-postgres`, `sincera-db`, LibreChat, and `understory`) |
| **Runtime & Packages** | Node.js `v22.24.0` (NodeSource 22.x), `npm` `10.9.9`, Caddy `2.6.2`, `poppler-utils` (`/usr/bin/pdftotext`) |
| **Service Account** | `checklist:checklist` (`--system`, `/usr/sbin/nologin`) |
| **App & Env** | Code synced to `/opt/checklist`; secrets/env in `/etc/checklist/api.env` (`0640 root:checklist`, symlinked to `/opt/checklist/.env`) with `NODE_ENV=development`, `HOST=127.0.0.1`, `PORT=3001`, `DATABASE_URL=postgres://checklist:checklist@127.0.0.1:5432/checklist`, `DATABASE_SCHEMA=checklist_v2`, `HEMS_SQL_HOST=127.0.0.1`, and `ENABLE_RETENTION_TIMER=false` |
| **Upload Storage & CLI** | `/var/lib/checklist/uploads` (`0750 checklist:checklist`) and `/usr/local/bin/checklist-admin` (`node /opt/checklist/apps/cli/dist/index.js`) |
| **`systemd` API Unit** | `/etc/systemd/system/checklist-api.service` running as `checklist:checklist`, ordered `After=network-online.target docker.service` with hardened unit sandboxing (`ProtectSystem=strict`, `ReadWritePaths=/var/lib/checklist/uploads`) |
| **Reverse Proxy & SPA** | `/etc/caddy/Caddyfile` (`caddy.service`) listening HTTP-only on `:80`, serving `/opt/checklist/apps/web/dist` and reverse-proxying `/api/*`, `/health`, `/ready`, and `/openapi.json` to `127.0.0.1:3001` with `flush_interval -1` for SSE |

### Standard Redeploy & Maintenance Commands

```bash
# 1. Sync workstation branch -> 192.168.2.9
rsync -az --delete \
  --exclude 'node_modules' --exclude '.git' --exclude '.env' \
  --exclude 'uploads' --exclude 'dist' --exclude '.expo' \
  --exclude 'pwd.txt' --exclude 'apps/mobile/android' --exclude 'apps/mobile/ios' \
  /home/joachim/lab/prj/checklist/ root@192.168.2.9:/opt/checklist/

# 2. Install, build (capped for 3.8 GiB RAM), migrate dev schema, and restart services
ssh root@192.168.2.9 '
  chown -R checklist:checklist /opt/checklist
  su -s /bin/bash checklist -c "cd /opt/checklist && NODE_OPTIONS=\"--max-old-space-size=768\" npm ci --no-audit --no-fund && NODE_OPTIONS=\"--max-old-space-size=768\" npm run build"
  su -s /bin/bash checklist -c "set -a && source /etc/checklist/api.env && set +a && /usr/local/bin/checklist-admin migrate"
  chmod o+x /opt/checklist /opt/checklist/apps /opt/checklist/apps/web
  chmod -R a+rX /opt/checklist/apps/web/dist
  systemctl restart checklist-api caddy
'

# 3. Quick health, logs, and optional catalog seed
curl -fsS http://192.168.2.9/ready
ssh root@192.168.2.9 'journalctl -u checklist-api -f'
ssh root@192.168.2.9 'su -s /bin/bash checklist -c "set -a && source /etc/checklist/api.env && set +a && checklist-admin seed-catalog --tenant-slug default"'
```
