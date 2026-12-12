---
title: Testing Strategy, Guards & Quality Gates
pillar: development
status: active
updated: 2026-12-12
sources:
  - package.json
  - apps/api/package.json
  - packages/shared/src/browser-safe.test.ts
  - packages/ui-design/src/token-discipline.test.ts
related:
  - dev-environment.md
  - codebase-and-packages.md
  - ../05-operations/troubleshooting-runbook.md
---

# Testing Strategy, Guards & Quality Gates

## 1. Automated Verification Commands

Run the full quality gate from the repository root before merging to `main`:

```bash
npm run build        # Topological tsc build across all packages + Vite web bundle
npm run typecheck    # Strict TypeScript --noEmit across all 12 workspaces (incl. mobile)
npm run lint         # ESLint (zero `any`, zero unused vars, max-lines <= 299)
npm run check:lines  # Reports files > 200 lines and fails if any >= 300 lines
npm run test:unit    # Fast mocked/pure unit tests across all packages and apps
npm run test:integration  # Live PostgreSQL integration suites against isolated *_test schemas
```

---

## 2. Test Layers & Isolation

### Unit Tests (`test:unit`)
- **`@checklist/shared`:** JIT add/subtract resolver, Zod schemas, OTP generation/hashing, `en`/`sv`/`es` i18n completeness, and **`browser-safe.test.ts`** (walks every import from `src/index.ts` and fails if any `node:*` built-in leaks into Web/Metro).
- **`@checklist/ui-design`:** CSS var generation, >= 44pt/48dp touch targets, WCAG AA contrast, and **`token-discipline.test.ts`** (scans `apps/web/src` & `apps/mobile/src` and fails if any hardcoded `#hex` color exists outside `@checklist/ui-design`).
- **`@checklist/llm`, `storage`, `time-tracking`, `hems-sync`, `template-import`:** Mocked HTTP/DB/FS tests covering `<think>` stripping, graceful timeouts, path-traversal prevention, double-start guards, PII column exclusion, and real temp `.xlsx`/`.csv`/`.json` parsing.
- **`@checklist/api`, `cli`, `web`, `mobile`:** Password/JWT/env config tests, CLI error detail formatting (`HTTP 400` field reasons), Web 401 refresh & view routing, Mobile 48h confirmed-sync-only photo purge rules.

### Live PostgreSQL Integration Tests (`test:integration`)
Integration suites run sequentially (`--no-file-parallelism` in `apps/api`) against dedicated `*_test` schemas—**never** touching `public` or `checklist_v2` (`resetTestSchema` throws if schema does not end in `_test`):

| Suite | Schema | What It Verifies Live |
|---|---|---|
| `packages/db/src/db.integration.test.ts` | `checklist_test` | `0001`+`0002` migrations, tenant isolation, 1:N sites, JIT snapshots, translation cache, retention transitions |
| `apps/api/src/api.integration.test.ts` | `checklist_test` | Fail-closed `401`/`403`, OTP invite→activate→login→refresh, multi-site JIT + LLM cache/fallback, immutable JPEG photos, GPS time tracking, sign-off, 23m/24m/+2y purge |
| `apps/api/src/enhancements.integration.test.ts` | `checklist_enh_test` | Translated job types (`?lang=en`), `givenName`/`familyName`, `/api/v1/employees`, customer `defaultJobTypeId` fallback & override, `POST /api/v1/templates/import` |
| `apps/api/src/cli.integration.test.ts` | `checklist_cli_test` | **Zero-mock** end-to-end `checklist-admin` commands against real Fastify + PostgreSQL (`migrate`, `bootstrap-admin`, `health`, `activate`, `login`, `invite-user`, `invite-employee`, `list-employees`, `list-job-types --lang`, `import-template`, `sync-hems --dry-run`, `run-retention --dry-run`) |
