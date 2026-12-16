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

    subgraph MiniPC["On-Premises Linux Mini PC (systemd services)"]
        API["Fastify API Server (apps/api - Modular Monolith)"]
        Static["Static Web Bundle (apps/web/dist)"]
        Disk["Local Photo Storage (StorageProvider: LocalDisk)"]
        Sched["In-Process Scheduler (Retention & Notifications)"]
    end

    subgraph LAN["On-Premises LAN Infrastructure"]
        PG[("PostgreSQL (Core + Checklist + Translation Cache)")]
        LLM["llama.cpp Server (Qwen4-A35B OpenAI-Compat API)"]
        HEMS[("SQL Server HEMS_Econ (Read-Only Sync)")]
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
    API -- Read-Only Pull (packages/hems-sync) --> HEMS
```

### Deployment Notes (V1 Native Linux / `systemd`)
- **Development (Fedora workstation):** Services run directly in terminal (`pnpm dev`) against the existing dev PostgreSQL (`192.168.2.9`, using an isolated test schema for automated integration tests) and local `llama.cpp` (`192.168.2.5:9931`).
- **Production (Mini PC):** Managed as native `systemd` services (`checklist-api.service`, `caddy.service`, optional `ddns-updater.timer`). Zero Docker overhead required in V1, while keeping the app 12-factor stateless (except configurable `StorageProvider`) so containerization for SaaS is trivial later.
- **Backups (Post-1.0):** Nightly `pg_dump` + local photo directory encrypted sync via `rclone` during the `20:00–06:00` maintenance window.

---

## 3. Monorepo & Extractable Package Architecture

Every application and internal library lives in its own top-level directory under `apps/` or `packages/` managed by **pnpm workspaces**.

```text
checklist/
├── apps/
│   ├── api/                 # Fastify HTTP + SSE server (thin composition root + route modules)
│   ├── web/                 # React + Vite SPA (Employee, Customer, O-L, Sys Admin views)
│   ├── mobile/              # React Native (Expo SDK 58) unified native iOS/Android app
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
    context: 'checklist_item' | 'employee_note' | 'ui_string',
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
- Connects read-only to SQL Server `HEMS_Econ`, maps strictly whitelisted non-PII/non-payroll columns into PostgreSQL Core Master Data (`job_types`, `customers`, default `sites`, `users`), and records an audit entry in `sync_runs`.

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
    tenants ||--o{ jobs : schedules

    customers ||--o{ sites : has_locations
    users ||--o{ user_activation_otps : activates_via
    users ||--o{ user_sessions : authenticates
    customers ||--o{ users : customer_portal_users

    job_types ||--o{ template_job_types : links
    checklist_templates ||--o{ template_job_types : associates
    checklist_templates ||--o{ customers : base_template
    checklist_templates ||--o{ sites : site_base_template
    checklist_templates ||--o{ jobs : uses_template
    checklist_templates ||--o{ template_items : contains
    sites ||--o{ site_item_overrides : customizes
    checklist_templates ||--o{ site_item_overrides : overrides
    template_items ||--o{ site_item_overrides : removes_target

    sites ||--o{ jobs : located_at
    job_types ||--o{ jobs : typed_as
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
  - `customers`: `given_name`, `family_name`, `name`, `default_job_type_id` (nullable FK to `job_types`, overridable per site or per job), `base_template_id` (nullable FK to `checklist_templates`, auto-populated from default job type's default template when created; overridable per site/job), `status` (`active | inactivity_warned | inactive | purged`), `default_requires_signoff`, `last_session_at`, `inactivity_warned_at`, `inactivated_at`, `purge_after_at` (`inactivated_at + 2 years`), `external_source`, `external_id`.
  - `sites`: `customer_id`, `name`, `address`, `default_job_type_id` (nullable override), `base_template_id` (nullable override), `requires_signoff_override` (nullable), `is_active`.
  - `job_types`: `code`, `name`, `source_language` (default `'sv'`, translated via `translation_cache` with context `'job_type'`), `description`, `is_active`, `external_source`, `external_id`.
- **Checklist Domain (`checklist_templates`, `template_job_types`, `template_items`, `site_item_overrides`, `jobs`, `job_checklist_items`, `job_item_events`):**
  - `checklist_templates`: `id`, `tenant_id`, `job_type_id` (nullable primary ref), `name`, `description`, `default_source_language`, `is_active`.
  - `template_job_types`: many-to-many join (`tenant_id`, `template_id`, `job_type_id`, `is_default`) with partial unique index ensuring at most one `is_default = true` template per `(tenant_id, job_type_id)`.
  - `template_items`: `template_id`, `item_key`, `section_name` (nullable room/area heading), `source_language`, `source_text`, `sort_order`, `is_active`.
  - `site_item_overrides`: `site_id`, `template_id`, `override_type` (`add | subtract`), `target_template_item_id` (for `subtract`), `section_name`, `source_language` + `source_text` (for `add`), `sort_order`, plus nullable V1.1-ready columns `cadence_interval` & `cadence_offset`.
  - `jobs`: includes `template_id` (nullable explicit template override; resolved at snapshot time via `resolveJobTemplateChoice`: explicit job `templateId` → `site.baseTemplateId ?? customer.baseTemplateId` when matching default job type → `jobType` default template).
  - `job_checklist_items`: immutable snapshot created at JIT generation (`section_name`, `source_language`, `source_text`, `is_completed`, `completed_by_user_id`, `completed_at`, `sort_order`, `version`). Section headings translate via `translation_cache` with context `'checklist_section'`.
  - `job_item_events`: append-only audit trail (`job_checklist_item_id`, `actor_user_id`, `action` `completed | uncompleted`, `occurred_at`).
  - `job_notes`: append-only (`job_id`, `job_checklist_item_id`, `author_user_id`, `source_language`, `original_text`, `created_at`).
  - `job_photos`: append-only, immutable by employees (`job_id`, `job_checklist_item_id`, `uploaded_by_user_id`, `storage_key`, `mime_type`, `size_bytes`, `sha256`, `created_at`).
- **Translation Cache (`translation_cache`):**
  - Unique key: `(tenant_id, context_type, source_language, target_language, source_text_sha256)`.
  - Columns: `source_text`, `translated_text`, `model_name`, `source` (`llm` in V1; ready for `manual` pinning in V2), `created_at`.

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
- **Mobile (`apps/mobile` — React Native / Expo SDK 58):**
  - Single multi-role app (`resolveAvailableScreens(user.roles)`) displaying tappable role pills in `NativeHeader`, a workspace switcher bar when a user holds multiple workspaces (`ops_lead`, `employee`, `customer`), live self-role refresh via `api.me()` on updates, section-grouped checklists (`GroupedChecklistItems`), `CustomerChecklistCard` for selecting/customizing customer & site base checklists, and `RoleSelector` / `InviteUserCard` / `UsersRolesListCard` in Ops Lead view.
  - Uses native navigation headers/tabs (`react-native-screens` + `react-native-safe-area-context`) for authentic iOS and Android platform look & feel.
  - Local sandbox photo manager (`expo-camera` + `expo-image-manipulator` JPEG compression + `expo-file-system` private dir + startup/daily cleanup deleting **only server-confirmed synced** files older than 48h).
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
