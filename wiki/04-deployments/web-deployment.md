---
title: Web Application Deployment (React 19 + Vite + Caddy)
pillar: deployments
status: active
updated: 2026-12-12
sources:
  - apps/web/vite.config.ts
  - deploy/caddy/Caddyfile.example
related:
  - linux-server-mini-pc.md
  - android-deployment.md
---

# Web Application Deployment (React 19 + Vite + Caddy)

All four roles (**Employee**, **Customer**, **Operation Lead**, and **Sys Admin**) have web access via `apps/web` at **https://sincera.casacam.net**.

---

## 1. Build & Bundle Architecture
- **Framework:** React `19.3.0` + Vite `6` + TypeScript, styled strictly with `--cl-*` CSS variables from `@checklist/ui-design`.
- **Build Command:** `npm run build --workspace=@checklist/web` (runs `tsc --noEmit && vite build`, emitting `apps/web/dist/` at ~357 kB JS + ~5.3 kB CSS).
- **Same-Origin API:** In production, `apps/web` makes relative calls to `/api/v1/*` and `/health`, served from the same `https://sincera.casacam.net` origin via Caddy—avoiding CORS issues entirely.

---

## 2. Caddy Serving & SSE Configuration
- **SPA Fallback:** `try_files {path} /index.html` ensures deep routes load cleanly.
- **Real-Time SSE:** `/api/*` proxies to `127.0.0.1:3001` with `flush_interval -1` so Server-Sent Events stream immediately to connected browsers without proxy buffering.
- **SELinux Requirement (Fedora):** Keep `/opt/checklist/apps/web/dist` world-readable (`a+rX`) and labeled `httpd_sys_content_t` (`restorecon -Rv`) after every rebuild.

---

## 3. Local Development Server
```bash
npm run dev:api   # Fastify on :3001
npm run dev:web   # Vite dev server on :5173 (proxies /api, /health, /ready -> :3001)
```
