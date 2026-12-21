# Implementation Plan & AI Agent Task Breakdown — Checklist Management System (V1)

> **Status:** Ready for Phase 0 Kickoff  
> **Delivery Model:** AI Agent Team orchestrated by Product Owner / Human Lead  
> **Git Strategy (V1):** `main` + short-lived feature branches (`feat/<scope>-<name>`, `fix/<scope>-<name>`), Conventional Commits, automated quality gates before merge

---

## 1. AI Agent Development Roles & Ownership

To enforce **SRP**, **DRY**, and clean boundaries, work is divided across specialized AI agent roles with clear directory ownership:

| Role | Owned Directories / Artifacts | Core Responsibilities |
|---|---|---|
| **Principal Architect** | `docs/*`, `packages/shared`, ADRs, PR architecture reviews | Owns API/DTO contracts, dependency graph enforcement (zero cycles), DB bounded contexts, and cross-module design decisions |
| **UI Designer** | `packages/ui-design` | Owns visual tokens (colors, spacing, typography), semantic states, responsive web & native mobile layout specifications, and isolated component style refinement—decoupled from business logic so UI can evolve independently |
| **Backend / Platform Engineer** | `packages/db`, `packages/llm`, `packages/storage`, `packages/time-tracking`, `packages/hems-sync`, `apps/api` | Implements extractable libraries, Drizzle migrations, fail-closed auth/RBAC, Fastify route modules, SSE peer hub, translation pipeline, and retention jobs |
| **Web Engineer** | `apps/web` | Implements React + Vite SPA views for Employee, Customer, Operation Lead, and Sys Admin using `packages/ui-design` and `packages/shared` |
| **Mobile Engineer** | `apps/mobile`, `apps/ios` | Implements unified Expo SDK 58 Android app and native **iOS 27 SwiftUI + Liquid Glass** app (`ChecklistField`: Keychain auth, `URLSession` SSE peer sync, `AVFoundation` sandboxed JPEG capture & 48h synced purge) consuming `@checklist/ui-design` tokens & `@checklist/shared` i18n |
| **CLI & Ops Engineer** | `apps/cli`, `deploy/systemd/*` | Implements `checklist-admin` CLI, native Linux `systemd` units, Caddyfile TLS config, DDNS integration, and local PostgreSQL test-schema setup |
| **QA & Security Reviewer** | `**/*.test.ts`, security & integration suites | Verifies unit tests per module/submodule, PostgreSQL test-schema integration tests, fail-closed auth/RBAC, tenant isolation, and `en`/`sv`/`es` i18n completeness |

---

## 2. Quality Gates (Mandatory Before Merging Any Feature Branch)

1. **Static Safety & File Size:** `npm run build`, `npm run typecheck`, `npm run lint`, and `npm run check:lines` (covering `.ts`/`.tsx`/`.js`/`.jsx`/`.mjs`/`.swift`) pass across all workspaces with zero errors, enforcing the **~200-line target / strict < 300-line maximum** (`max-lines: 299`).
2. **Module Isolation:** No circular imports; `packages/*` never imports from `apps/*`; routes never import raw `pg.Pool` directly; `packages/shared/src/index.ts` never imports `node:*`.
3. **Unit Tests:** Every extractable package and API submodule has passing unit tests (`npm test`).
4. **Database Integration Tests:** Passing tests against isolated PostgreSQL **`*_test` schemas** (`checklist_test`, `checklist_enh_test`, `checklist_cli_test`, `checklist_roles_test`, `checklist_db_roles_test`) via `vitest run --no-file-parallelism`.
5. **Security Check:** Every new endpoint explicitly declares `requireAuth`, `requireRole` / `hasRole`, and tenant/resource guards; negative `401`/`403` tests (including `sys_admin` grant/revoke protection) are mandatory.
6. **UI Separation Check:** UI components consume design tokens/primitives from `packages/ui-design` with zero hardcoded `#hex` literals.
7. **Living Documentation Gate (`AGENTS.md`):** Every feature, schema, endpoint, CLI, or UI change updates `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/TASKS.md`, `docs/sysadmin-guide.md`, and `wiki/*` in the same commit with verified relative links.

---

## 3. Phased Delivery & Parallel Workstream Graph

```mermaid
flowchart LR
    P0["Phase 0: Monorepo Bootstrap & Tooling"]
    P1["Phase 1: Extractable Core Packages (shared, db, llm, storage, time, ui-design)"]
    P2["Phase 2: Backend API, Fail-Closed Auth & SSE Peer Hub"]
    P3A["Phase 3A: Web SPA (All 4 Roles)"]
    P3B["Phase 3B: Unified Mobile App (Expo iOS/Android)"]
    P3C["Phase 3C: Sys Admin CLI & HEMS_Econ Sync"]
    P4["Phase 4: Retention Engine, i18n Pipeline & E2E Hardening"]
    P5["Phase 5: Native Linux systemd & Caddy Deployment"]

    P0 --> P1
    P1 --> P2
    P2 --> P3A
    P2 --> P3B
    P2 --> P3C
    P1 -. UI Designer parallel track .-> P3A
    P1 -. UI Designer parallel track .-> P3B
    P3A --> P4
    P3B --> P4
    P3C --> P4
    P4 --> P5
```

---

## 4. Detailed Task Breakdown

### Phase 0 — Monorepo Bootstrap & Developer Environment
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T0.1** | Configure `pnpm` workspace, root `tsconfig.base.json`, ESLint/Prettier, Vitest runner, and workspace scripts (`build`, `typecheck`, `lint`, `test:unit`, `test:integration`) | Principal Architect | Repo root | `pnpm -r build` and `pnpm -r typecheck` pass cleanly |
| **T0.2** | Configure dev environment templates (`.env.example`) & PostgreSQL test-schema bootstrap helper (`checklist_test`) targeting dev PostgreSQL (`192.168.2.9`) | CLI & Ops Engineer | `packages/db`, root | Test schema resets cleanly and passes connectivity smoke test |
| **T0.3** | Commit initial repo hygiene (`.gitignore`, `Prompt1.md`, `docs/*`) on `main` | CLI & Ops Engineer | Git repo | Clean `git status` and conventional commit history |

---

### Phase 1 — Extractable Core Packages (Independent Libraries)
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T1.1** | Build `packages/shared`: domain types, Zod API schemas, `en`/`sv`/`es` static UI i18n scaffold, pure JIT resolver (`base + add/subtract` with optional cadence hook), OTP alphabet utilities | Principal Architect | `packages/shared` | 100% unit test coverage on JIT resolver, schemas, and OTP helpers |
| **T1.2** | Build `packages/db`: Drizzle schema (Core Master Data + Checklist Domain + Translation Cache + Sync Runs), SQL migrations, tenant-scoped repository interfaces | Backend Engineer | `packages/db` | Migrations apply idempotently to `checklist_test`; repo integration tests pass |
| **T1.3** | Build `packages/llm`: `TranslationProvider` port + `OpenAiCompatibleTranslationProvider` (batched JSON translation, Qwen4 `enable_thinking: false`, `<think>` stripping, timeout/graceful degradation) + `NoopTranslationProvider` | Backend Engineer | `packages/llm` | Unit tests with mocked HTTP (success, timeout, `<think>` tags) + optional live smoke test against `192.168.2.5:9931` |
| **T1.4** | Build `packages/storage`: `StorageProvider` port + `LocalDiskStorageProvider` (tenant/date partitioning, SHA-256 verification, stream read, retention delete) | Backend Engineer | `packages/storage` | Unit tests using temp directory verifying put/get/delete & path-traversal protection |
| **T1.5** | Build `packages/time-tracking`: `TimeTrackingProvider` port + `ClockEventMetadata` (GPS-ready optional location payload) + V1 PostgreSQL-backed Start/Stop adapter | Backend Engineer | `packages/time-tracking` | Unit + DB integration tests for start/stop transitions and metadata persistence |
| **T1.6** | Build `packages/ui-design`: isolated design tokens (colors, typography, spacing, radii, semantic statuses), layout blueprints, and platform-adaptive design specs for Web & Native Mobile | UI Designer | `packages/ui-design` | Storybook/preview or snapshot tests; zero dependency on `apps/*` or network logic |

---

### Phase 2 — Backend API (`apps/api`), Fail-Closed Security & Real-Time Peer Hub
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T2.1** | Fastify composition root + Zod/OpenAPI 3.1 auto-docs + `pino` redacted logging + `/health` and `/ready` endpoints | Backend Engineer | `apps/api` | OpenAPI JSON served; `/ready` checks PG + storage |
| **T2.2** | Fail-closed Auth & Multi-Role RBAC module: `invite` (oral 8-char OTP, `roles[]`), `PATCH /api/v1/users/:userId/roles`, `activate`, `login`, `refresh`, `logout`, `me`, global `requireAuth`, `hasRole` / `requireRole`, resource ownership guards | Backend Engineer | `apps/api/src/modules/auth`, `master-data` | Integration tests confirm **every** protected route rejects unauthenticated/wrong-role/wrong-tenant calls with `401`/`403` and protects `sys_admin` roles |
| **T2.3** | Master Data & Template modules: CRUD for Customers, Sites (1:N), Job Types, Multi-Job-Type Templates (`template_job_types` with default per job type), LLM Document Import (`POST /api/v1/templates/parse-document` + `/import`), Customer/Site `base_template_id`, and Site Add/Subtract/Edit Overrides (`GET /api/v1/sites/:siteId/resolved-checklist`) | Backend Engineer | `apps/api/src/modules/master-data`, `templates` | Integration tests verify multi-job-type defaults, base checklist resolution, section translation, & tenant isolation |
| **T2.4** | Jobs, JIT Session Generation & Translation Orchestration: schedule/assign jobs (1..N crew), `GET /api/v1/my-jobs/today` (daily pre-generation + PG cache + batched LLM call + graceful fallback) | Backend Engineer | `apps/api/src/modules/jobs`, `translations` | Integration tests verify immutable snapshots, mixed-language items (`sv`/`es`), cache reuse, and degraded fallback |
| **T2.5** | Execution, SSE Peer Sync, Notes, Immutable Photos & Sign-Off: item toggle + `job_item_events` audit, SSE stream (`/api/v1/jobs/:id/events`), append-only notes + async LLM translation, multipart JPEG upload (no employee delete), Start/Stop time entries, optional customer sign-off | Backend Engineer | `apps/api/src/modules/jobs`, `realtime`, `media` | Integration tests verify SSE broadcast to peers, photo immutability, note translation, and sign-off gating |

---

### Phase 3 — Clients & External Sync (Parallel Workstreams)

#### Phase 3A — Unified Web SPA (`apps/web`)
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T3A.1** | Web shell: React + Vite, typed API client, auth flow (oral OTP activation + login), language switcher (`en`/`sv`/`es`), consuming `packages/ui-design` | Web Engineer + UI Designer | `apps/web` | Builds cleanly; i18n switches live; strict role routing |
| **T3A.2** | Operation Lead Web views: Customer/Site management (with Default Job Type & Base Checklist selectors), LLM Document Template Importer (`.pdf`/`.docx`/`.odp`/`.odt`/`.xlsx`/`.csv`/`.txt`/`.json`), Multi-Job-Type Template Editor, Site Checklist Customizer (add/edit/exclude/restore + section headings), Job dispatch with auto-filled defaults & template override, live monitor (15–30s refresh + manual refresh + visible timestamp), Inactivity Warning inbox, HEMS Sync trigger | Web Engineer | `apps/web` | All O-L workflows verified end-to-end against local API |
| **T3A.3** | Customer Web view: Live job tracker (15–30s auto-refresh + manual refresh + visible timestamp), translated notes with "Show original" toggle, exception photo viewer, conditional Sign-Off button (visible only when enabled) | Web Engineer | `apps/web` | Verified that sign-off button is hidden when disabled and functional when enabled |
| **T3A.4** | Employee & Sys Admin Web views: Employee daily checklist execution on web; Sys Admin health/config/user/retention/sync overview; multi-role `RoleSelector`, inline role editing, and header workspace switcher | Web Engineer | `apps/web` | Role-scoped views & multi-role switching verified against `403` guard boundaries |

#### Phase 3B — Unified Mobile App (`apps/mobile` — Expo SDK 58, Android & iOS)
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T3B.1** | Expo SDK 58 monorepo setup (Metro hoisting, `react-native-safe-area-context`, native stack/tab navigation), `expo-secure-store` auth, `expo-localization` default language, consuming `packages/ui-design` | Mobile Engineer + UI Designer | `apps/mobile` | Clean Android & iOS native look/feel; zero status-bar overlap on edge-to-edge Android |
| **T3B.2** | Employee Mobile flow: Daily shift pre-fetch (multiple jobs/day), Start/Stop time tracking, real-time SSE peer updates, complete/uncomplete checkboxes, append-only notes | Mobile Engineer | `apps/mobile` | Live two-device (or device + web) test confirms instant peer checkbox sync |
| **T3B.3** | Sandboxed BYOD Exception Photo manager: `expo-camera` + `expo-image-manipulator` JPEG compression → cellular upload → private app dir storage (never personal gallery) + automatic 2-day purge of **server-confirmed synced** files only (with pending-upload warning) | Mobile Engineer | `apps/mobile` | Unit tests for purge logic (never deletes unsynced); device verification confirms gallery untouched |
| **T3B.4** | Customer & Operation Lead Mobile views: Customer live tracking (15–30s refresh + timestamp + conditional sign-off on customer's device); O-L quick status, crew overview, `CustomerChecklistCard` (base template selector + site add/exclude customization), multi-role `RoleSelector` / `InviteUserCard` / `UsersRolesListCard`, and multi-role header workspace switcher | Mobile Engineer | `apps/mobile` | Verified role-adaptive navigation and workspace switching across all roles in single app |

#### Phase 3C — Sys Admin CLI (`apps/cli`) & `HEMS_Econ` Sync (`packages/hems-sync`)
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T3C.1** | Build `packages/hems-sync`: read-only SQL Server `HEMS_Econ` provider syncing `dbo.Jobs`, `dbo.Customers` (+ default `sites`), and `dbo.Employees` (strictly excluding `PersonalNumber`, payroll, bank, pricing; `--dry-run` + `sync_runs` audit) | Backend Engineer | `packages/hems-sync` | Unit tests for field mapping/exclusion + idempotent live dry-run/run verification against dev SQL Server |
| **T3C.2** | Build `apps/cli` (`checklist-admin`): authenticated Admin API commands (`health`, `login`, `invite-user`, `list-users`, `deactivate-user`, `list-customers`, `list-job-types`, `sync-hems`, `run-retention`) + local `bootstrap-admin` and `migrate` | CLI & Ops Engineer | `apps/cli` | CLI command tests + verified help output & live API execution |

---

### Phase 4 — Retention Engine, LLM Static i18n & Security/QA Hardening
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T4.1** | Customer Retention Scheduler: daily job detecting 23-month inactivity (creates O-L warning notification), 24-month auto-inactivation, and +2-year post-inactivation purge (DB + `StorageProvider.delete` for expired photos) | Backend Engineer | `apps/api/src/modules/retention` | Time-mocked integration tests (`Clock` port) verify exact 23m / 24m / +2y transitions |
| **T4.2** | LLM-assisted Static UI Translation script: translates English UI bundle (`en`) → `sv` & `es` via `packages/llm` with key-completeness validation | Backend Engineer + QA | `packages/shared/scripts` | Automated check guarantees zero missing UI keys across `en`, `sv`, `es` |
| **T4.3** | Full Security & Multi-Tenant Audit: cross-tenant leakage tests, employee/customer IDOR attempts, SSE auth tests, photo non-deletability checks, and graceful LLM outage testing | QA & Security Reviewer | Cross-repo | Full `pnpm test:unit` + `pnpm test:integration` green; zero high/medium security findings |

---

### Phase 5 — Native Linux (`systemd`) & Caddy Production Readiness
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T5.1** | Author native Linux `systemd` unit files (`checklist-api.service`, `ddns-updater.timer`, `mssql.container`, `mssql-backup.*`, `pg-backup.*`, `offsite-backup.*`, `hems-win-sync.*`, `deploy/scripts/*`), production `Caddyfile` (auto Let's Encrypt TLS + static `apps/web/dist` + SSE flush config), and operational runbook | CLI & Ops Engineer | `deploy/systemd/*`, `deploy/scripts/*` | Verified local service startup, clean reload/restart, SQL/PG backups, encrypted `rclone` off-site sync, best-effort Windows `HEMS_Econ` sync, and HTTPS/SSE proxying |
| **T5.2** | End-to-End Dry Run on Fedora Dev Server + Android/iOS Device Testing: oral OTP onboarding → HEMS sync → site override → multi-employee live check-off + JPEG photo + translated note → customer sign-off | QA + Product Owner | Full stack | All V1 acceptance criteria signed off for Release 1.0 |

---

### Phase 6 — Structured Checklist Design, Hybrid Cadence, Time & Pricing Engine (Completed on `feat/structured-checklists`)
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T6.1** | Structured catalog DTOs, Zod schemas, pure hybrid frequency + template inheritance + room multiplicity resolver (`structured-resolver.ts`), and pure integer-öre Swedish RUT/B2B pricing calculator (`pricing-calculator.ts`) | Principal Architect | `packages/shared`, `packages/llm` | 36 unit tests (`@checklist/shared`) + 13 unit tests (`@checklist/llm`) pass; zero `node:*` imports |
| **T6.2** | Additive migration `0005_structured_checklists_pricing.sql`, Drizzle `catalog.ts` schema, tenant-scoped `catalog`/`siteStructure` repos, and idempotent Swedish standard catalog seed (`seedSwedishCatalog`) | Backend Engineer | `packages/db` | Idempotent migration & seed verified against `checklist_structured_test` schema |
| **T6.3** | Catalog & site-structure API routes (`/api/v1/room-blocks`, `/api/v1/addons`, `/api/v1/catalog/addons`, `/api/v1/sites/:siteId/rooms`, `/api/v1/sites/:siteId/addons/:addonId`, `/api/v1/templates/:templateId/blocks`, `/api/v1/jobs/:jobId/addons`, `/api/v1/admin/seed-catalog`), Employee price sanitizer (`sanitizer.ts`), 5-context translation hydration, and CLI `seed-catalog` / `list-room-blocks` / `list-addons` | Backend + CLI Engineers | `apps/api`, `apps/cli`, `packages/template-import` | `structured-workflow.integration.test.ts` passes E2E + `403`/price-stripping security assertions |
| **T6.4** | Web & Mobile structured checklist UI: O-L Catalog tab, layered Template Editor, Site Room Layout & Pricing Profile, Visit # + RUT/VAT live preview, Add-On dispatch, collapsible room cards with progress (`4/7`) & translated instructions/prerequisites (strictly zero prices for Employees) | Web + Mobile + UI Engineers | `apps/web`, `apps/mobile` | `vite build`, `typecheck`, `lint`, `check:lines` (< 300 lines), zero `#hex` literals, Web & Mobile unit tests pass |
| **T6.5** | Dev Review Enhancements (Migration `0006`): primary button contrast (`--cl-color-text-inverse`), locale-aware `floor` concept (SV `Bottenvåning`/`1 tr`, US EN `1st Floor`, LatAm ES `Piso 1`), room-scoped add-ons (`addon_room_blocks`), two-factor RUT eligibility (`customer_type` + item), occupancy & pets duration factor with `sys_admin` defaults (`GET`/`PUT /api/v1/admin/settings/duration`), inline Edit/Save/Cancel UI on Catalog & Templates, `translation_cache` hydration + pre-seeded EN/ES catalog/job-type translations, and automatic `HEMS_Econ` customer classification (`classifyHemsCustomerType` using Swedish company suffixes + `INFORMATION_SCHEMA`-safe `Bookings`/`Schedules` RUT/ROT signals while preserving manual edits) | Full-Stack | `shared`, `db`, `hems-sync`, `api`, `web`, `mobile` | Committed & verified |

### Phase 7 — Library Architecture, Unified Items, Employees Tab & Calm UX Redesign (Implemented on `feat/structured-checklists`)
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T7.1** | Decoupled `employees` table + `users.employee_id` (allowing a single `user` to link to a `customer`, an `employee`, or **both** simultaneously), migration `0007`, `hems-sync` update (`HEMS_Econ.dbo.Employees` → `employees` table preserving dual links), API CRUD (`/api/v1/employee-records`, `PATCH /api/v1/users/:userId/links`) | Backend | `shared`, `db`, `hems-sync`, `api` | `library-workflow.integration.test.ts` verifies dual Customer+Employee linking & `403` RBAC |
| **T7.2** | Unified `catalog_items` library & `room_block_item_links` (Reference + Sparse Metadata Overrides; `catalog_item_room_blocks`; Premise Type & Job Type `category` tags), migration `0007` with idempotent backfill from `room_block_items`/`checklist_addons`, API (`/api/v1/catalog-items`, `/api/v1/room-blocks/:blockId/item-links`) | Full-Stack | `shared`, `db`, `api` | Backfill + cached EN translation + sparse `overrideEstimatedMinutes` verified |
| **T7.3** | Job Types management UI (`Library → Job Types`: `Visible`/`Hidden` toggle, `Category` tag `Residential`/`Commercial`/`Property`, default pricing mode/rate, EN/SV/ES translations; `Jobs` dispatch filters out hidden types) | Full-Stack | `shared`, `db`, `api`, `web` | Hidden toggle + category PATCH verified via integration test |
| **T7.4** | Calm Ops Lead Navigation & Shallow Master–Detail Redesign: 6 top-level tabs (`Jobs`, `Customers` [exclusive `Site Customizer`], `Employees`, `Library` [`Items` → `Room Types` → `Premise Types` → `Job Types`], `Users` [dual Customer+Employee linking], `Inactivity Warnings (N)` count badge); 2-column shallow tree + detail pane + Create/Import modals; `+ Link Job Type` picker; category-filtered Room Types | Web + UI | `apps/web` | `vite build`, `typecheck`, `lint`, `check:lines` (< 300 lines) pass |
| **T7.5** | Items Library Polish, Manual Language Editing, LLM `maxTokens` Upgrade & Batched Sanitizer: configurable `LLM_MAX_TOKENS` (default `32768`) + `extractJsonObject()` in `@checklist/llm`; ultra-clean `Items` rows (`code` + heading only, zero room-block coupling); translation progress banner; pop-up `ItemEditorModal` with `editingLanguage` writing `source='manual'` to `translation_cache` & `Default Cadence` label; 2-stage batched `ItemSanitizeModal` (`/api/v1/catalog-items/sanitize/{preview,apply}`) enforcing imperative Swedish phrasing, separate disinfection items, single `fettfilter` task, transactional `room_block_item_links` remap & soft-deactivation | Full-Stack | `llm`, `shared`, `api`, `web` | `@checklist/llm` unit tests + `library-workflow.integration.test.ts` (`editingLanguage`, `403` RBAC, `split` remap) pass |
| **T7.6** | Sanitizer Dedupe Fix, Manual-Create Sanitizer Check, Building-Block Filter & Chunked Translation Progress Bar: allow Stage 2 dedupe on split siblings + deterministic `dedupeExactProposalActions` + active-item reuse in `/apply` (zero `_2` duplicates); idiomatic cleaning-domain translation prompt (`Torka av` ≠ Spanish `Secar`); `POST /api/v1/catalog-items/sanitize/check-single` wired into `+ New Item`; `linkedRoomBlockIds` on `CatalogItemDto`; Items column headings, remove `"Bookable as add-on"` & `"Standard Task"`, add `In building blocks` / `Not in any building block` filter & read-only Room Types inside `ItemEditorModal`; cache-first `?hydrate=cache` + chunked `/translate-pending` driving visual `X / Y` progress bar | Full-Stack | `llm`, `shared`, `api`, `web` | `library-sanitize.integration.test.ts` passes + full verification gate green |
| **T7.7** | Room Types Library Polish (`Library → Room Types`): live active `linkedItemCount` sidebar badges (replacing stale legacy `items.length`); `editingLanguage` manual translation edits on `PATCH /api/v1/room-blocks/:blockId` + soft-delete `DELETE /api/v1/room-blocks/:blockId`; `RoomTypeEditorModal` (with `Canonical (SV)` reference & confirmation-guarded Delete); searchable alphabetical item picker, column headings (`ID / Code`, `Item`, `Default Cadence`, `Minutes (override)`, `Actions`), and `base + items = total min` summary | Full-Stack | `shared`, `api`, `web` | `room-types.integration.test.ts` passes + full verification gate green |
| **T7.8** | Room Type Inheritance (`0008_room_block_inheritance.sql`): `room_blocks.parent_room_block_id` so specialized rooms (*Gästrum*, *Hobbyrum*, *Hemmakontor*) inherit tasks from base rooms (*Sovrum*) with cycle/self-parent guard (`400`), `inheritedLinks` on `GET /api/v1/room-blocks/:blockId/item-links`, effective `linkedItemCount` + `inheritedItemCount`, ancestor merge in `structured-loader.ts`, **`Inherits from`** selector in `RoomTypeEditorModal`, and read-only inherited rows in `RoomTypeItemList` | Full-Stack | `db`, `shared`, `api`, `web` | `room-types.integration.test.ts` verifies inheritance, counts, and cycle guards |
| **T7.9** | Premise Types Library Polish (`Library → Premise Types`): two main groups (**`Residential`** & **`Commercial`** [`Offices`, `Properties`]); `category` PATCH bugfix + `editingLanguage` manual translation edits + soft-delete `DELETE /api/v1/templates/:templateId` (`template-edit.ts`); `GET /api/v1/templates?lang=` hydration with live `blockCount`; `PremiseTypeEditorModal`, headed `PremiseTypeBlocksTable` (editable `defaultQuantity`, searchable Room Type picker), and `"Import"` reframed as **`Extract Doc`** | Full-Stack | `shared`, `api`, `web` | `premise-types.integration.test.ts` passes + full verification gate green |
| **T7.10** | Dedicated `Sanitize (LLM)` Button on Every Library Sub-Tab: `POST /api/v1/library/sanitize/:scope/{preview,apply}` (`room_types`, `premise_types`, `job_types`) with dedicated prompts per entity type (`sanitize-entities.ts`, `sanitize-entities-route.ts`) and shared `LibraryEntitySanitizeModal.tsx` wired into `RoomTypesLibraryTab`, `PremiseTypesLibraryTab`, and `JobTypesLibraryTab` | Full-Stack | `shared`, `api`, `web` | `library-entity-sanitize.integration.test.ts` passes + full verification gate green |
| **T7.11** | Curated 12 Swedish Premise Types & Optional Site `dwelling_type` (`0009_site_dwelling_type.sql`): replace 6 job-type-named starter templates with 12 Premise Types (5 `XROK` residential, 4 commercial offices, 3 property/BRF) with explicit room quantities and `source='manual'` EN/ES translations (`swedish-catalog-templates.ts`, `swedish-catalog-template-translations.ts`); persist `category` in `seedSwedishCatalog`; add optional `sites.dwelling_type` (`apartment`, `townhouse`, `villa`, `cabin`, `guest_house`) across shared/db/API/web (`SitePricingProfileForm.tsx`) | Full-Stack | `db`, `shared`, `api`, `web` | `structured-checklists.integration.test.ts` + `enhancements.integration.test.ts` pass + deployed on `192.168.2.9` |
| **T7.12** | Job Types Inheritance, Modifiable Aliases & Library Parity (`0010_job_type_inheritance_and_aliases.sql`): `job_types.parent_job_type_id` (cycle/self-parent guard `400`) + `job_types.aliases TEXT[]` (e.g. `Storstädning` → `['Vårstädning', 'Julstädning']`); `job-type-edit.ts` (`editingLanguage` manual translations, `linkedTemplateCount`, soft-delete `DELETE /api/v1/job-types/:jobTypeId`); headed `JobTypesLibraryTab.tsx` + `JobTypeEditorModal.tsx`; 12 curated Swedish Job Types + EN/ES translations (`swedish-catalog-job-type-translations.ts`) | Full-Stack | `db`, `shared`, `api`, `web` | `job-types.integration.test.ts` + `structured-checklists.integration.test.ts` pass + deployed on `192.168.2.9` |
| **T7.13** | Employees Directory Filters, Sorting, Metrics & Customer Edit Modal (`0011_employee_metrics_and_customers.sql`): `employees.last_job_date` + `hours_per_month` + `employee_customer_links` synced read-only from `HEMS_Econ.dbo.Schedules` (`sync-employee-links.ts`); `employee-routes.ts` (`GET /api/v1/employee-records/:employeeId/customers` + live `jobs` merge); headed `EmployeesPanel.tsx` (default `Active only`, filters & clickable sorting by `Name`, `Last Job`, `Hours / Mo`) + `EmployeeEditorModal.tsx` with searchable customer list | Full-Stack | `db`, `hems-sync`, `shared`, `api`, `web` | `library-workflow.integration.test.ts` + full gate green + synced on `192.168.2.9` |
| **T7.14** | Customers & Premises Tabs + Recurring Schedules (`0012_site_schedules.sql`): `site_schedules` supporting multiple rules per premise (`every_n_weeks`, `nth_weekday_of_month`, `x_of_y_weeks`, `day_of_month`, `on_demand`) with `source='hems_inferred' | 'manual'`; `packages/shared/src/schedules.ts` + `schedule-routes.ts`; split `CustomersPanel.tsx` (`CustomerEditorModal.tsx`) and dedicated `PremisesPanel.tsx`; `SiteSchedulesEditor.tsx` inside `SiteChecklistCustomizer.tsx`; EN/SV/ES i18n bundles (`{en,sv,es}-customers.ts`); read-only `HEMS_Econ` schedule inference on `192.168.2.9` | Full-Stack | `db`, `shared`, `api`, `web` | `schedules.test.ts` + `schedules.integration.test.ts` + full gate green + inferred on `192.168.2.9` |
| **T7.15** | Premise Editor Polish & Per-Room Item Overrides (`0014_site_room_item_overrides.sql`): remove duplicate address line in `PremisesPanel`, add editable full `address` and `CollapsibleSection` foldable sections in `PremiseEditorModal`, move `+ Add Schedule` below last row with headed inline `SiteScheduleRuleForm` (`Save`/`Cancel`, contradiction guard, `Delete`, `Saved ✓`), remove room `Duplicate`, and add `SiteRoomEditorModal` (`SiteRoomItemsSection`) + `site-room-items-route.ts` for adding/excluding/restoring checklist items per room | Full-Stack | `db`, `shared`, `api`, `web` | `site-room-items.integration.test.ts` + full gate green + migrated on `192.168.2.9` |
| **T7.16** | Customer/Employee Editors, System Invitations & Unconnected Premises (`0015_nullable_site_customer.sql`): nullable `sites.customer_id` (400 guard on `POST /api/v1/jobs`), `POST /api/v1/auth/invite` `employeeId` persistence & dual-role merge on re-invite, reusable `InviteAccountSection.tsx` (oral 8-char OTP + `New OTP` + link existing user), `CustomerPremisesSection.tsx` (unconnected premise listbox + `Connect`/`Disconnect` + inline `+ Create Premise`), `Customer Editor` & `Employee Editor` dialog polish with editable SEK rate overrides, `Saved ✓`, and live `editingId` tracking | Full-Stack | `db`, `shared`, `api`, `web` | `invite-and-premises.integration.test.ts` + full gate green + migrated on `192.168.2.9` |
| **T7.17** | HEMS_Econ Customer Email Defaults & Jobs Tab Dispatch Overhaul (`0016_customer_contact_and_job_start_time.sql`): `customers.email`/`phone` sync & backfill (`COALESCE`), `CustomerDetailsForm.tsx`, `jobs.scheduled_start_time` (`HH:MM`), pure `packages/shared/src/schedule-next.ts`, `GET /api/v1/sites/dispatch-hints`, redesigned `JobsDispatchPanel.tsx` (+ `jobs-dispatch-helpers.ts`, `JobsLiveMonitorCard.tsx`) with closest-first site sorting, auto-proposed job type/date/start time/crew, no checklist selector, and Live Monitor date filter | Full-Stack | `db`, `shared`, `hems-sync`, `api`, `web` | `schedule-next.test.ts` + `customer-contact.unit.test.ts` + `jobs-dispatch.integration.test.ts` + full gate green + migrated & backfilled on `192.168.2.9` |
| **T7.18** | Ops Lead Job Checklist Popup & Active/Today Jobs Scope: `GET /api/v1/jobs?scope=active` (`listActiveAndTodayJobs`), `room-block-items-loader.ts` resolving Catalog Library `room_block_item_links` + `site_room_item_overrides` (with legacy `room_block_items` fallback & template-less `site_rooms` support), `JobChecklistModal.tsx`, clickable `JobsLiveMonitorCard` rows defaulting to Scheduled/Ongoing/Today | Full-Stack | `db`, `shared`, `api`, `web` | `job-checklist-view.integration.test.ts` + full gate green + deployed on `192.168.2.9` |
| **T7.19** | Header Clock & Release/Build Metadata: inject `__APP_RELEASE__` / `__APP_BUILD__` via `apps/web/vite.config.ts` (`CHECKLIST_BUILD_NUMBER`/`CHECKLIST_BUILD_SHA` or git count/SHA), add `HeaderClock.tsx` showing localized live date/time and release/build underneath inside `AppShell.tsx`, EN/SV/ES `header.buildInfo` | Frontend | `shared`, `web` | Full gate green + deployed on `192.168.2.9` with real git build number |
| **T7.20** | Self-Service Employee/User Profile, One Account per Employee & User Deletion (`0017_unique_employee_user_account.sql`): partial unique index `uq_users_tenant_employee_id`, `user-account-repo.ts`, `GET /api/v1/auth/me` with `employeeRecord`, `PATCH /api/v1/users/me/profile` syncing linked employee record, `409` duplicate `employeeId` guards, `DELETE /api/v1/users/:userId` with RBAC/self/last-admin/FK guards, `UserProfileModal.tsx`, UI delete buttons | Full-Stack | `db`, `shared`, `api`, `web` | `user-accounts.integration.test.ts` + full gate green + migrated on `192.168.2.9` |
| **T7.21** | Jobs Dispatch Crew-from-Employees, Overdue Badges, Duplicate-Dispatch Guard & Scheduled Job Delete: `pickClosestScheduleForSite(..., fromTimeHm)` skipping elapsed times today, `JobCrewPicker.tsx` listing active `employees` only (1 chip per employee, disabled `No account` hint, no orphaned `users`), `findDuplicateActiveJob` `409` guard + `DELETE /api/v1/jobs/:jobId` (unstarted `scheduled` only), `OverdueBadge` (`jobs.overdue` EN/SV/ES) in `JobsLiveMonitorCard` & `JobChecklistModal`, inline-confirmed Delete & duplicate warning in `JobsDispatchPanel` | Full-Stack | `shared`, `db`, `hems-sync`, `api`, `web` | `schedule-next.test.ts` + `jobs-dispatch.integration.test.ts` + full gate green + deployed on `192.168.2.9` |
| **T7.22** | Stop `HEMS_Econ` Sync from Auto-Creating `users` & Purge Unactivated Accounts: remove `INSERT INTO users` from `packages/hems-sync/src/sync-employee-links.ts` (keep `employees` upsert + in-place metadata refresh for already-linked users only); add regression test in `user-accounts.integration.test.ts`; delete all unactivated (`activated_at IS NULL AND password_hash IS NULL`) rows from live `checklist_v2.users` on `192.168.2.9` | Backend + Ops | `hems-sync`, `api` | `user-accounts.integration.test.ts` + full gate green + deployed & cleaned on `192.168.2.9` |
| **T7.23** | Inline Create/Link User Account from Jobs Crew Picker: replace disabled `No account` chip in `JobCrewPicker.tsx` with clickable dashed button + explanatory tooltip (`jobs.noAccountClickHint` EN/SV/ES); add `EmployeeAccountConnectModal.tsx` reusing `InviteAccountSection`; load full user list in `JobsDispatchPanel.tsx` and auto-select the newly connected employee in `selectedCrew` while keeping OTP visible | Web | `shared`, `web` | Full gate green + deployed on `192.168.2.9` |
| **T7.24** | Clean Username Syntax, One Connection per Role & Consistent `UserEditorModal` with Password Change: remove `@` prefix and bracketed display names across Web & Mobile; filter `unlinkableUsers` and `availableEmployees` to prevent >1 connection per role; add `PATCH /api/v1/users/:userId` & `PATCH /api/v1/users/:userId/password` (`user-admin-routes.ts`, scrypt + session revocation + `sys_admin` guards); build `UserEditorModal.tsx` + `UserPasswordSection.tsx` listing connected role instances and replacing inline editors in `UsersInvitePanel.tsx` & `SysAdminUsersCard.tsx` | Full-Stack | `shared`, `db`, `api`, `web`, `mobile` | `user-accounts.integration.test.ts` + full gate green + deployed on `192.168.2.9` |
| **T7.25** | System Admin Health (`total/connected`), `HEMS_Econ` Sync Reports & Connection Management (`0018_tenant_hems_connection.sql`): add `Employees` & connected counts to `GET /api/v1/admin/overview`; serialize `summary` on `GET /api/v1/sync/runs`; switch `hems-sql-reader.ts` to isolated `ConnectionPool` + export `testHemsConnection`; add AES-256-GCM-encrypted tenant `HEMS_Econ` config API (`hems-config.ts`); build `SysAdminHemsSyncCard.tsx` & `SyncReportModal.tsx`; upgrade `SysAdminUsersCard.tsx` & `UsersInvitePanel.tsx` with headed table & clickable username opening `UserEditorModal` | Full-Stack | `db`, `hems-sync`, `shared`, `api`, `web` | `admin-settings.integration.test.ts` + full gate green + migrated & deployed on `192.168.2.9` |
| **T7.26** | Grouped Actual-Changes Diff Report for `HEMS_Econ` Dry Run & Live Sync: add `packages/hems-sync/src/sync-diff.ts` (`loadExistingSyncSnapshot` + pure `diffJobType`/`diffCustomer`/`diffSite`/`diffEmployee` mirroring `COALESCE`/`GREATEST`/`purged` SQL semantics), attach `summary.changes` on both `dryRun` and live runs in `HemsEconSyncProvider`, build `SyncChangesList.tsx` inside `SyncReportModal.tsx`, and show `Δ +new / ~upd` on sync history rows | Full-Stack | `hems-sync`, `shared`, `web` | `sync-diff.unit.test.ts` + full gate green + deployed on `192.168.2.9` |

---

### Phase 8 — Native iOS 27 SwiftUI & Liquid Glass App (`feat/ios-swiftui-liquid-glass`)
| ID | Task | Owner | Target | Verification / Done Criteria |
|---|---|---|---|---|
| **T8.1** | Build native **iOS 27 (SDK 27) SwiftUI + Liquid Glass** client (`apps/ios/ChecklistField`): Xcode 27 project (`objectVersion = 77`, `PBXFileSystemSynchronizedRootGroup`, `project.yml` XcodeGen manifest, `IPHONEOS_DEPLOYMENT_TARGET = 27.0`, zero `UIDesignRequiresCompatibility`), `npm run ios:sync` token/i18n generator (`GeneratedDesignTokens.swift` + `Translations.json`), Keychain auth + single-flight refresh, `URLSession.bytes` SSE peer sync, `AVFoundation` private-sandbox JPEG capture (48h synced-only purge, zero `PHPhotoLibrary`), Liquid Glass `TabView`/`GlassEffectContainer`/`.glassEffect`/`.buttonStyle(.glass)` chrome, Employee/Customer/Ops Lead/Profile screens, native XCTest suite (`ChecklistFieldTests`), and Linux static/parity guardrails (`ios-project.test.ts`, `ios-translations.test.ts`, Swift token discipline) | Mobile + UI Engineers | `scripts/sync-ios-assets.mjs`, `apps/ios`, `packages/ui-design`, `packages/shared` | `npm run build && npm run ios:sync && npm run typecheck && npm run lint && npm run check:lines && npm test` green; open `apps/ios/ChecklistField.xcodeproj` in Xcode 27 on macOS to compile & run XCTest |

---

## 5. Deferred Post-1.0 Backlog (Tracked Cleanly)
- **Customer App self-service Add-On booking UI** (building on `checklist_addons.customer_bookable`, `job_addons.status`, and `GET /api/v1/catalog/addons`).
- **Automated `rclone` encrypted cloud backups** (nightly `pg_dump` + photo directory sync + restore test).
- **GPS-enhanced `TimeTrackingProvider` adapter** (check-in coordinates / geofencing).
- **Offline-first mobile execution** (local SQLite mutation queue + conflict merge).
- **RTL layout support** and additional languages beyond `en`/`sv`/`es`.
- **Unified PostgreSQL ERP modules** (Scheduling, Invoicing, Salary) retiring MS Access / `HEMS_Econ`.
