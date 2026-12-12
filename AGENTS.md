# Workspace Engineering & Living Documentation Rules

This file is automatically loaded by Antigravity on every conversation inside `/home/joachim/lab/prj/checklist`.

## 1. Living Documentation Mandate (First-Turn Reproducibility)

Whenever you add, modify, or remove any feature, schema migration, API endpoint, CLI command, UI workflow, or deployment setup, you MUST update all canonical documentation in the **same commit/change** so that starting from scratch with `docs/PRD.md`, `docs/ARCHITECTURE.md`, and `docs/TASKS.md` on Turn 1 would reproduce the entire current system accurately:

- [docs/PRD.md](docs/PRD.md) — Functional/non-functional requirements, user roles, workflows, and scope matrix.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Monorepo packages, Ports & Adapters, PostgreSQL ER/migrations, security model, and client architecture.
- [docs/TASKS.md](docs/TASKS.md) — Agent role ownership, quality gates, and task/backlog status.
- [docs/sysadmin-guide.md](docs/sysadmin-guide.md) — CLI commands, options, `.env` settings, and production server operations (whenever CLI or server ops change).
- [wiki/](wiki/index.md) — Update affected pillar page(s) (preserving YAML frontmatter & relative links) and append a dated entry to [wiki/log.md](wiki/log.md).

## 2. Architectural & Code Quality Guardrails

- **Code File Size:** Target **~200 lines** per source file and **strictly `< 300` lines** (`eslint` `max-lines: 299` + `npm run check:lines`). Split helpers, routes, and UI subcomponents proactively.
- **Type Safety & Clean Code:** Zero `any`; honor DRY and SRP.
- **Extractable Packages:** Packages under `packages/*` MUST NEVER import from `apps/*`.
- **Browser / Metro Purity:** `packages/shared/src/index.ts` MUST NEVER import `node:*` built-ins (keep Node-only crypto/OTP helpers under `@checklist/shared/otp`).
- **Fail-Closed Auth & RBAC:** Every non-public endpoint enforces `requireAuth`, `requireRole` / `hasRole`, tenant isolation (`tenant_id`), and resource ownership.
- **UI Design Isolation:** Web (`apps/web/src`) and Mobile (`apps/mobile/src`) MUST consume tokens/styles from `@checklist/ui-design` with zero hardcoded `#hex` literals.

## 3. Mandatory Verification Gate

Before committing or claiming completion:
1. Add or update unit tests and live PostgreSQL integration tests (`*_test` schemas, never `public` or `checklist_v2`).
2. Run:
   ```bash
   npm run build && npm run typecheck && npm run lint && npm run check:lines && npm test
   ```
3. If `wiki/` was touched, verify all relative markdown links resolve to existing files.
4. Keep `apps/mobile/android/` and `apps/mobile/ios/` untracked (Expo CNG).
