# Checklist Management System V2

Client-server checklist platform for field-service and cleaning teams working on customers' premises, built as an all-TypeScript **Modular Monolith** with extractable packages, a unified **React + Vite Web SPA**, a unified **Expo React Native (Android & iOS)** app (`Checklist Field`), and the **`checklist-admin` CLI**.

- **Production Endpoint:** `https://sincera.casacam.net` (Fedora 45 mini PC `sincera-mini` with Caddy Let's Encrypt TLS + local PostgreSQL 18)

---

## Documentation & LLM Wiki

- **Start Here (Knowledge Base):** [wiki/index.md](wiki/index.md) — OKF-structured LLM Wiki covering development, usage by all 4 roles, deployments across Linux/Web/Android/iOS, security/LLM operations, troubleshooting, and Q&A.
- **Specifications & Runbooks:**
  - [docs/PRD.md](docs/PRD.md) — Product Requirements (`FR-1`..`FR-10`, NFRs, scope matrix)
  - [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Modular Monolith, Ports & Adapters, PostgreSQL ER, future ERP roadmap
  - [docs/TASKS.md](docs/TASKS.md) — AI Agent roles, quality gates, and delivery phases
  - [docs/sysadmin-guide.md](docs/sysadmin-guide.md) — Setup, configuration, and Fedora mini PC production guide
  - [docs/templates/README.md](docs/templates/README.md) — Reusable project planning templates
  - [deploy/README.md](deploy/README.md) — `systemd` & Caddy deployment templates

---

## Repository Layout

| Directory | Purpose |
|---|---|
| `packages/shared` | Shared DTOs, Zod schemas, JIT resolver, static `en`/`sv`/`es` i18n, `@checklist/shared/otp` |
| `packages/db` | Drizzle ORM schemas (`core`, `checklist`, `system`), migrations `0001`–`0002`, 8 tenant-scoped repos |
| `packages/llm` | Configurable OpenAI-compatible `TranslationProvider` (`llama.cpp` Qwen4 / cloud API) |
| `packages/storage` | `StorageProvider` (`LocalDiskStorageProvider` in V1 → S3/R2 ready) |
| `packages/time-tracking` | GPS-ready `TimeTrackingProvider` port & Start/Stop session adapter |
| `packages/ui-design` | Isolated design system (tokens, WCAG AA badges, Web CSS vars, iOS/Android platform themes) |
| `packages/hems-sync` | Read-only SQL Server `HEMS_Econ` master-data sync (strict PII/payroll exclusion) |
| `packages/template-import` | Canonical JSON & on-the-fly `.pdf`/`.xlsx`/`.csv` → LLM template importer |
| `apps/api` | Fail-closed Fastify 5 API server, SSE real-time peer hub, OpenAPI 3.1 |
| `apps/web` | Unified 4-role React 19.3 + Vite SPA |
| `apps/mobile` | Unified Expo SDK 58 Android & iOS native app (`com.checklist.field`) |
| `apps/cli` | `checklist-admin` CLI (`config db/llm`, `migrate`, `bootstrap-admin`, `sync-hems`, `import-template`, etc.) |

---

## Quick Start (Development)

```bash
npm install
npm run build
npm run dev:api     # Fastify API on :3001
npm run dev:web     # Web SPA on :5173
npm run cli -- --help
```

Run all quality gates:

```bash
npm run build && npm run typecheck && npm run lint && npm run check:lines && npm test
```
