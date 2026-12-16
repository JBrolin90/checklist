---
title: Project & Wiki Changelog
pillar: governance
status: active
updated: 2026-12-12
sources:
  - git log --oneline
related:
  - index.md
  - SCHEMA.md
---

# Chronological Activity Log (Append-Only)

This log records architectural milestones, builds, live deployments, and wiki updates in chronological order.

---

## 2026-12-10 — Architecture Alignment & Baseline (`a03b717`)
- **Action:** Captured original vision in [Prompt1.md](../Prompt1.md); audited Incarnation 1 (`/home/joachim/lab/checklist`) and chose **Clean-Slate V2 with Selective Harvest**.
- **Deliverables:** Synthesized [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and reusable templates in [docs/templates/](../docs/templates/README.md).
- **Rule Added:** ~200-line target and strict `< 300`-line hard limit per source code file.

## 2026-12-11 — Monorepo Bootstrap & Core Packages (`17609b5` → `0ac2844`)
- **Action:** Bootstrapped npm workspaces, `tsconfig.base.json`, ESLint `max-lines` (`299`), and `scripts/check-file-lines.mjs`.
- **Deliverables:** Built 6 extractable packages via Gemini 4 Neon (Medium) swarm: `@checklist/shared`, `@checklist/db` (Drizzle + `0001_initial.sql`), `@checklist/llm`, `@checklist/storage`, `@checklist/time-tracking`, and isolated `@checklist/ui-design`.
- **Verified:** All unit tests + live PostgreSQL `checklist_test` integration tests passing.

## 2026-12-11 — Backend API, Clients, QA & Regression Guards (`04819fa` → `c0f94da`)
- **Action:** Built `@checklist/hems-sync`, `@checklist/api` (fail-closed Fastify + SSE), `@checklist/cli`, `deploy/` (`systemd` + Caddy), `@checklist/web` (React 19.3 + Vite), and `@checklist/mobile` (Expo SDK 58).
- **QA Fixes (`6b53e01`):** Isolated `node:crypto` OTP helpers into `@checklist/shared/otp` subpath so Metro Android bundles cleanly (`669 modules`); removed remaining mobile hex literals.
- **CLI & Regression Suites (`cdb1a5e`, `c0f94da`, `9a2c0c1`, `07bec9d`):** Added zero-mock live CLI-to-API integration test (`checklist_cli_test`), `browser-safe.test.ts`, `token-discipline.test.ts`, `config.unit.test.ts`, and field-level `HTTP 400` validation details in CLI errors.

## 2026-12-11 — Operator Refinements & Sys Admin Guide (`6d5064c`)
- **Action:** Added additive migration `0002_names_jobtypes_defaults.sql` (`given_name`/`family_name` on users & customers, `default_job_type_id` on customers & sites, `source_language` on `job_types`, `'job_type'` context in `translation_cache`).
- **Deliverables:** Built extractable `@checklist/template-import` (Canonical JSON + PDF/Excel → LLM on-the-fly conversion); added CLI commands `list-employees`, `invite-employee`, `deactivate-employee`, `config db`, `config llm`, `import-template`, `list-job-types --lang`; updated `docs/PRD.md` & `docs/ARCHITECTURE.md`; authored [docs/sysadmin-guide.md](../docs/sysadmin-guide.md) (Chapter 1).

## 2026-12-11 — Fedora 45 Mini PC Provisioning (`89df80a`)
- **Action:** Provisioned `sincera-mini` (`192.168.2.20`) headless (`multi-user.target`, 182 consumer packages removed), installed Node `22.23.4`, local PostgreSQL `18.3`, and Caddy `2.11.9`, locked `firewalld` to `public` (`ssh`/`http`/`https`), configured SELinux `httpd_can_network_connect`, deployed `/opt/checklist` under `checklist` user, ran migrations `0001`+`0002`, and added Chapter 2 to [docs/sysadmin-guide.md](../docs/sysadmin-guide.md).

## 2026-12-12 — Public HTTPS & Standalone Android APK Sideload (`a81bc87`)
- **Action:** Fixed `/etc/caddy/Caddyfile` (`sincera.casacam.net {`) and verified live Let's Encrypt HTTP/2 + HTTP/3 TLS at `https://sincera.casacam.net`.
- **Mobile Toolchain & Sideload:** Installed Temurin JDK 21 (`~/Android/jdk-21`) and Android SDK (`~/Android/Sdk`, API 36), set `https://sincera.casacam.net` as `DEFAULT_API_BASE_URL`, built standalone `arm64-v8a` release APK (`28 MB`, `com.checklist.field`), and sideloaded + launched it via USB `adb` on Pixel 7 Pro (`2B211FDH3009TG`).

## 2026-12-12 — LLM Wiki Initialization
- **Action:** Created OKF-structured `wiki/` across 6 pillars (`01-overview` through `06-reference`), `SCHEMA.md`, `index.md`, `log.md`, and root `README.md`.

## 2026-12-12 — Multi-Role RBAC, Role Selector UI & Persistent `AGENTS.md`
- **Action:** Added additive PostgreSQL migration `0003_user_roles.sql` (`users.roles TEXT[]`, GIN index), shared multi-role helpers (`@checklist/shared` `roles.ts`), `PATCH /api/v1/users/:userId/roles` (with `sys_admin` protection), CLI `set-user-roles` + multi-role `invite-user`, Web & Mobile `RoleSelector` widgets + inline role editors + multi-role workspace switchers, and root [AGENTS.md](../AGENTS.md) enforcing living documentation and verification gates.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), [docs/sysadmin-guide.md](../docs/sysadmin-guide.md), [ADR-013](01-overview/decisions-adr.md), [Ops Lead Guide](03-usage/ops-lead-guide.md), [Sys Admin Handbook](03-usage/sysadmin-and-cli.md), [Security & Privacy](05-operations/security-and-privacy.md), and [FAQ](06-reference/qa-and-faq.md).

## 2026-12-12 — Clickable Header Role Tabs & Live Self-Role Refresh
- **Action:** Made top-left header role chips directly clickable (`role="tablist"` on Web [AppShell.tsx](../apps/web/src/components/AppShell.tsx), tappable `RoleBadge` pills on Mobile [NativeHeader.tsx](../apps/mobile/src/components/NativeHeader.tsx)), and added immediate `refreshUser()` / `api.me()` session refresh when a user edits their own roles.
- **Docs Updated:** [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [Ops Lead Guide](03-usage/ops-lead-guide.md).

## 2026-12-12 — Operation Lead LLM Template Import, Multi-Job-Type Templates & Base Checklist Customization
- **Action:** Implemented migration `0004_templates_sections_base_checklists.sql` (`template_job_types` M:N + exclusive default per job type, `section_name` on template items/overrides/snapshots, `base_template_id` on customers & sites, `jobs.template_id`, and `checklist_section` translation context); extended `@checklist/template-import` with pure-Node `.docx`/`.odp`/`.odt` extractors, buffer parsing, and section-aware LLM conversion; added `POST /api/v1/templates/parse-document`, `PUT /api/v1/templates/:id/job-types`, `PATCH /api/v1/site-overrides/:id`, and `GET /api/v1/sites/:siteId/resolved-checklist`; built Web Ops Lead LLM importer, multi-job-type editor, customer/site base checklist selector & customizer, Mobile `CustomerChecklistCard`, and section-grouped Employee/Customer checklists.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), [docs/sysadmin-guide.md](../docs/sysadmin-guide.md), [Ops Lead Guide](03-usage/ops-lead-guide.md), [Codebase & Packages](02-development/codebase-and-packages.md), [Localization & LLM](05-operations/localization-and-llm.md), and [Sys Admin Handbook](03-usage/sysadmin-and-cli.md).

## 2026-12-12 — Universal Fallback LLM Inference (OpenRouter `qwen/qwen4-35b-a3b`)
- **Action:** Added shared primary + fallback chat completion helper (`@checklist/llm` `requestChatCompletionWithFallback` with OpenRouter `reasoning: { enabled: false }` support), wired `LLM_FALLBACK_BASE_URL` / `LLM_FALLBACK_MODEL` / `LLM_FALLBACK_API_KEY` / `LLM_FALLBACK_TIMEOUT_MS` across `OpenAiCompatibleTranslationProvider`, `@checklist/template-import` (`convertRawTemplateWithLlm`), `apps/api`, `apps/cli` (`config llm --fallback-*` and `import-template`), and `scripts/translate-ui.ts`.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/sysadmin-guide.md](../docs/sysadmin-guide.md), [deploy/README.md](../deploy/README.md), [Localization & LLM](05-operations/localization-and-llm.md), and [Sys Admin Handbook](03-usage/sysadmin-and-cli.md).
