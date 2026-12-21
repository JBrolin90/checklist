# Software Architecture & Engineering Guidelines — Checklist Management System

> **Status:** Aligned & Approved Baseline  
> **Architecture Style:** All-TypeScript Modular Monolith with Extractable Internal Packages (Hexagonal / Ports & Adapters)  
> **Target Runtime:** Native Linux (`systemd`) services on dedicated mini PC → future multi-tenant SaaS & unified PostgreSQL ERP

---

## 1. Architectural Principles & Non-Negotiable Guardrails

1. **Modular Monolith with Extractable Libraries:**
   - The backend deploys as a single lightweight Node.js process (`apps/api`) on the mini PC, while core infrastructure and domain engines live in **self-contained, extractable workspace packages** (`packages/*`) with zero circular dependencies.
   - Each app and library owns its own directory, `package.json`, `tsconfig.json`, and dedicated unit test suite.
2. **DRY, SRP & Small-File Discipline:**
   - Single Responsibility Principle at module, service, and component levels—no monolithic route files (`index.ts` is strictly wiring) and no single-file UI dumps.
   - **Code File Length Limit:** Keep every source code file within **~200 lines** and **strictly under 300 lines** (enforced via ESLint `max-lines` and `npm run check:lines`). Split cohesive submodules, hooks, helpers, and UI components proactively rather than letting files grow.
   - Shared schemas, DTOs, domain types, role helpers (`packages/shared/src/roles.ts`), and i18n keys live once in `packages/shared` (Single Source of Truth across API, Web, Mobile, and CLI).
   - **Workspace Rule (`AGENTS.md`):** Root [AGENTS.md](../AGENTS.md) is auto-loaded on every Antigravity session in this repository to enforce the Living Documentation Mandate, code guardrails, and mandatory verification gate.
3. **Hexagonal Architecture (Ports & Adapters):**
   - Domain logic depends only on TypeScript interfaces (`TranslationProvider`, `StorageProvider`, `TimeTrackingProvider`, `MasterDataSyncProvider`, `RealtimeBroker`, `Clock`), never concrete HTTP clients, disk APIs, or external databases.
4. **Fail-Closed Security by Default:**
   - All API and SSE endpoints require valid authentication via Fastify preHandler hooks unless explicitly whitelisted (`/health`, `/ready`, `/api/v1/auth/activate`, `/api/v1/auth/login`).
   - Tenant isolation (`tenant_id`) and role/resource ownership (`canAccessJob`, `canAccessSite`) are enforced centrally—never optional or fallback-driven.
5. **Multi-Tenant & Unified ERP Readiness:**
   - Every tenant-owned table includes `tenant_id` (UUID) from day one.
   - PostgreSQL schema separates **Core Master Data** from **Checklist Operational Data** so future **Scheduling, Invoicing, and Salary** modules can share Core Master Data directly in PostgreSQL when MS Access (`HEMS_Econ`) is retired.
6. **Isolated UI Design System:**
   - All visual tokens, typography, spacing, and reusable primitives live in `packages/ui-design` so the **UI Designer** role can refine and evolve UI consistency independently of business logic and API layers.

---

## 2. System Context & On-Premises Deployment Topology

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Mob["Unified Mobile App (Expo RN - iOS & Android)"]
        Web["Unified Web SPA (React + Vite - All 4 Roles)"]
        CLI["Sys Admin CLI (checklist-admin)"]
    end

    subgraph Ingress["Public Ingress (Dynamic IP)"]
        DDNS["Dynu DDNS Updater (systemd timer)"]
        Caddy["Caddy Reverse Proxy (Auto Let's Encrypt TLS :443)"]
    end

    subgraph MiniPC["On-Premises Linux Mini PC (systemd + Podman Quadlet)"]
        API["Fastify API Server (apps/api - Modular Monolith)"]
        Static["Static Web Bundle (apps/web/dist)"]
        Disk["Local Photo Storage (StorageProvider: LocalDisk)"]
        Sched["In-Process Scheduler (Retention & Notifications)"]
        PG[("PostgreSQL 18 (Core + Checklist + Translation Cache)")]
        HEMS[("SQL Server 2022 Express (HEMS_Econ + BLA, LAN 1433)")]
    end

    subgraph LAN["On-Premises LAN Infrastructure"]
        LLM["llama.cpp Server (Qwen4-A35B OpenAI-Compat API)"]
    end

    Mob -- HTTPS REST + SSE --> Caddy
    Web -- HTTPS REST --> Caddy
    CLI -- HTTPS Admin API --> Caddy
    DDNS -. updates DNS A record .-> Caddy
    Caddy --> API
    Caddy --> Static
    API --> PG
    API --> Disk
    API --> Sched
    API -- OpenAI /v1/chat/completions --> LLM
    API -- Read-Only Pull (127.0.0.1:1433, packages/hems-sync) --> HEMS
```

### Deployment Notes (V1 Native Linux / `systemd`)
- **Development (Fedora workstation):** Services run directly in terminal (`npm run dev:api` / `dev:web`) against the dev PostgreSQL (`192.168.2.9`, using an isolated `*_test` schema for automated integration tests), local `llama.cpp` (`192.168.2.5:9931`), and dev SQL Server (`192.168.2.9:1433`).
- **Production (Mini PC):** Application services run natively under `systemd` (`checklist-api.service`, `caddy.service`, `postgresql.service`, optional `ddns-updater.timer`), while `HEMS_Econ` and legacy `BLA*` accounting databases are co-hosted via a Podman Quadlet (`mssql.service`, SQL Server 2022 Express capped at `2048 MB` SQL / `2560 MB` cgroup on a 15 GiB `ext4` loopback volume—selected over SQL Server 2025 because the Celeron J3455 lacks AVX/AVX2). `checklist-api` connects via `127.0.0.1:1433` while LAN clients (MS Access / Björn Lundén) connect on `192.168.2.20:1433` guarded by `raw PREROUTING` + `firewalld` (`192.168.2.0/24` only).
- **Backups & Windows Sync:** SQL Server runs in `SIMPLE` recovery (`512 MB` max log) with a nightly `02:00` `systemd` timer (`mssql-backup.timer`) producing `zstd`-compressed `.bak.zst` snapshots with 7-day retention; PostgreSQL runs a nightly `02:15` `systemd` timer (`pg-backup.timer`) producing `zstd`-compressed custom dumps with 7-day retention; `offsite-backup.timer` (`02:30`) syncs SQL Server, PostgreSQL, `/var/lib/checklist/uploads`, and host configs encrypted via `rclone crypt` to Google Drive; and `hems-win-sync.timer` (`07:30`/`12:30`/`17:30`/`21:30`) runs a best-effort sync of `HEMS_Econ` from `192.168.2.217:1433` when reachable on the LAN.

---

## 3. Monorepo & Extractable Package Architecture

Every application and internal library lives in its own top-level directory under `apps/` or `packages/` managed by **pnpm workspaces**.

```text
checklist/
├── apps/
│   ├── api/                 # Fastify HTTP + SSE server (thin composition root + route modules)
│   ├── web/                 # React + Vite SPA (Employee, Customer, O-L, Sys Admin views)
│   ├── mobile/              # React Native (Expo SDK 58) Android app (with legacy iOS fallback)
│   ├── ios/                 # Native SwiftUI + Liquid Glass iOS 27 (SDK 27) app (ChecklistField)
│   └── cli/                 # Sys Admin CLI (checklist-admin)
├── packages/
│   ├── shared/              # Pure domain types, Zod schemas, OpenAPI DTOs, i18n bundles, JIT resolver
│   ├── db/                  # Extractable PostgreSQL + Drizzle ORM module, migrations, repositories
│   ├── llm/                 # Extractable OpenAI-compatible LLM & batched translation client
│   ├── storage/             # Extractable Blob/Photo StorageProvider (LocalDisk V1 -> S3/R2 V2)
│   ├── time-tracking/       # Extractable TimeTrackingProvider interface & V1 Start/Stop adapter
│   ├── hems-sync/           # Extractable read-only HEMS_Econ SQL Server sync module
│   ├── template-import/     # Extractable Canonical JSON & PDF/DOCX/ODF/Excel -> LLM template importer
│   └── ui-design/           # Isolated Design System (tokens, themes, platform-neutral UI specs/primitives)
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── TASKS.md
│   ├── sysadmin-guide.md    # Operator handbook (Chapter 1: Initial Setup & Configuration)
│   └── templates/           # Generic reusable templates for future projects
└── deploy/
    └── systemd/             # systemd unit templates & Caddyfile.example
```

### Strict Dependency Graph (Acyclic)

```mermaid
flowchart LR
    Shared["packages/shared"]
    UIDesign["packages/ui-design"]
    DB["packages/db"]
    LLM["packages/llm"]
    Storage["packages/storage"]
    Time["packages/time-tracking"]
    Hems["packages/hems-sync"]

    API["apps/api"]
    Web["apps/web"]
    Mobile["apps/mobile"]
    CLI["apps/cli"]

    DB --> Shared
    LLM --> Shared
    Storage --> Shared
    Time --> Shared
    Hems --> DB
    Hems --> Shared
    UIDesign --> Shared

    API --> Shared
    API --> DB
    API --> LLM
    API --> Storage
    API --> Time
    API --> Hems

    Web --> Shared
    Web --> UIDesign
    Mobile --> Shared
    Mobile --> UIDesign
    CLI --> Shared
    CLI -. local bootstrap/migrate only .-> DB
```

**Enforcement Rule:** Packages in `packages/*` MUST NEVER import from `apps/*`. Business modules inside `apps/api/src/modules/*` communicate via injected interfaces, never reaching across module internals.

---

## 4. Core Extractable Module Interfaces (Ports & Adapters)

### 4.1 `packages/llm` — Configurable Translation Provider
```ts
export interface TranslationItemInput {
  key: string;
  text: string;
  sourceLanguage: string; // e.g. 'sv' | 'es' | 'en'
}

export interface TranslationBatchResult {
  translations: Record<string, string>; // key -> translated text
  modelName: string;
  degradedKeys: string[]; // keys that fell back to source text
}

export interface TranslationProvider {
  translateBatch(
    items: TranslationItemInput[],
    targetLanguage: string,
    context:
      | 'checklist_item'
      | 'checklist_section'
      | 'checklist_instruction'
      | 'checklist_prerequisite'
      | 'addon_name'
      | 'employee_note'
      | 'ui_string'
      | 'job_type',
  ): Promise<TranslationBatchResult>;
}
```
- **V1 Adapter (`OpenAiCompatibleTranslationProvider` + `requestChatCompletionWithFallback`):** Configured via primary `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_TIMEOUT_MS` and optional fallback `LLM_FALLBACK_BASE_URL`, `LLM_FALLBACK_API_KEY`, `LLM_FALLBACK_MODEL`, `LLM_FALLBACK_TIMEOUT_MS` (shared by `apps/api`, `@checklist/template-import`, `apps/cli`, and `scripts/translate-ui.ts`).
- **Qwen4 / `llama.cpp` & OpenRouter Safeguards:** Local endpoints send `chat_template_kwargs: { enable_thinking: false }`, while OpenRouter endpoints (`openrouter.ai`) send `reasoning: { enabled: false }` plus `HTTP-Referer`/`X-Title` headers. On primary timeout, HTTP error, or unparseable JSON, all LLM clients automatically fail over to the configured fallback endpoint (e.g., OpenRouter `qwen/qwen4-35b-a3b`), and translation degrades gracefully if both fail.

### 4.2 `packages/storage` — Photo Storage Provider
```ts
export interface StoredBlob {
  storageKey: string;
  mimeType: 'image/jpeg';
  sizeBytes: number;
  sha256: string;
}

export interface StorageProvider {
  put(tenantId: string, pathHint: string, data: Buffer, mimeType: 'image/jpeg'): Promise<StoredBlob>;
  getStream(storageKey: string): Promise<NodeJS.ReadableStream>;
  delete(storageKey: string): Promise<void>; // retention purge only; never exposed to employees
}
```
- **V1 Adapter:** `LocalDiskStorageProvider` (stores under configurable root dir partitioned by `tenantId/YYYY/MM/`).
- **Future SaaS Adapter:** `S3StorageProvider` (AWS S3 / Cloudflare R2 / MinIO).

### 4.3 `packages/time-tracking` — GPS-Ready Time Tracking Provider
```ts
export interface ClockEventMetadata {
  source: 'manual_mobile' | 'manual_web' | 'gps_geofence';
  location?: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
  };
}

export interface TimeTrackingProvider {
  startSession(tenantId: string, jobId: string, employeeUserId: string, meta: ClockEventMetadata): Promise<TimeEntry>;
  stopSession(tenantId: string, jobId: string, employeeUserId: string, meta: ClockEventMetadata): Promise<TimeEntry>;
  listEntries(tenantId: string, jobId: string): Promise<TimeEntry[]>;
}
```

### 4.4 `packages/hems-sync` — Master Data Sync Provider
- Implements `MasterDataSyncProvider.sync(tenantId, { dryRun, activeWindowDays })`.
- Connects read-only to SQL Server `HEMS_Econ`, maps strictly whitelisted non-PII/non-payroll columns into PostgreSQL Core Master Data (`job_types`, `customers`, default `sites`, `employees` — **never auto-creating `users` login accounts**), and records an audit entry in `sync_runs`.

---

## 5. Data Architecture & Future Unified ERP Roadmap

### 5.1 Entity-Relationship Diagram (PostgreSQL + Drizzle ORM)

Tables are intentionally grouped into **Core Master Data** (shared foundation for future Schedule/Invoice/Salary modules) and **Checklist Domain** (owned by this application).

```mermaid
erDiagram
    tenants ||--o{ users : contains
    tenants ||--o{ customers : serves
    tenants ||--o{ job_types : defines
    tenants ||--o{ checklist_templates : owns
    tenants ||--o{ room_blocks : defines
    tenants ||--o{ checklist_addons : defines
    tenants ||--o{ jobs : schedules

    customers ||--o{ sites : has_locations
    users ||--o{ user_activation_otps : activates_via
    users ||--o{ user_sessions : authenticates
    customers ||--o{ users : customer_portal_users

    job_types ||--o{ template_job_types : links
    checklist_templates ||--o{ template_job_types : associates
    checklist_templates ||--o| checklist_templates : extends_parent
    checklist_templates ||--o{ template_blocks : composes
    room_blocks ||--o{ template_blocks : reused_in
    room_blocks ||--o{ room_block_items : contains
    checklist_addons ||--o{ addon_items : contains
    checklist_templates ||--o{ customers : base_template
    checklist_templates ||--o{ sites : site_base_template
    checklist_templates ||--o{ jobs : uses_template
    checklist_templates ||--o{ template_items : contains
    sites ||--o{ site_rooms : instantiates
    room_blocks ||--o{ site_rooms : typed_by
    sites ||--o{ site_item_overrides : customizes
    sites ||--o{ site_addon_configs : subscribes_or_prices
    checklist_addons ||--o{ site_addon_configs : configures
    sites ||--o{ site_item_completions : tracks_calendar_cadence
    checklist_templates ||--o{ site_item_overrides : overrides
    template_items ||--o{ site_item_overrides : targets_item

    sites ||--o{ jobs : located_at
    job_types ||--o{ jobs : typed_as
    jobs ||--o{ job_addons : attaches
    checklist_addons ||--o{ job_addons : booked_as
    jobs ||--o{ job_assignments : assigns_crew
    users ||--o{ job_assignments : works_on
    jobs ||--o{ job_time_entries : tracks_time
    jobs ||--o{ job_checklist_items : snapshots
    job_checklist_items ||--o{ job_item_events : audits
    jobs ||--o{ job_notes : records
    jobs ||--o{ job_photos : attaches_evidence

    tenants ||--o{ translation_cache : caches
    tenants ||--o{ sync_runs : logs
```

### 5.2 Key Table Design Highlights
- **Core Master Data (`tenants`, `users`, `customers`, `sites`, `job_types`):**
  - `users`: keyed by `(tenant_id, username)`, `given_name`, `family_name`, `display_name` (plus optional `email`/`phone`), `roles TEXT[]` (`employee | customer | ops_lead | sys_admin`, GIN-indexed via migration `0003_user_roles.sql`) plus primary `role` derived by `resolvePrimaryRole` (`sys_admin > ops_lead > employee > customer`), `preferred_language` (nullable → defaults to device locale), `password_hash` (scrypt), `external_source`, `external_id`.
  - `tenants`: adds `baseline_occupants` (default `2`), `extra_minutes_per_occupant` (default `5`), `extra_minutes_per_pet` (default `10`) — configurable by `sys_admin` via `GET`/`PUT /api/v1/admin/settings/duration`.
  - `customers`: `given_name`, `family_name`, `name`, `default_job_type_id` (nullable FK to `job_types`, overridable per site or per job), `base_template_id` (nullable FK to `checklist_templates`, auto-populated from default job type's default template when created; overridable per site/job), `customer_type` (`private | company | null`), `is_rut_eligible`, `hourly_rate_override_ore`, `per_sqm_rate_override_ore`, `status` (`active | inactivity_warned | inactive | purged`), `default_requires_signoff`, `last_session_at`, `inactivity_warned_at`, `inactivated_at`, `purge_after_at` (`inactivated_at + 2 years`), `external_source`, `external_id`.
  - `sites`: `customer_id`, `name`, `address`, `default_job_type_id` (nullable override), `base_template_id` (nullable override), `requires_signoff_override` (nullable), `area_sqm`, `occupant_count` (nullable people living/working), `pet_count` (default `0`), `default_visit_frequency`, `is_rut_eligible`, `hourly_rate_override_ore`, `per_sqm_rate_override_ore`, `travel_fee_ore`, `material_fee_ore`, `first_visit_extra_minutes`, `completed_visit_count`, `is_active`.
  - `job_types`: `code`, `name`, `source_language` (default `'sv'`, translated via `translation_cache` with context `'job_type'`), `description`, `pricing_mode` (`hourly | per_sqm | fixed`), `default_hourly_rate_ore`, `default_per_sqm_rate_ore`, `default_is_rut_eligible`, `vat_rate_bps` (default `2500`), `is_active`, `external_source`, `external_id`.
- **Structured Checklist Catalog & Domain (Migrations `0005` & `0006`):**
  - `room_blocks` & `room_block_items`: reusable Room/Zone Blocks (`residential | commercial | property`, `base_minutes`, room-level `instructions`/`prerequisites`) and child items (`frequency_type`: `every_visit | every_n_visits | calendar | as_needed | addon`, `cadence_interval`, `cadence_offset`, `calendar_unit`: `monthly | quarterly | biannual | annual`, `estimated_minutes`).
  - `checklist_addons`, `addon_items` & `addon_room_blocks`: bookable Add-On packages (`pricing_mode`: `fixed | per_unit | hourly`, `default_price_ore`, `estimated_minutes`, `is_rut_eligible`, `customer_bookable`, `prerequisites`) with optional many-to-many scoping to `room_blocks` (empty = whole-property/general).
  - `checklist_templates`: adds `parent_template_id` (up to 3-level inheritance merged by `resolveLayeredTemplates`), plus `template_blocks` join (`default_quantity`, `sort_order`).
  - `template_job_types`: many-to-many join (`tenant_id`, `template_id`, `job_type_id`, `is_default`) with partial unique index ensuring at most one `is_default = true` template per `(tenant_id, job_type_id)`.
  - `template_items`: `template_id`, `item_key`, `section_name`, `source_language`, `source_text`, `instructions`, `prerequisites`, `frequency_type`, `cadence_interval`, `cadence_offset`, `calendar_unit`, `estimated_minutes`, `sort_order`, `is_active`.
  - `site_rooms`: per-site room instances (`room_block_id`, `label`, `quantity_index`, canonical integer `floor` default `0` where `0` = ground/Bottenvåning and `1` = 1 tr; formatted per locale in `@checklist/shared/floors.ts`, `area_sqm`, `extra_minutes`, `instructions`, `sort_order`).
  - `site_item_overrides`: `site_id`, `template_id`, `override_type` (`add | subtract | modify`), `target_template_item_id`, `target_room_block_item_id`, `site_room_id`, `section_name`, `source_language`, `source_text`, `instructions`, `prerequisites`, `frequency_type`, `calendar_unit`, `estimated_minutes`, `sort_order`, `cadence_interval`, `cadence_offset`.
  - `site_addon_configs` & `site_item_completions`: per-site recurring add-on subscriptions/custom prices and calendar-cadence last completion timestamps (`(tenant_id, site_id, item_key)`).
  - `jobs` & `job_addons`: `template_id`, `visit_number`, `estimated_minutes`, `price_snapshot` (JSONB `JobPriceSnapshotDto` in integer öre), plus attached add-ons (`status`: `requested | approved | included | declined`).
  - `job_checklist_items`: immutable snapshot created at JIT generation (`section_name`, `site_room_id`, `room_label`, `floor`, `source_language`, `source_text`, `instructions`, `prerequisites`, `frequency_type`, `estimated_minutes`, `origin`, `addon_id`, `is_completed`, `completed_by_user_id`, `completed_at`, `sort_order`, `version`).
  - `job_item_events`: append-only audit trail (`job_checklist_item_id`, `actor_user_id`, `action` `completed | uncompleted`, `occurred_at`).
  - `job_notes` & `job_photos`: append-only notes and immutable employee photos.
- **Pure Resolver, Pricing Engine & Employee Price Sanitizer:**
  - `packages/shared/src/structured-resolver.ts` evaluates template inheritance, `site_rooms` multiplicity & floor sorting, `subtract`/`modify`/`add` overrides, hybrid frequencies, add-ons, and `calculateOccupancyExtraMinutes` (`packages/shared/src/floors.ts`); `packages/shared/src/pricing-calculator.ts` enforces two-factor RUT (`resolveEffectiveRutEligibility`: customer eligible AND item eligible) and computes integer öre totals (`inkl. moms` + 50% RUT on eligible labor vs `exkl. moms` + 25% VAT).
  - `apps/api/src/modules/catalog/catalog-hydration.ts` hydrates translated names/items/instructions/prerequisites/unit labels via `translation_cache` + LLM fallback; `seedSwedishCatalogTranslations` pre-seeds curated US English (`en`) and Latin American Spanish (`es`) cache entries (`source = 'manual'`).
  - `apps/api/src/modules/jobs/sanitizer.ts` strips `priceSnapshot` and all pricing fields from job responses when the caller holds only the `employee` role; `GET /api/v1/catalog/addons` enforces `requireRole('customer', 'ops_lead', 'sys_admin')`.
- **Translation Cache (`translation_cache`):**
  - Unique key: `(tenant_id, context_type, source_language, target_language, source_text_sha256)`.
  - Columns: `source_text`, `translated_text`, `model_name`, `source` (`llm` in V1; ready for `manual` pinning in V2), `created_at`.

### 5.2.1 Phase 7 Library & Decoupled Employees Refactor (Migration `0007`)
- **Lifecycle Separation (Reference vs. Snapshot):**
  - **Planning / Setup:** `catalog_items` (unified tasks & bookable add-ons with canonical `source_text`, translations, defaults, `pricing_mode`, `default_price_ore`, `is_rut_eligible`, `customer_bookable`) → `room_block_item_links` (`room_block_id`, `item_id`, `sort_order`, optional sparse overrides for minutes/frequency/notes) → `checklist_templates` (renamed in UI to **Premise Types**, tagged with `category` matching Room Types, shallow inheritance tree) → `site_rooms` + sparse `site_item_overrides` (`subtract` / `modify` / `add` referencing `item_id`, plus rare custom-text fallback).
  - **Execution / History:** Dispatched jobs continue generating immutable `job_checklist_items` + `price_snapshot` documents so edits never rewrite completed work.
- **Unified Items = Add-Ons:** Available add-ons for a site/visit are computed dynamically as `customer_bookable` items applicable to the site's rooms (or whole-property) **not already active** on that visit's checklist.
- **Decoupled `employees` Table & Dual User Linking:** Introduce a dedicated `employees` domain table (synced from `HEMS_Econ.dbo.Employees` without forcing login accounts), and link `users` optionally to `customer_id` **and/or** `employee_id` so one login account can represent a person who is both a customer and an employee in `HEMS_Econ`.
- **Navigation Shell:** Ops Lead Web top-level tabs become `Jobs`, `Customers` (sole home of `Site Customizer`), `Employees`, `Library` (`Items` → `Room Types` → `Premise Types` → `Job Types` using shallow 2-column master–detail + Create/Import modals), `Users`, and `Inactivity Warnings` (live count badge for customers & employees).
- **Items Editing & LLM Sanitization (`@checklist/llm` + `apps/api/src/modules/library/`):**
  - `@checklist/llm` defaults `max_tokens` to **`32,768`** (`resolveDefaultMaxTokens` honoring `LLM_MAX_TOKENS`) and exports `extractJsonObject<T>()` to strip `<think>` blocks, inline code fences, and surrounding prose.
  - `PATCH /api/v1/catalog-items/:itemId` accepts optional `editingLanguage`; when different from `sourceLanguage`, text fields write to `translation_cache` with `source = 'manual'` and `model_name = 'manual-edit'` while leaving canonical `catalog_items.source_text` intact.
  - `POST /api/v1/catalog-items/sanitize/preview` (`sanitize-service.ts`, `sanitize-prompts.ts`, `sanitize-dedupe.ts`) runs a 2-stage batched LLM pipeline (chunks of 8 + cross-batch deduplication including split siblings + deterministic exact-text/code dedupe) via `requestChatCompletionWithFallback`, enforcing direct imperative Swedish wording, separate disinfection tasks, single `fettfilter` task, and ASCII `snake_case` codes.
  - `POST /api/v1/catalog-items/sanitize/check-single` (`sanitize-single.ts`) validates newly created manual items deterministically and via LLM against existing active items (`ok` / `duplicate` / `suggestion`).
  - `GET /api/v1/catalog-items?hydrate=cache` returns cached translations immediately with `linkedRoomBlockIds` and `missingTranslationItemIds`; `POST /api/v1/catalog-items/translate-pending` (`translate-pending-route.ts`) translates chunks so Web renders a live `X / Y` progress bar.
  - `DELETE /api/v1/catalog-items/:itemId` (`delete-item-route.ts`, `ops_lead`/`sys_admin`) transactionally soft-deactivates the item (`is_active = false`, never hard-deleted) and unlinks all `room_block_item_links` referencing it.
  - `GET /api/v1/room-blocks` computes live `linkedItemCount` from active `room_block_item_links` joined to active `catalog_items`; `PATCH /api/v1/room-blocks/:blockId` (`room-block-edit.ts`) supports `editingLanguage` writing `source = 'manual'` to `translation_cache`; `DELETE /api/v1/room-blocks/:blockId` soft-deactivates the block and unlinks its `room_block_item_links`.
  - **Migration `0008_room_block_inheritance.sql`:** Adds nullable `room_blocks.parent_room_block_id` (self-referencing FK `ON DELETE SET NULL`) so specialized room types inherit tasks from base room types (supporting **subtraction** via `room_block_item_links.is_active = false` on the child). `room-block-inheritance.ts` enforces cycle/self-parent rejection (`400`), computes effective `linkedItemCount` + `inheritedItemCount` excluding subtracted rows, exposes `inheritedLinks` on `GET /api/v1/room-blocks/:blockId/item-links` (`room-block-links-route.ts`), and merges ancestor items into `structured-loader.ts` at resolution time.
  - **Premise Types (`apps/api/src/modules/templates/template-edit.ts`):** `GET /api/v1/templates?lang=` hydrates `translatedName` / `translatedDescription` and live `blockCount` from active `template_blocks`; `PATCH /api/v1/templates/:templateId` persists `category` (fixing prior drop bug) and supports `editingLanguage` writing `source = 'manual'` to `translation_cache`; `DELETE /api/v1/templates/:templateId` soft-deactivates the premise type (`is_active = false`).
  - **Migration `0009_site_dwelling_type.sql`:** Adds nullable `sites.dwelling_type` (`'apartment' | 'townhouse' | 'villa' | 'cabin' | 'guest_house'`, `CHECK`-constrained) to separate residential room layout (`Premise Type`: `1 ROK`–`5+ ROK`) from building form (`Lägenhet`, `Radhus`, `Villa`, `Fritidshus`, `Attefallshus`). Shared helpers live in `packages/shared/src/dwelling-types.ts`; forwarded through `POST /api/v1/sites` and `PATCH /api/v1/sites/:siteId`; editable in `SitePricingProfileForm.tsx`. Default Swedish seed (`swedish-catalog-templates.ts` + `swedish-catalog-template-translations.ts`) ships 12 Premise Types (5 Residential, 4 Commercial Offices, 3 Commercial Properties) with explicit `defaultQuantity` room counts and `category` persisted by `seedSwedishCatalog`.
  - **Migration `0010_job_type_inheritance_and_aliases.sql`:** Adds nullable `job_types.parent_job_type_id` (self-referencing FK `ON DELETE SET NULL`) and `job_types.aliases TEXT[] NOT NULL DEFAULT '{}'`. `apps/api/src/modules/master-data/job-type-edit.ts` enforces cycle/self-parent guards (`400`), normalizes/dedupes aliases, writes manual non-source translations (`editingLanguage`) to `translation_cache`, computes active `linkedTemplateCount`, and serves soft-delete `DELETE /api/v1/job-types/:jobTypeId`. `JobTypesLibraryTab.tsx` + `JobTypeEditorModal.tsx` provide headed grid parity, inherited rate fallback hints, alias chips, and confirmation-guarded deletion. Default Swedish seed (`swedish-catalog-data.ts` + `swedish-catalog-job-type-translations.ts`) ships 12 Job Types with `category`, `aliases`, and wired `parentJobTypeId`.
  - **Migration `0011_employee_metrics_and_customers.sql`:** Adds `employees.last_job_date`, `employees.hours_per_month` (`NUMERIC(7,2)`), and `employee_customer_links` (`employee_id`, `customer_id`, `last_job_date`, `visit_count`, `hours_last_30d`, `external_source`). `packages/hems-sync` (`hems-sql-reader.ts`, `sync-employee-links.ts`) computes rolling 30-day hours and employee–customer aggregates read-only from `HEMS_Econ.dbo.Schedules`. `apps/api/src/modules/library/employee-routes.ts` augments synced metrics with live `job_assignments` and exposes `GET /api/v1/employee-records/:employeeId/customers`. `EmployeesPanel.tsx` + `EmployeeEditorModal.tsx` provide default `Active only` filter, search/recency/min-hours filters, clickable column sorting (`Name`, `Last Job`, `Hours / Mo`), and per-employee customer history.
  - **Migration `0012_site_schedules.sql`:** Adds `site_schedules` supporting multiple recurring rules per premise (`every_n_weeks`, `nth_weekday_of_month`, `x_of_y_weeks`, `day_of_month`, `on_demand`) with `interval_value`, `visits_per_cycle`, `weekdays SMALLINT[]`, `week_of_month`, `day_of_month`, `anchor_date`, `default_start_time`, `default_duration_minutes`, `default_employee_id`, and `source` (`'hems_inferred' | 'manual'`). Shared helpers and SV/EN/ES formatter live in `packages/shared/src/schedules.ts`; CRUD API in `apps/api/src/modules/master-data/schedule-routes.ts`. `OpsLeadView` splits `CustomersPanel.tsx` and dedicated `PremisesPanel.tsx`; `SiteSchedulesEditor.tsx` + `SiteScheduleRuleForm.tsx` live inside `SiteChecklistCustomizer.tsx`.
  - **Migration `0013_site_schedule_job_type.sql`:** Adds nullable `site_schedules.job_type_id` (FK to `job_types`) so `PremiseEditorModal.tsx` (`Premise Editor` dialog) replaces the heavier checklist view inside `Premises`. `PATCH /api/v1/sites/:siteId` also supports reassigning `customerId`. `packages/hems-sync` `formatPremiseName` defaults synced `sites.name` to `Street StreetNumber, City`.
  - **Migration `0014_site_room_item_overrides.sql`:** Adds `site_room_item_overrides` (`action IN ('exclude','add','modify')`, `override_estimated_minutes`, `override_frequency_type`, `override_cadence_interval`, `override_instructions`, `sort_order`, unique `(tenant_id, site_room_id, item_id)`). `apps/api/src/modules/catalog/site-room-items-route.ts` serves `GET /api/v1/sites/:siteId/rooms/:roomId/items?lang=` (merging own + inherited active links via `getAncestorRoomBlocks` respecting `isActive = false` subtractions, overrides, and LLM translations), `PUT .../items/:itemId`, and `DELETE .../items/:itemId` (guarded by `requireRole('ops_lead', 'sys_admin')`). In the web UI: `PremisesPanel` shows only the premise name (address remains searchable); `PremiseEditorModal` uses `CollapsibleSection.tsx` for all 4 foldable sections and edits full `address`; `SiteSchedulesEditor` places `+ Add Schedule` under the last row and opens the headed inline `SiteScheduleRuleForm` (`schedule-form-helpers.ts`) with contradiction guard and `Save`/`Cancel`; `SiteRoomsEditor` removes `Duplicate` and clicking a room opens `SiteRoomEditorModal` (+ `SiteRoomItemsSection`).
  - **Migration `0015_nullable_site_customer.sql`:** Drops `NOT NULL` on `sites.customer_id` so premises can exist unassigned (`Unassigned`), be created unconnected, or be connected/disconnected from `CustomerEditorModal` (`CustomerPremisesSection.tsx`). Job creation (`POST /api/v1/jobs`) rejects unassigned premises with `400`. `POST /api/v1/auth/invite` accepts `employeeId` (validated in tenant), persists `users.employee_id`, and merges existing + requested roles on re-invite so dual-role customer/employee accounts keep both links. Shared `InviteAccountSection.tsx` drives oral 8-char OTP invites, OTP regeneration, and existing-user linking in both `CustomerEditorModal` (`Customer Editor`) and `EmployeeEditorModal` (`Employee Editor`).
  - **Migration `0016_customer_contact_and_job_start_time.sql`:** Adds `customers.email`, `customers.phone` (synced read-only from `HEMS_Econ.dbo.Customers` using `COALESCE` so manual edits win), and `jobs.scheduled_start_time` (`HH:MM`, ordered first in date job lists). `packages/shared/src/schedule-next.ts` computes next calendar occurrences purely in UTC for all recurring patterns (`every_n_weeks`, `nth_weekday_of_month`, `x_of_y_weeks`, `day_of_month`). `apps/api/src/modules/jobs/dispatch-hints-route.ts` serves `GET /api/v1/sites/dispatch-hints` (`ops_lead`/`sys_admin`) returning the most recent cleaner from live `jobs` or `employee_customer_links`. `JobsDispatchPanel.tsx` (+ `jobs-dispatch-helpers.ts`, `JobsLiveMonitorCard.tsx`) removes the checklist selector, ranks sites closest-first, proposes job type/date/start time/crew, and `CustomerDetailsForm.tsx` feeds live/HEMS_Econ email & phone into `InviteAccountSection`.
  - **Ops Lead Job Checklist Popup & Active Scope (`T7.18`):** `GET /api/v1/jobs?scope=active` (`jobRepo.listActiveAndTodayJobs`) returns all `scheduled`, `in_progress`, `awaiting_signoff`, and today's `completed` jobs. `apps/api/src/modules/templates/room-block-items-loader.ts` resolves modern Catalog Library `room_block_item_links` (with room-block inheritance/subtraction, falling back to legacy `room_block_items`) and applies per-room `site_room_item_overrides` (`exclude`/`add`) in `structured-loader.ts` (even when `templateId` is null as long as `site_rooms` exist). Clicking any job in `JobsLiveMonitorCard` opens `JobChecklistModal.tsx` with read-only live progress, translated `ChecklistSectionList`, crew, pricing, notes, and photos.
  - **Web Header Clock & Build Metadata (`T7.19`):** `apps/web/vite.config.ts` injects `__APP_RELEASE__` (root `package.json` version or `CHECKLIST_RELEASE`) and `__APP_BUILD__` (`CHECKLIST_BUILD_NUMBER`/`CHECKLIST_BUILD_SHA`, `git rev-list --count HEAD` + short SHA, or UTC timestamp fallback). `apps/web/src/components/HeaderClock.tsx` renders the localized live date/time clock and release/build line inside `AppShell.tsx`.
  - **Migration `0017_unique_employee_user_account.sql` (`T7.20`) & `UserEditorModal` (`T7.24`):** Safely unlinks any duplicate `users.employee_id` rows (keeping activated/active/oldest) and adds partial unique index `uq_users_tenant_employee_id` on `(tenant_id, employee_id) WHERE employee_id IS NOT NULL`. `packages/db/src/repos/user-account-repo.ts` provides `findUserByEmployeeId`, `updateUserProfile`, `adminUpdateUser`, `updateUserPassword`, and `deleteUser`. `GET /api/v1/auth/me` includes `employeeId`, `email`, `phone`, `activatedAt`, `createdAt`, and linked `employeeRecord`. `PATCH /api/v1/users/me/profile` updates the caller's own profile (syncing contact fields to the linked employee record). `apps/api/src/modules/master-data/user-admin-routes.ts` exposes `PATCH /api/v1/users/:userId` (display name, language, active status) and `PATCH /api/v1/users/:userId/password` (scrypt hash, session revocation, `sys_admin` guard); `PATCH /api/v1/users/:userId/links` also guards `sys_admin` targets. `DELETE /api/v1/users/:userId` enforces RBAC, self-delete, last-`sys_admin`, and FK `23503` conflict guards. Web adds `UserProfileModal.tsx`, `UserEditorModal.tsx` + `UserPasswordSection.tsx` (replacing inline edit forms in `UsersInvitePanel.tsx` and `SysAdminUsersCard.tsx`, listing connected role instances, and enforcing 1 connection per role in `InviteAccountSection.tsx`), and removes `@` prefix and bracketed display names from user lists/listboxes across Web and Mobile.
  - **Jobs Crew-from-Employees, Overdue Badges, Duplicate Guard & Scheduled Job Deletion (`T7.21`):** `packages/shared/src/schedule-next.ts` extends `pickClosestScheduleForSite` with optional `fromTimeHm` to skip already-elapsed start times on `fromDateIso`. `packages/db/src/repos/job-repo.ts` adds `findDuplicateActiveJob` and `deleteJob`; `apps/api/src/modules/jobs/execution.ts` adds `deleteScheduledJob`; `JobService.createJob` returns `409 Conflict` when an active job already matches `(siteId, jobTypeId, scheduledDate, scheduledStartTime)` (when time is set); `routes.ts` exposes `DELETE /api/v1/jobs/:jobId` (`ops_lead`/`sys_admin`, `scheduled` status only). `packages/hems-sync/src/sync-employee-links.ts` **only** upserts `employees` (never inserting new `users` rows; if a user is already linked via `employee_id`, it refreshes display/contact metadata in place). In Web, `JobCrewPicker.tsx` renders 1 chip per active `EmployeeRecordDto` (paired with its single linked active user via `buildCrewCandidates`, with unlinked employees clickable via `EmployeeAccountConnectModal.tsx` reusing `InviteAccountSection.tsx` and loading full `api.listUsers()`), `jobs-dispatch-helpers.ts` adds local date/time helpers (`localIsoDate`, `localHmTime`), `isJobOverdue`, and `hasActiveDuplicateJob`, `StatusBadge.tsx` exports `OverdueBadge`, and `JobsLiveMonitorCard.tsx` adds inline-confirmed `Delete` for unstarted `scheduled` jobs.
  - **Migration `0018_tenant_hems_connection.sql` — System Admin Health, `HEMS_Econ` Config & Sync Reports (`T7.25`):** Adds nullable `hems_sql_host`, `hems_sql_port`, `hems_sql_database`, `hems_sql_user`, `hems_sql_password_enc`, and `hems_sql_trust_cert` columns on `tenants`. `packages/hems-sync/src/hems-sql-reader.ts` uses isolated `new sql.ConnectionPool(...)` instances and exports `testHemsConnection`. `apps/api/src/modules/admin/hems-config.ts` encrypts/decrypts SQL passwords with AES-256-GCM (never returning plaintext), resolves DB settings with env fallback, and serves `GET`/`PUT /api/v1/admin/settings/hems` and `POST /api/v1/admin/settings/hems/test` (`sys_admin`). `GET /api/v1/admin/overview` adds `connectedCustomers`, `employees`, and `connectedEmployees`; `GET /api/v1/sync/runs` serializes `source` and `summary` (including `summary.changes` computed by `packages/hems-sync/src/sync-diff.ts` identically for both `dryRun` and live sync, mirroring SQL `COALESCE`/`GREATEST`/`purged` semantics so unchanged databases show 0 false diffs). Web adds `admin-endpoints.ts`, `SyncReportModal.tsx` (+ `SyncChangesList.tsx` showing collapsible grouped creates/updates with field diffs and delta counters in history rows), and `SysAdminHemsSyncCard.tsx`, displays `total/connected` for Customers and Employees in `SysAdminView.tsx`, and brings the headed table + clickable username `UserEditorModal` to `SysAdminUsersCard.tsx` and `UsersInvitePanel.tsx`.
  - **Scoped Library Entity Sanitizer (`sanitize-entities.ts`, `sanitize-entities-route.ts`, `sanitize-entities-apply.ts`):** `POST /api/v1/library/sanitize/:scope/{preview,apply}` (`room_types` | `premise_types` | `job_types`) runs dedicated local-LLM prompts with executable checkable actions (`split` distributing `room_block_item_links` + remapping `template_blocks`, `inherit` setting `parent_room_block_id`/`parent_template_id` with cycle guards, `rename`, `recategorize`, `deactivate`, `suggestedIsRutEligible`), rendered via `LibraryEntitySanitizeModal.tsx`.
  - `POST /api/v1/catalog-items/sanitize/apply` (`sanitize-route.ts`, `sanitize-codes.ts`) applies selected actions inside a PostgreSQL transaction: `rename` collisions merge into existing active items instead of appending `_2`/`_3`; inactive legacy code owners are retired to `<code>__old_<shortId>` so clean canonical codes stay available; `split`/`merge` reuse matching active items, remap `room_block_item_links` deterministically, and soft-deactivate replaced source rows (`is_active = false`, never hard-deleted).

### 5.3 Future Unified PostgreSQL ERP Evolution

```mermaid
flowchart TB
    subgraph Today["V1: Coexistence with Legacy MS Access"]
        MSAccess["Legacy MS Access + HEMS_Econ SQL Server"]
        Sync["packages/hems-sync (Read-Only Pull)"]
        PGCore1["PostgreSQL: Core Master Data"]
        PGChk1["PostgreSQL: Checklist Module"]
        MSAccess --> Sync --> PGCore1
        PGChk1 --> PGCore1
    end

    subgraph Future["Future: Unified PostgreSQL System (MS Access Retired)"]
        PGCore2["PostgreSQL: Core Master Data (Single Source of Truth)"]
        ModChk["Checklist Module"]
        ModSch["Scheduling Module"]
        ModInv["Invoicing Module"]
        ModPay["Salary / Payroll Module"]
        ModChk --> PGCore2
        ModSch --> PGCore2
        ModInv --> PGCore2
        ModPay --> PGCore2
    end

    Today -. Retire HEMS_Econ & Unplug packages/hems-sync .-> Future
```

---

## 6. Key Runtime Sequences

### 6.1 JIT Checklist Generation & Batched LLM Translation

```mermaid
sequenceDiagram
    actor Emp as Employee App (lang: es)
    participant API as Fastify API
    participant JIT as JIT Resolver (shared)
    participant DB as PostgreSQL (db)
    participant LLM as llama.cpp / Cloud LLM (llm)

    Emp->>API: GET /api/v1/my-jobs/today (Accept-Language / user pref: es)
    API->>DB: Load assigned jobs for today
    alt Snapshot not yet generated
        API->>DB: Fetch Job-Type Template Items + Site Overrides
        API->>JIT: Resolve(baseItems, siteOverrides)
        JIT-->>API: Ordered resolved items (mixed sv / es source_language)
        API->>DB: Persist immutable job_checklist_items snapshot
    end
    API->>DB: Batch lookup translation_cache for (source_lang != es, hash)
    DB-->>API: Cached translations + list of cache misses
    alt Cache misses exist
        API->>LLM: translateBatch(missedItems, target="es", context="checklist_item")
        alt LLM succeeds within timeout
            LLM-->>API: JSON map of translations
            API->>DB: Upsert translation_cache
        else LLM unreachable or timeout
            LLM--xAPI: Error / Timeout
            Note over API: Graceful degradation: return original source_text with translated=false flag
        end
    end
    API-->>Emp: Today's job checklists rendered in Spanish (with fallback flags if any)
```

### 6.2 Multi-Employee Real-Time Sync, Exception Photos & Customer Live Tracking

```mermaid
sequenceDiagram
    actor EmpA as Employee A (Mobile)
    actor EmpB as Employee B (Mobile, same job)
    actor Cust as Customer (Mobile/Web)
    participant API as Fastify API + SSE Hub
    participant DB as PostgreSQL
    participant Store as LocalDisk Storage

    EmpB->>API: GET /api/v1/jobs/:id/events (SSE stream, Bearer JWT)
    EmpA->>API: PATCH /api/v1/jobs/:id/items/:itemId { isCompleted: true }
    API->>DB: Update item + insert job_item_events audit row
    API-->>EmpA: 200 OK
    API-->>EmpB: SSE event: item_toggled (instant peer update)

    EmpA->>EmpA: Capture exception photo -> compress JPEG in private sandbox
    EmpA->>API: POST /api/v1/jobs/:id/photos (multipart JPEG)
    API->>Store: put(tenantId, key, jpegBuffer)
    API->>DB: Insert immutable job_photos row
    API-->>EmpA: 201 Created (confirmed synced -> eligible for 2-day local purge)
    API-->>EmpB: SSE event: photo_added

    loop Every 15-30s (or manual refresh)
        Cust->>API: GET /api/v1/jobs/:id (with viewer language)
        API-->>Cust: Current progress, translated notes, photos + serverTimestamp
    end

    opt Customer Sign-Off Enabled
        Cust->>API: POST /api/v1/jobs/:id/signoff
        API->>DB: Mark job completed + signed_off_by + timestamp
        API-->>Cust: 200 OK
    end
```

---

## 7. Security, Auth & Client Architecture

### 7.1 Authentication & RBAC (Fail-Closed)
- **Activation Flow:** O-L invokes `POST /api/v1/users/invite` → stores SHA-256 OTP hash (expires 48h) → reads 8-char OTP orally to user → user calls `POST /api/v1/auth/activate` (`username`, `otp`, `newPassword`) → OTP marked used, password hashed (Argon2id/scrypt), returns short-lived Access JWT (15m) + rotating Refresh Token (30d, hashed in `user_sessions`).
- **Mobile Token Storage:** `expo-secure-store` (iOS Keychain / Android Keystore).
- **Authorization Guards:**
  - `requireAuth` runs globally on `/api/v1/*` (except public auth endpoints).
  - `hasRole` / `requireRole(...)` check multi-role intersection against `actor.roles` (`sys_admin > ops_lead > employee > customer`); `POST /api/v1/auth/invite` and `PATCH /api/v1/users/:userId/roles` block non-`sys_admin` callers from granting or revoking `sys_admin`.
  - Resource-level scoping: `assertJobAccess` and `listJobsForActor` evaluate all held roles (Employees access assigned jobs in `job_assignments`; Customers access jobs belonging to their `customer_id`; dual-role employee+customer accounts merge both views).
  - SSE streams authenticate via `Authorization` header (or short-lived single-use SSE ticket token for browser `EventSource`).

### 7.2 UI Design System & Cross-Platform Strategy
- **`packages/ui-design`:** Owned by the **UI Designer** role. Defines color palette, semantic status colors (pending/done/warning/error), spacing scale, typography tokens, layout blueprints, and accessibility contrast rules—versioned and testable in isolation. Zero hardcoded `#hex` literals in client apps.
- **Mobile (`apps/mobile` — React Native / Expo SDK 58, Android + legacy iOS fallback):**
  - Single multi-role app (`resolveAvailableScreens(user.roles)`) displaying tappable role pills in `NativeHeader`, a workspace switcher bar when a user holds multiple workspaces (`ops_lead`, `employee`, `customer`), live self-role refresh via `api.me()` on updates, section-grouped checklists (`GroupedChecklistItems`), `CustomerChecklistCard` for selecting/customizing customer & site base checklists, and `RoleSelector` / `InviteUserCard` / `UsersRolesListCard` in Ops Lead view.
  - Uses native navigation headers/tabs (`react-native-screens` + `react-native-safe-area-context`) for authentic iOS and Android platform look & feel.
  - Local sandbox photo manager (`expo-camera` + `expo-image-manipulator` JPEG compression + `expo-file-system` private dir + startup/daily cleanup deleting **only server-confirmed synced** files older than 48h).
- **Native iOS (`apps/ios` — SwiftUI + Liquid Glass, iOS 27 / SDK 27, Swift 6.0):**
  - Zero-dependency Xcode 27 project (`ChecklistField.xcodeproj` using `objectVersion = 77` + `PBXFileSystemSynchronizedRootGroup`, plus reproducible `project.yml` XcodeGen manifest) targeting **`IPHONEOS_DEPLOYMENT_TARGET = 27.0`** (`SDKROOT = iphoneos`, `com.checklist.field`, no `UIDesignRequiresCompatibility`).
  - **Single Source of Truth Asset Sync (`npm run ios:sync`):** `scripts/sync-ios-assets.mjs` generates `DesignSystem/GeneratedDesignTokens.swift` from `@checklist/ui-design` (with Light/Dark adaptive wrappers) and `Resources/Translations.json` (`en`/`sv`/`es`) from `@checklist/shared`. Hand-written `.swift` files are strictly forbidden from containing `#hex` or `Color(red:` literals.
  - **Liquid Glass Chrome:** Uses native `TabView` with `.tabBarMinimizeBehavior(.onScrollDown)`, `NavigationStack` bars, `GlassEffectContainer`, `.glassEffect(...)`, `.buttonStyle(.glass)`, and `.buttonStyle(.glassProminent)` on functional/navigation layers while keeping checklist cards on high-contrast adaptive surfaces.
  - **Security & Field Execution:** Tokens stored strictly in iOS Keychain (`Security.framework`, `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`); `actor APIClient` with single-flight refresh rotation; `actor SSEClient` streaming `GET /api/v1/jobs/:jobId/events` via `URLSession.bytes(for:)`; `AVFoundation` camera capturing compressed JPEGs (`maxWidth 1600`, quality `0.72`) straight into private `Application Support/checklist_photos/` (excluded from backup, zero `PHPhotoLibrary` access) with 48-hour purge of server-confirmed synced files only.
- **Web (`apps/web` — React + Vite SPA):**
  - Role-aware layouts for Employee, Customer, Operation Lead, and Sys Admin with clickable top-left header role tabs (`role="tablist"` / `cl-role-chip`) when holding multiple roles, automatic `refreshUser()` (`GET /api/v1/auth/me`) after self-role updates, `RoleSelector` chip widgets on both Sys Admin (`SysAdminUsersCard`) and Ops Lead (`UsersInvitePanel`) user forms, plus Operation Lead LLM document import (`TemplateImportCard`), multi-job-type association editor (`TemplateListEditorCard`), customer/site base-checklist customizer (`SiteChecklistCustomizer`), and section-grouped checklists (`ChecklistSectionList`).
  - Visible **"Last refreshed"** timestamp + 15–30s auto-refresh + manual refresh button on tracking views.

---

## 8. Lessons Harvested from Incarnation 1

| Area | Incarnation 1 Finding | Incarnation 2 Decision |
|---|---|---|
| **Auth / RBAC** | `if (auth && ...)` allowed unauthenticated bypasses; unauthenticated WS | **Discard & Rebuild:** Global fail-closed `requireAuth` + resource ownership guards + authenticated SSE |
| **Route & UI Structure** | 440-line `index.ts`; 399-line Web `App.tsx`; 335-line Mobile `App.tsx` | **Discard & Rebuild:** Modular route plugins, extractable `packages/*`, isolated `packages/ui-design` |
| **Schema & Localization** | Flat `customers.address`; pre-authored multi-locale template tables | **Discard & Rebuild:** `Customer -> Site` (1:N); per-item `source_language` + PostgreSQL content-hash LLM cache |
| **`llama.cpp` Qwen4** | Needed `enable_thinking: false` + `<think>` stripping on `192.168.2.5:9931` | **Harvest & Upgrade:** Build into extractable `packages/llm` with JSON batching + graceful fallback |
| **`HEMS_Econ` Sync** | Verified read-only SQL mappings & strict PII/payroll exclusion on `192.168.2.9:1433` | **Harvest & Upgrade:** Extract into standalone `packages/hems-sync` targeting `customers` + default `sites` |
| **Expo SDK 58 + Safe Area** | Solved RN 0.88 / Metro hoisting + `react-native-safe-area-context` on Android | **Harvest:** Configure monorepo Metro & Safe Area cleanly from day one |
| **OTP Helpers** | Ambiguity-free alphabet + `timingSafeEqual` | **Harvest & Upgrade:** Use for oral OTP activation + Argon2id password + rotating refresh sessions |

---

## 9. Testing, Observability & Maintainability

- **Unit Tests (Vitest / `node:test`):** Mandatory per package and submodule (`packages/shared`, `packages/llm`, `packages/storage`, `packages/time-tracking`, `packages/hems-sync`, `apps/api` domain services).
- **PostgreSQL Integration Tests:** Run against a dedicated **test schema** (e.g., `checklist_test`) on the existing dev PostgreSQL instance—verifying migrations, tenant isolation, RBAC, JIT snapshots, translation cache hits/misses, retention state transitions, and concurrent item updates.
- **Request/Response Validation:** Zod schemas in `packages/shared` validate every API input and generate OpenAPI 3.1 documentation automatically.
- **Observability:** Structured JSON logs (`pino`) with request ID and `tenant_id` (redacting passwords, OTPs, and tokens), plus `/health` (liveness) and `/ready` (PostgreSQL connectivity + storage writability).
