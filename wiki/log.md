---
title: Project & Wiki Changelog
pillar: governance
status: active
updated: 2026-12-18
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

## 2026-12-16 — Co-Host SQL Server 2022 Express on `sincera-mini` (`192.168.2.20`)
- **Action:** Provisioned a 15 GiB `ext4` loopback volume (`/var/lib/mssql/data.img` → `/var/lib/mssql/data`) and Podman Quadlet (`mssql.service`, SQL Server 2022 Express `MSSQL_MEMORY_LIMIT_MB=2048` / `--memory=2560m`, `StopTimeout=40`), locked TCP `1433` to `192.168.2.0/24` via `firewalld` + `raw PREROUTING` rules before `netavark` DNAT, migrated 9 `BLA*` databases from `192.168.2.9` and production `HEMS_Econ` (14 tables / 9,553 rows / 22 SQL modules) from `192.168.2.217` (SQL Server 2025 Express) with 100% `BINARY_CHECKSUM` & identity parity, applied Option A (`SIMPLE` recovery, shrunk logs, `512 MB` max log, `DBCC CHECKDB`), installed `mssql-backup.timer` (`02:00` nightly `zstd` backups with 7-day retention), and switched `/etc/checklist/api.env` `HEMS_SQL_HOST` to `127.0.0.1`.
- **Deliverables & Docs Updated:** Added [deploy/systemd/mssql.container](../deploy/systemd/mssql.container), [deploy/systemd/mssql-backup.service](../deploy/systemd/mssql-backup.service), [deploy/systemd/mssql-backup.timer](../deploy/systemd/mssql-backup.timer), and [deploy/scripts/mssql-backup.sh](../deploy/scripts/mssql-backup.sh); updated [deploy/README.md](../deploy/README.md), [docs/sysadmin-guide.md](../docs/sysadmin-guide.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), [Linux Server Deployment](04-deployments/linux-server-mini-pc.md), and [Glossary](06-reference/glossary.md).

## 2026-12-16 — Best-Effort Windows `HEMS_Econ` Sync Timer (`hems-win-sync.timer`)
- **Action:** Added `hems-win-sync.service` and `hems-win-sync.timer` on `sincera-mini` (`07:30`, `12:30`, `17:30`, `21:30` daily) running `/usr/local/sbin/hems-win-sync.mjs` (`/etc/checklist/hems-win-sync.env`) to pull `HEMS_Econ` changes from the Windows 11 PC (`192.168.2.217:1433`, SQL Server 2025 Express) into local SQL Server 2022 Express (`127.0.0.1:1433`) via `BINARY_CHECKSUM` diff + single-transaction refresh (with staging-DB rebuild fallback on schema change), exiting `0` cleanly (`SKIP`) whenever the Windows PC is offline or asleep.
- **Deliverables & Docs Updated:** Added [deploy/systemd/hems-win-sync.service](../deploy/systemd/hems-win-sync.service), [deploy/systemd/hems-win-sync.timer](../deploy/systemd/hems-win-sync.timer), [deploy/scripts/hems-win-sync.mjs](../deploy/scripts/hems-win-sync.mjs), [deploy/scripts/hems-win-sync-lib.mjs](../deploy/scripts/hems-win-sync-lib.mjs), and [deploy/scripts/hems-win-sync-rebuild.mjs](../deploy/scripts/hems-win-sync-rebuild.mjs); updated [deploy/README.md](../deploy/README.md), [docs/sysadmin-guide.md](../docs/sysadmin-guide.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and [Linux Server Deployment](04-deployments/linux-server-mini-pc.md).

## 2026-12-16 — Nightly PostgreSQL & Encrypted Google Drive Backups (`pg-backup` + `offsite-backup`)
- **Action:** Installed `rclone 1.76.1` on `sincera-mini`, deployed & verified `pg-backup.timer` (`02:15` daily, `pg_dump --format=custom --compress=zstd checklist`, `pg_restore --list` verification, 7-day retention), and deployed `offsite-backup.service` / `offsite-backup.timer` (`02:30` daily) plus `/usr/local/sbin/setup-gdrive-rclone.sh` for interactive Google Cloud OAuth (`drive.file`) + `rclone crypt` (`--obscure`) off-site sync of SQL Server backups, PostgreSQL dumps, uploads, and host configs.
- **Deliverables & Docs Updated:** Added [deploy/scripts/pg-backup.sh](../deploy/scripts/pg-backup.sh), [deploy/systemd/pg-backup.service](../deploy/systemd/pg-backup.service), [deploy/systemd/pg-backup.timer](../deploy/systemd/pg-backup.timer), [deploy/scripts/offsite-backup.sh](../deploy/scripts/offsite-backup.sh), [deploy/scripts/setup-gdrive-rclone.sh](../deploy/scripts/setup-gdrive-rclone.sh), [deploy/systemd/offsite-backup.service](../deploy/systemd/offsite-backup.service), [deploy/systemd/offsite-backup.timer](../deploy/systemd/offsite-backup.timer), and static [apps/web/public/privacy.html](../apps/web/public/privacy.html) (`https://sincera.casacam.net/privacy.html` for Google OAuth branding); updated [deploy/README.md](../deploy/README.md), [docs/sysadmin-guide.md](../docs/sysadmin-guide.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and [Linux Server Deployment](04-deployments/linux-server-mini-pc.md).

## 2026-12-16 — Structured Checklist Design, Hybrid Cadences, Swedish Catalog & RUT/B2B Pricing (`feat/structured-checklists`)
- **Action:** Implemented the 3-tier composable structured checklist system on branch `feat/structured-checklists`: migration `0005_structured_checklists_pricing.sql` (`room_blocks`, `room_block_items`, `checklist_addons`, `addon_items`, `template_blocks`, `site_rooms`, `site_addon_configs`, `job_addons`, `site_item_completions`, `checklist_templates.parent_template_id`, integer-öre pricing columns on `job_types`/`customers`/`sites`, and `modify` site overrides); pure `resolveStructuredChecklist` and integer-öre `calculateJobPriceEstimate` (RUT 50% vs B2B `exkl. moms`); idempotent `seedSwedishCatalog` (*Hemstädning*, *Storstädning*, *Flyttstädning [Mäklarsamfundet]*, *Visningsstädning*, *Kontorsstädning*, *Trappstädning*, 10 Room Blocks, 6 Add-Ons); fail-closed Employee price sanitizer (`sanitizer.ts`); 5-context LLM translation (`checklist_instruction`, `checklist_prerequisite`, `addon_name`); `checklist-admin seed-catalog`/`list-room-blocks`/`list-addons`; and Web + Mobile Catalog, Site Room multiplicity, Visit # + RUT preview, and collapsible room cards.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), [docs/sysadmin-guide.md](../docs/sysadmin-guide.md), [Codebase & Packages](02-development/codebase-and-packages.md), [Ops Lead Guide](03-usage/ops-lead-guide.md), [Employee Guide](03-usage/employee-guide.md), [Customer Guide](03-usage/customer-guide.md), [Sys Admin Handbook](03-usage/sysadmin-and-cli.md), and [Security & Privacy](05-operations/security-and-privacy.md).

## 2026-12-18 — Hosted Dev Server on `192.168.2.9` (`systemd` + Caddy)
- **Action:** Provisioned Debian 13 (`trixie`) host `192.168.2.9` (`docker`) with Node.js `v22.24.0`, Caddy `2.6.2`, and `poppler-utils`; synced branch `feat/structured-checklists` to `/opt/checklist` under system user `checklist`; configured `/etc/checklist/api.env` (`0640 root:checklist`, `NODE_ENV=development`, `HOST=127.0.0.1`, `PORT=3001`, `DATABASE_URL=postgres://checklist:checklist@127.0.0.1:5432/checklist`, `DATABASE_SCHEMA=checklist_v2`, `HEMS_SQL_HOST=127.0.0.1`); built workspaces and installed `/usr/local/bin/checklist-admin`; applied additive migrations `0002`–`0005` cleanly to `checklist_v2` (preserving all `124` customers and existing users); and enabled `/etc/systemd/system/checklist-api.service` + HTTP-only `:80` `/etc/caddy/Caddyfile` (`caddy.service`), verified via `/health`, `/ready`, `/openapi.json`, Web SPA `/`, and fail-closed `/api/v1/auth/me`.
- **Docs Updated:** [Dev Environment](02-development/dev-environment.md) and [Index](index.md).

## 2026-12-18 — Dev Review Fixes & Enhancements (`feat/structured-checklists`, Migration `0006`)
- **Action:** Fixed primary button text contrast (`--cl-color-text-inverse` in `apps/web/src/styles/app.css`); added migration `0006_floors_occupancy_classification_room_addons.sql` (`tenants` occupancy/pet duration defaults, `customers.customer_type`, `sites.occupant_count`/`pet_count`, `site_rooms.floor`, `job_checklist_items.floor`, `addon_room_blocks`); implemented locale-adjusted floor formatting (`@checklist/shared` `floors.ts`: SV `Bottenvåning`/`1 tr`, US EN `1st Floor`/`2nd Floor`, LatAm ES `Piso 1`/`Piso 2`); enforced two-factor RUT eligibility (`customer` AND `item` in `resolveEffectiveRutEligibility`); wired `translation_cache` hydration across room blocks, items, add-ons, and job types with pre-seeded US EN & LatAm ES catalog translations (`seedSwedishCatalogTranslations`, `source='manual'`); added room-block scoping for add-ons, inline Edit/Save/Cancel UI on Catalog & Templates, customer `private`/`company` classification UI, occupancy & pets Site Profile fields, and Sys Admin duration defaults endpoint/card (`GET`/`PUT /api/v1/admin/settings/duration`).
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md) and [wiki/log.md](log.md).

## 2026-12-18 — Automatic `HEMS_Econ` Customer Classification (`private` vs `company`)
- **Action:** Added `classifyHemsCustomerType()` in `@checklist/hems-sync` (`mappers.ts`) combining Swedish legal entity name suffixes (`AB`, `HB`, `KB`, `BRF`, `Aktiebolag`, `Ek. för.`) with read-only `INFORMATION_SCHEMA.COLUMNS`-safe `dbo.Bookings` / `dbo.Schedules` RUT/ROT history signals; updated `HemsEconSyncProvider` upserts to populate `customer_type` (and `is_rut_eligible = false` for companies) **only when `NULL`** so manual Operation Lead edits are never overwritten.
- **Docs Updated:** [docs/TASKS.md](../docs/TASKS.md) and [wiki/log.md](log.md).

## 2026-12-19 — Phase 7 Design Locked: Library Architecture, Unified Items, Employees Tab & Calm UX
- **Action:** Locked agreed Phase 7 architecture after UX review of `Catalog` and `Templates` on `192.168.2.9`: bottom-up `Library` model (**Items → Room Types → Premise Types → Job Types**) using **Reference + Sparse Metadata Overrides** during setup (keeping immutable copied snapshots at job dispatch); unified Add-Ons (bookable regular items not already active on a customer's checklist); dedicated `Employees` tab decoupled from login `users` so one `user` can link to a `customer`, an `employee`, or **both**; `Site Customizer` moved exclusively under `Customers`; `Inactivity Warnings` kept top-level with live count badge for both customers and employees; shallow 2-column master–detail layouts + modals replacing expanded forms and chip walls.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and [wiki/log.md](log.md).

## 2026-12-19 — Phase 7 Implemented (`T7.1`–`T7.4`, Migration `0007`)
- **Action:** Implemented migration `0007_employees_catalog_items_categories.sql` (`employees`, `users.employee_id`, `catalog_items`, `catalog_item_room_blocks`, `room_block_item_links`, `job_types.category`, `checklist_templates.category`, plus idempotent backfills); updated `HemsEconSyncProvider` to sync `HEMS_Econ.dbo.Employees` into `employees` while preserving dual Customer+Employee links; added API routes (`/api/v1/employee-records`, `PATCH /api/v1/users/:userId/links`, `/api/v1/catalog-items`, `/api/v1/room-blocks/:blockId/item-links`) and `library-workflow.integration.test.ts`; replaced crowded `Templates` + `Catalog` tabs with calm 6-tab Ops Lead shell (`Jobs`, `Customers`, `Employees`, `Library` [`Items` → `Room Types` → `Premise Types` → `Job Types`], `Users` [dual linking], `Inactivity Warnings (N)`) featuring shallow 2-column master–detail + Create/Import modals, `+ Link Job Type` picker, and category-filtered Room Types.
- **Docs Updated:** [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and [wiki/log.md](log.md).

## 2026-12-19 — Items UX Polish, Manual Translation Editing, LLM `maxTokens` & Batched Sanitizer (`T7.5`)
- **Action:** Raised `@checklist/llm` default `max_tokens` to `32,768` (`LLM_MAX_TOKENS`, `DEFAULT_MAX_TOKENS`) and added `extractJsonObject()`; extended `PATCH /api/v1/catalog-items/:itemId` with `editingLanguage` so non-source edits persist directly to `translation_cache` (`source='manual'`) without overwriting canonical Swedish text; added 2-stage batched local-LLM sanitization preview/apply endpoints (`POST /api/v1/catalog-items/sanitize/{preview,apply}`) enforcing direct imperative Swedish phrasing, separate disinfection items, single `fettfilter` task, transactional `room_block_item_links` remapping, and soft-deactivation; updated `Library → Items` with translation loading banner, ultra-clean rows (`code` + heading only, decoupled from Room Types), pop-up `ItemEditorModal` (`Default Cadence` label + canonical reference), and `ItemSanitizeModal` dry-run diff UI.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), [docs/sysadmin-guide.md](../docs/sysadmin-guide.md), and [wiki/log.md](log.md).

## 2026-12-19 — Sanitizer Dedupe Fix, Manual-Create Check, Building-Block Filter & Translation Progress Bar (`T7.6`)
- **Action:** Fixed Stage 2 dedupe to merge split siblings across batches + added deterministic exact-text/code dedupe (`sanitize-dedupe.ts`) and active-item reuse on `/apply` (preventing `_2` suffixes); tightened cleaning-domain translation prompts in `@checklist/llm` (`Torka av` → `Wipe` / `Limpiar`, never `Secar`); added `POST /api/v1/catalog-items/sanitize/check-single` wired into `+ New Item` creation with `ItemSanitizeCheckBanner`; exposed `linkedRoomBlockIds` on `CatalogItemDto`; added `Items` column headings (`ID / Code`, `Item`, `Actions`), removed `"Bookable as add-on"` & `"Standard Task"`, added `In building blocks` / `Not in any building block` filters and read-only linked Room Types inside `ItemEditorModal`; implemented cache-first `?hydrate=cache` + chunked `POST /api/v1/catalog-items/translate-pending` powering a real `X / Y` progress bar.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and [wiki/log.md](log.md).

## 2026-12-19 — Soft-Delete Items (`DELETE /api/v1/catalog-items/:itemId`)
- **Action:** Added `DELETE /api/v1/catalog-items/:itemId` (`delete-item-route.ts`, `ops_lead`/`sys_admin`) to transactionally soft-deactivate an item (`is_active = false`) and unlink any `room_block_item_links` referencing it; added confirmation-guarded **Delete Item** action (`ItemEditorDeleteAction.tsx`) inside `ItemEditorModal` with EN/SV/ES translations and RBAC/unlink integration assertions in `library-sanitize.integration.test.ts`.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), and [wiki/log.md](log.md).

## 2026-12-19 — Sanitizer Rename-Collision Fix, Triplicate Cleanup & Spanish `"Secar"` Re-Translation
- **Action:** Fixed `1 → 1` `rename` collisions in `sanitize-route.ts` / `sanitize-codes.ts` to merge into existing active items instead of creating `_2`/`_3` suffixes and to retire inactive legacy code owners (`__old_<id>`); cleaned up the live `dammsug_golv` triplicate (`dammsug_golvet` + `dammsug_mattorna`), `dammsug_och_torka_golv` → `torka_av_golvet`, `_2` dryer/washer codes, and `entran` → `entren` on `192.168.2.9`; purged literal Spanish `"Secar ..."` LLM cache rows and re-translated them with the idiomatic cleaning-domain prompt.
- **Docs Updated:** [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) and [wiki/log.md](log.md).

## 2026-12-19 — Room Types Library Polish (`T7.7`)
- **Action:** Replaced stale legacy `b.items.length` sidebar counts with live active `linkedItemCount` from `room_block_item_links`; added `editingLanguage` manual translation support (`room-block-edit.ts`) to `PATCH /api/v1/room-blocks/:blockId` and soft-delete `DELETE /api/v1/room-blocks/:blockId`; built `RoomTypeEditorModal.tsx` (language-aware editing, `Canonical (SV)` reference, confirmation-guarded Delete) and polished `RoomTypesLibraryTab.tsx` with searchable alphabetical item picker, column headings, and `base + items = total min` summary.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and [wiki/log.md](log.md).

## 2026-12-19 — Room Type Inheritance (`T7.8`, Migration `0008`)
- **Action:** Added additive migration `0008_room_block_inheritance.sql` (`room_blocks.parent_room_block_id`); implemented cycle/self-parent guards and ancestor traversal (`room-block-inheritance.ts`, `room-block-links-route.ts`); merged ancestor items in `structured-loader.ts` for site/job resolution; exposed `inheritedItemCount`, effective `linkedItemCount`, and `inheritedLinks`; added **`Inherits from`** selector in `RoomTypeEditorModal` and read-only inherited badges in `RoomTypeItemList`.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and [wiki/log.md](log.md).

## 2026-12-19 — Premise Types Library Polish (`T7.9`)
- **Action:** Fixed missing `category` persistence in `PATCH /api/v1/templates/:templateId`; added `template-edit.ts` (`editingLanguage` manual translation edits, `GET /api/v1/templates?lang=` hydration with live `blockCount`, soft-delete `DELETE /api/v1/templates/:templateId`); reorganized `PremiseTypesLibraryTab` into **`Residential`** and **`Commercial`** (`Offices`, `Properties`), built `PremiseTypeEditorModal` and headed `PremiseTypeBlocksTable` (editable `defaultQuantity`, searchable Room Type picker), reframed `"Import"` as **`Extract Doc`**, and added `premise-types.integration.test.ts`.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and [wiki/log.md](log.md).

## 2026-12-19 — Dedicated `Sanitize (LLM)` Button on Every Library Sub-Tab (`T7.10`)
- **Action:** Added scoped entity sanitization endpoints (`POST /api/v1/library/sanitize/:scope/{preview,apply}` in `sanitize-entities.ts` / `sanitize-entities-route.ts`) with dedicated Swedish prompts for `room_types`, `premise_types`, and `job_types`; built shared `LibraryEntitySanitizeModal.tsx` and wired **`Sanitize (LLM)`** buttons into `RoomTypesLibraryTab`, `PremiseTypesLibraryTab`, and `JobTypesLibraryTab`; added `library-entity-sanitize.integration.test.ts`.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/TASKS.md](../docs/TASKS.md), and [wiki/log.md](log.md).

## 2026-12-19 — Executable `split` & `inherit` Actions in Room/Premise Type Sanitizer
- **Action:** Upgraded `room_types` and `premise_types` sanitization (`sanitize-entities.ts`, `sanitize-entities-apply.ts`, `sanitize-entities-route.ts`, `LibraryEntitySanitizeModal.tsx`) so compound room **`split`** (distributing `room_block_item_links`, remapping `template_blocks`, soft-deactivating old rows) and **`inherit`** suggestions are pre-checked, enabled, and applied transactionally instead of greyed-out advisory notes.
- **Docs Updated:** [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) and [wiki/log.md](log.md).

## 2026-12-19 — Curated 27 Swedish Room Types + Inherited-Item Subtraction (`is_active = false`)
- **Action:** Added inherited-item subtraction (`×` excludes an inherited item via `room_block_item_links.is_active = false` with one-click Restore, accurate effective counts); replaced the 10 starter rooms in `swedish-catalog-rooms.ts`, `swedish-catalog-translations.ts`, `swedish-catalog-templates.ts`, and `seed-swedish-catalog.ts` (wiring `parentRoomBlockCode` → `parentRoomBlockId`) with the curated **27-room Swedish catalog** (including `Inglasad balkong` → `Balkong`, `Pentry / Fikarum` → `Kök`, `WC (Kontor)` → `WC`, `Gemensam tvättstuga` → `Tvättstuga`, separating `Badrum` from `WC` and `Tvättstuga`); and applied the 27 rooms + EN/ES translations (`source='manual'`) cleanly to `checklist_v2` on `192.168.2.9`.
- **Docs Updated:** [docs/PRD.md](../docs/PRD.md), [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), and [wiki/log.md](log.md).
