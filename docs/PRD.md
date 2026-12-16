# Product Requirements Document (PRD) — Checklist Management System (V1)

> **Status:** Aligned & Ready for Implementation  
> **Version:** 1.0 (Incarnation 2 — Clean-Slate Architecture with Selective Harvest)  
> **Target Initial Deployment:** Dedicated on-premises Linux mini PC (designed for future multi-tenant SaaS & unified PostgreSQL ERP expansion)

---

## 1. Executive Summary & Vision

The **Checklist Management System** is a client-server platform built for field-service teams (primarily office and household cleaning staff) executing checklists on customers' premises. It connects four user roles—**Employees**, **Customers**, **Operation Leads**, and **Sys Admins**—around a central server and PostgreSQL database.

### Strategic Roadmap Context
1. **Release 1.0 (This Specification):** Standalone, reliable, multilingual checklist execution on an on-premises Linux mini PC with live peer sync, customer progress visibility, optional customer sign-off, exception photos, time tracking, and read-only master-data sync from the existing `HEMS_Econ` SQL Server database.
2. **Release 1.1 / V2 Expansion:** Rolling cadence checklist rules (every 2nd/3rd visit), GPS-enhanced time tracking, offline-first field execution, RTL language support, `rclone` encrypted cloud backups, and multi-tenant SaaS operation.
3. **Long-Term ERP Consolidation:** Replace the legacy MS Access frontend (`HEMS_Econ`) with modern **Scheduling, Invoicing, and Payroll/Salary** modules sharing the **same PostgreSQL instance** and Core Master Data tables—eliminating data duplication and unplugging the read-only SQL Server sync.

---

## 2. User Roles & Access Surfaces

| Role | Primary Goals | Clients in V1 | Visibility & Scope |
|---|---|---|---|
| **Employee** (Cleaning Staff) | View today's assigned jobs, track start/stop time, check off items in their own language, add notes and exception photos, see peer updates live | Unified Mobile App (**Android & iOS**, BYOD) + **Web** | Only jobs assigned to them (least privilege) |
| **Customer** | Monitor live progress of cleaning jobs at their site(s), view translated exception notes/photos, and sign off when enabled | Unified Mobile App (**Android & iOS**) + **Web** | Only their own customer account & sites |
| **Operation Lead (O-L)** | Manage job-type templates & site overrides, onboard users (oral OTP), dispatch/assign crews (1–N employees), monitor live jobs, act on customer inactivity warnings, trigger master-data sync | Unified Mobile App (**Android & iOS**) + **Web** | Full operational scope within their tenant |
| **Sys Admin** | System configuration, tenant/user provisioning, migrations, health/diagnostics, LLM & sync configuration, retention jobs, backups (post-1.0) | **CLI** + **Web** | Technical & administrative scope |

---

## 3. Core End-to-End Workflows

### 3.1 Job & Checklist Lifecycle

```mermaid
flowchart LR
    HEMS["HEMS_Econ Sync (Read-Only)"] --> Core["Core Master Data (Customers, Sites, Employees, Job Types)"]
    OL["Operation Lead"] --> Tpl["Job-Type Templates (1 language per item)"]
    OL --> Ovr["Site Overrides (Add / Subtract Items)"]
    Core --> Dispatch["Schedule & Assign Job (1..N Employees)"]
    Tpl --> JIT["JIT Checklist Generator"]
    Ovr --> JIT
    Dispatch --> JIT
    JIT --> LLM["LLM Translation + PG Cache (Per-Viewer Language)"]
    LLM --> Exec["On-Site Execution (Checkboxes, Notes, Exception Photos, Start/Stop)"]
    Exec --> Peer["Real-Time Peer Push (SSE)"]
    Exec --> Track["O-L & Customer Live Tracking (15-30s Refresh + Timestamp)"]
    Track --> SignOff{"Customer Sign-Off Enabled?"}
    SignOff -- Yes --> CustSign["Customer Signs Off on Own Device"]
    SignOff -- No --> Done["Job Completed (Immutable Snapshot)"]
    CustSign --> Done
```

### 3.2 Job Session State Machine

```mermaid
stateDiagram-v2
    [*] --> scheduled : O-L creates & assigns job
    scheduled --> in_progress : Employee starts job / first action
    in_progress --> awaiting_signoff : Crew finishes (requires_signoff = true)
    in_progress --> completed : Crew finishes (requires_signoff = false)
    awaiting_signoff --> completed : Customer signs off on own device
    scheduled --> cancelled : O-L cancels job
    in_progress --> cancelled : O-L cancels job
    completed --> [*]
    cancelled --> [*]
```

### 3.3 Customer Inactivity & Data Retention State Machine

```mermaid
stateDiagram-v2
    [*] --> active : Created or synced from HEMS_Econ
    active --> inactivity_warned : 23 months with no job session (Notify O-L)
    inactivity_warned --> active : New job session or O-L reactivates
    inactivity_warned --> inactive : 24 months with no job session (Auto-inactivate)
    active --> inactive : O-L manually deactivates
    inactive --> active : O-L reactivates customer
    inactive --> purged : 2 years after inactivation (Purge/anonymize data)
    purged --> [*]
```

---

## 4. Functional Requirements (V1.0)

### FR-1: Identity, Oral OTP Onboarding & Authentication
- **FR-1.1:** Onboarding is invite-only, initiated by the Operation Lead (or Sys Admin).
- **FR-1.2:** Creating or re-inviting a user assigns a `username` and generates a single-use, time-limited **8-character ambiguity-free OTP** (alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` — excluding `0/O/1/I`) intended to be communicated **orally** (no SMS or email gateway required in V1).
- **FR-1.3:** The user activates their account using `username + OTP`, sets their credentials, and receives authenticated session tokens.
- **FR-1.4:** Mobile clients store credentials/tokens using **OS standard secure storage** (iOS Keychain / Android Keystore).
- **FR-1.5:** Every protected API and real-time stream endpoint MUST fail closed (`401 Unauthorized` / `403 Forbidden`) with strict tenant and role enforcement.
- **FR-1.6:** **Multi-Role Users & Role Selector UI:** A single user account can hold **1..N roles** (`users.roles`: any non-empty subset of `employee`, `customer`, `ops_lead`, `sys_admin`), with `role` derived by priority (`sys_admin > ops_lead > employee > customer`). Web and Mobile user-invitation and user-management screens provide a multi-select **Role Selector** widget (plus a conditional Customer assignment selector when `customer` is selected) and allow editing existing users' roles via `PATCH /api/v1/users/:userId/roles` (only a `sys_admin` can grant or revoke `sys_admin`). Users with multiple roles can switch active workspaces in both Web and Mobile without re-logging in; when a user holds both `employee` and `customer`, job listings merge assigned crew jobs and customer-site jobs cleanly.

### FR-2: Master Data (`Customer -> Site`) & `HEMS_Econ` Sync
- **FR-2.1:** A **Customer** can have **1..N Sites** (`Customer -> Site`), each with its own address and checklist customizations.
- **FR-2.2:** Both **Customers** and **Employees** store and display explicit **`given_name`** and **`family_name`** (alongside display/company name fallback for business customers).
- **FR-2.3:** Each **Customer** has an optional **`default_job_type_id`** and **`base_template_id`** (auto-populated from the default job type's default template when created, and overridable per Customer, per Site, or on a per-job basis when dispatching).
- **FR-2.4:** Support read-only, idempotent master-data synchronization from SQL Server `HEMS_Econ` (`dbo.Jobs` → job types tagged with `source_language = 'sv'`, `dbo.Customers` → customers with given/family names + default site, `dbo.Employees` → employee records with given/family names) keyed by `(external_source, external_id)`.
- **FR-2.5:** Sync MUST strictly exclude sensitive PII, payroll, bank, and pricing fields (`PersonalNumber`, `SalaryPerHour`, `Bank`, `Account`, `PriceLow`, `PriceHigh`, etc.) and MUST NOT import schedules (schedules remain owned by PostgreSQL).
- **FR-2.6:** Sync never hard-deletes PostgreSQL records and logs every run (including `--dry-run` mode) to an audit table.

### FR-3: Checklist Templates, Multi-Job-Type Links, Base Checklists & LLM Import
- **FR-3.1:** Operation Leads manage standardized **Checklist Templates** (`checklist_templates`), each associable with **0..N Job Types** (`template_job_types`), with at most one template marked `is_default = true` per job type.
- **FR-3.2:** Each template item, each custom site-override item, and each **Job Type** is authored in **one language** and explicitly tagged with its `source_language` (typically `sv`, occasionally `es`, rarely `en`). Items and site-add overrides may also carry an optional **`section_name`** (room/area heading) preserved through JIT snapshots and translated via `checklist_section`.
- **FR-3.3:** A **Customer** receives a default **`base_template_id`** from their `default_job_type_id`'s default template, can switch **`base_template_id`** to any template (at customer or site level), and each **Site** customizes that base template by **adding**, **editing**, or **removing (subtracting)** items with live resolved checklist preview (`GET /api/v1/sites/:siteId/resolved-checklist`).
- **FR-3.4:** **Template Import (Canonical JSON + Operation Lead Document LLM Import):** Support importing templates via **Canonical JSON** (`version: 1`) AND uploading **PDF, Word (`.docx`), OpenDocument (`.odp`/`.odt`), Excel (`.xlsx`/`.xls`/`.csv`/`.ods`), or plain text** in the **Operation Lead Web UI** (`POST /api/v1/templates/parse-document` → editable review/preview → `POST /api/v1/templates/import`) or via CLI (`import-template` with `--dry-run`, `--job-type-codes`, `--create-new`).
- **FR-3.5:** Data model leaves clean optional fields for V1.1 rolling cadence rules (`cadence_interval`, `cadence_offset`) without complicating V1 UI.

### FR-4: Just-In-Time (JIT) Session Generation & Shift Pre-Fetch
- **FR-4.1:** Checklists are generated just-in-time from the resolved `Base Template + Site Overrides` for each job session and stored as an **immutable snapshot** so later template or override edits never alter historical sessions.
- **FR-4.2:** Because an employee may have multiple jobs in a single day, opening the mobile app pre-generates/fetches **all of the employee's assigned jobs for the day**, refreshing on demand if definitions change prior to job start.

### FR-5: Multi-Employee Execution, Notes & Exception Photos
- **FR-5.1:** Multiple employees (typically 1–3, supporting 1..N) can be assigned to and work concurrently on the same job checklist.
- **FR-5.2:** V1 item interactions:
  - **Checkbox completion:** Any assigned employee may complete or uncomplete any item at will in V1; every state transition records `actor_user_id` and `timestamp` in an append-only audit log (enabling stricter ownership rules in future releases).
  - **Notes:** Append-only free-text notes attachable to an item (or job), tagged with author and `source_language`.
  - **Exception Photos:** Append-only compressed **JPEG** photos uploaded over cellular or Wi-Fi. Once uploaded, employees **cannot withdraw/delete** photos.
- **FR-5.3:** **BYOD Photo Hygiene:** Captured photos remain strictly sandboxed inside private app storage (never written to the device's personal gallery) and are automatically purged locally after **2 days**, **only if server-confirmed synced** (unsynced uploads show a visible warning and are never silently purged).
- **FR-5.4:** **Real-Time Peer Sync:** Checkbox changes, notes, and photos are pushed immediately to peer employees working the same active job session.

### FR-6: Time Tracking (GPS-Ready Interface)
- **FR-6.1:** Assigned employees can record **Start** and **Stop** time entries per job session.
- **FR-6.2:** Time tracking is isolated behind a `TimeTrackingProvider` / `ClockEvent` interface with an optional extensible metadata payload (e.g., future GPS coordinates, accuracy, geofence status) so location verification can be added later without breaking API or schema contracts.

### FR-7: Live Tracking & Optional Customer Sign-Off
- **FR-7.1:** Operation Leads and Customers view live job progress with automatic **15–30 second refresh** plus a **manual refresh** action and a **visible "Last refreshed" timestamp**.
- **FR-7.2:** **Optional Customer Sign-Off:** Configured per customer/site (and overridable per job) by the Operation Lead. The sign-off UI is **only rendered when enabled**, and sign-off is performed on the **customer's own device** (mobile or web).

### FR-8: Localization & Dynamic LLM Translation
- **FR-8.1:** **Static App UI:** Authored in **English (`en`)**; V1 ships with **English (`en`), Swedish (`sv`), and Spanish (`es`)** (LTR only in V1). UI translation files can be generated/updated via the same configurable LLM pipeline.
- **FR-8.2:** **User Language Selection:** Each user selects their preferred display language, defaulting to their device/browser display language.
- **FR-8.3:** **Dynamic Checklist, Section & Job-Type Translation:** Because checklist items, optional **`section_name`** headings, and **Job Types** carry `source_language` tags, a single checklist may contain mixed source languages and job-type names, section headings (`checklist_section`), and checklist items are translated via the LLM + PostgreSQL cache into each viewer's language.
- **FR-8.4:** **Note Translation:** Free-text employee notes are LLM-translated on demand (and cached) into the viewer's language, with a **"Show original"** toggle.
- **FR-8.5:** **Configurable Primary + Fallback LLM & Cache:** Uses a configurable primary OpenAI-compatible HTTP endpoint (starting with on-prem `llama.cpp` serving `Qwen4-A35B`) with an optional automatic fallback OpenAI-compatible endpoint (e.g., OpenRouter `qwen/qwen4-35b-a3b` when the local server is busy or unreachable) across all translation, template-import, CLI, and UI-localization clients, backed by a PostgreSQL translation cache keyed by `(source_language, target_language, content_hash, context_type)`.
- **FR-8.6:** **Graceful Degradation:** If no cached translation exists and the LLM endpoint is unavailable or times out, the system displays the original untranslated text with a subtle indicator and never blocks fieldwork. Manual translation overrides are deferred past V1.0.

### FR-9: Customer Lifecycle & Data Retention
- **FR-9.1:** A customer with no job sessions for **23 months** triggers a notification to the Operation Lead (1 month prior to inactivation).
- **FR-9.2:** A customer with no job sessions for **24 months (2 years)** is automatically transitioned to `inactive`.
- **FR-9.3:** Customer data (jobs, checklists, notes, photos) is retained for the entire active lifetime plus **2 years after inactivation**, after which scheduled retention jobs purge/anonymize expired records.

### FR-10: Sys Admin CLI, Configuration & Web Administration
- **FR-10.1:** Sys Admin has both a **CLI** (`checklist-admin`) and a **Web** admin interface, documented in `/docs/sysadmin-guide.md`.
- **FR-10.2:** CLI uses operator-friendly **employee** terminology (`list-employees`, `invite-employee`, `deactivate-employee`) alongside full multi-role user administration (`list-users`, `invite-user` accepting comma-separated roles, `set-user-roles <userId> <roles>`, `deactivate-user`), plus `health`, `activate`, `login`, `list-customers` (showing given & family name + default job type), `list-job-types` (translated), `sync-hems [--dry-run]`, `run-retention [--dry-run]`, and `import-template` (canonical JSON or `.pdf`/`.docx`/`.odp`/`.odt`/`.xlsx`/`.csv`/`.txt` via LLM, supporting `--job-type-codes` and `--create-new`).
- **FR-10.3:** CLI provides dedicated configuration & connectivity-test commands for the **main PostgreSQL database** (`config db`) and the **LLM target** (`config llm`), plus local DB lifecycle commands (`migrate`, `bootstrap-admin`).

---

## 5. Non-Functional Requirements & Dimensioning

| Dimension | V1 Baseline (On-Prem Mini PC) | Future Horizon (Multi-Tenant SaaS) |
|---|---|---|
| **Active Employees** | 5–10 (BYOD Android/iOS) | 100s–1,000s across tenants |
| **Active Customers / Sites** | ~50 customers (1..N sites each) | 1,000s across tenants |
| **Job Volume** | 3–10 jobs/day, 15–30 items/job | 100s–1,000s jobs/day |
| **Photo Volume** | Exception-only (compressed JPEGs) | High volume → S3/R2 object storage |
| **Target Hardware** | Modest dedicated Linux mini PC (Fedora/Linux), fiber internet, dynamic public IP | Cloud VMs / containers + managed PostgreSQL |
| **Connectivity Mode** | Online-only in V1 (idempotent mutations) | Offline-first SQLite queue in V2 |
| **Operating Hours / Availability** | High availability **06:00–20:00**; overnight maintenance window **20:00–06:00** | 24/7 with rolling deploys |
| **Live Update Latency** | Immediate push to peer employees (SSE); 15–30s refresh + manual refresh for O-L & Customer | Horizontal pub/sub adapter (Redis/PG LISTEN) |
| **Security & Privacy** | TLS everywhere (DDNS + Caddy Let's Encrypt), fail-closed RBAC, OS Keychain/Keystore, sandboxed BYOD photos, `tenant_id` scoping; full GDPR suite deferred past V1 | PostgreSQL RLS, SSO/OIDC, immediate token revocation, full GDPR export/erasure |
| **UI Look & Feel** | Platform-native iOS/Android UX via React Native (Expo); isolated design system (`packages/ui-design`) | White-label theming per SaaS tenant |

---

## 6. Release Scope Matrix (V1.0 vs. Planned Expansion)

| Capability | V1.0 (In Scope) | V1.1 / V2 / Future ERP (Designed For) |
|---|---|---|
| Unified Mobile App (Employee, Customer, O-L) — Android & iOS | Yes | Enhanced offline execution & push notifications |
| Web App for all 4 roles + Sys Admin CLI | Yes | Expanded reporting & billing dashboards |
| `Customer -> Site` (1:N) + simple add/subtract overrides | Yes | Rolling cadence rules (`every Nth visit`) + JIT preview |
| Per-item `source_language` + LLM translation cache + note translation | Yes | Manual translation pinning/overrides, RTL (`ar`/`he`), >3 languages |
| Oral OTP activation + OS Keychain/Keystore | Yes | OIDC/SSO, passkeys, immediate push token revocation |
| Exception compressed JPEGs + 2-day local confirmed-sync purge | Yes | Richer photo annotations, S3/R2 cloud storage |
| Start/Stop time tracking behind `TimeTrackingProvider` | Yes | GPS check-in/geofencing via provider metadata |
| Read-only `HEMS_Econ` SQL Server sync (`packages/hems-sync`) | Yes | Replace MS Access with native Schedule/Invoice/Salary modules in same PG |
| Auto-inactivation (23m warning → 24m inactive → +2y purge) | Yes | Full GDPR DSAR export & legal hold controls |
| Automated `rclone` encrypted cloud backups | Post-1.0 | Automated nightly `pg_dump` + media `rclone` sync & restore tests |
