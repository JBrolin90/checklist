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

### FR-3: Structured Checklist Catalog, Layered Templates, Site Room Multiplicity & LLM Import
- **FR-3.1:** Operation Leads manage a 3-tier composable catalog:
  1. **Reusable Room/Zone Blocks (`room_blocks`, `room_block_items`) & Add-On Packages (`checklist_addons`, `addon_items`, `addon_room_blocks`)** with default `frequency_type`, `estimated_minutes`, operational `instructions`, customer `prerequisites`, default SEK prices (`default_price_ore`), and optional room-block scoping (e.g., *Ugn/Kyl/Frys* scoped to *Kök*, *Byte av sängkläder* scoped to *Sovrum*, empty = whole-property/general). Both Catalog and Template entries support inline editing.
  2. **Layered Checklist Templates (`checklist_templates`, `template_blocks`, `template_job_types`):** Templates associate with **0..N Job Types** (at most one `is_default = true` per job type), attach ordered Room/Zone Blocks, optionally inherit from a parent template (`parent_template_id`, up to depth 3 — e.g., *Storstädning* or *Visningsstädning* extending *Hemstädning*), and retain direct `template_items` support.
  3. **Site Room Layout, Floors & Customizations (`site_rooms`, `site_item_overrides`, `site_addon_configs`):** Each Site configures real room instances with multiplicity, custom labels (e.g., `2× Badrum`: *Stora Badrummet*, *Gäst-WC*), canonical integer **`floor`** (`0` = ground floor / *Bottenvåning*, `1` = one flight up / *1 tr*, `-1` = basement; rendered per locale: Swedish European 0-indexed, US English 1-indexed `1st Floor`, Latin American Spanish 1-indexed `Piso 1`), site profile metrics (`area_sqm`, `occupant_count`, `pet_count`, `default_visit_frequency`, `is_rut_eligible`, rate overrides, `travel_fee_ore`, `material_fee_ore`, `first_visit_extra_minutes`), recurring add-ons, and `add` / `subtract` / `modify` item overrides (customizing frequency, minutes, text, or instructions globally or per `site_room_id`).
- **FR-3.2:** Each template item, room-block item, custom override item, add-on, and **Job Type** is authored in **one language** and tagged with `source_language` (`sv`, `es`, `en`). Room/Zone block names, categories, items, instructions, prerequisites, add-on names/descriptions/units, and job type names/descriptions translate dynamically via `translation_cache` + LLM fallback across EN/SV/ES. The Swedish standard catalog seed pre-populates curated US English (`en`) and Latin American Spanish (`es`) cache entries (`source = 'manual'`).
- **FR-3.3:** A **Customer** receives a default **`base_template_id`** from their `default_job_type_id`'s default template, can switch **`base_template_id`** per Customer or Site, and Operation Leads get a live resolved preview (`GET /api/v1/sites/:siteId/resolved-checklist?visitNumber=&scheduledDate=&addonIds=`) showing resolved rooms, items, total estimated minutes, and live RUT/VAT price breakdown.
- **FR-3.4:** **Template Import (Canonical JSON + Operation Lead Document LLM Import):** Support importing templates via **Canonical JSON** (`version: 1`, with optional `instructions`, `prerequisites`, `frequencyType`, `cadenceInterval`, `calendarUnit`, `estimatedMinutes`) AND uploading **PDF, Word (`.docx`), OpenDocument (`.odp`/`.odt`), Excel (`.xlsx`/`.xls`/`.csv`/`.ods`), or plain text** in the **Operation Lead Web UI** (`POST /api/v1/templates/parse-document` → editable review/preview → `POST /api/v1/templates/import`) or via CLI (`import-template` with `--dry-run`, `--job-type-codes`, `--create-new`).
- **FR-3.5:** **Hybrid Frequency Model & Swedish Standard Catalog Seed:** Items and add-ons support `every_visit` (*Varje gång*), `every_n_visits` (`cadence_interval` + `cadence_offset`), `calendar` (`monthly`, `quarterly`, `biannual`, `annual` tracked per site via `site_item_completions`), `as_needed` (*Vid behov*), and `addon` (*Tillägg*). Sys Admin can idempotently seed a built-in Swedish cleaning catalog (*Hemstädning*, *Storstädning*, *Flyttstädning [Mäklarsamfundet]*, *Visningsstädning*, *Kontorsstädning*, *Trappstädning*, 10 Room/Zone Blocks, and 6 Add-On Packages) via `POST /api/v1/admin/seed-catalog` or `checklist-admin seed-catalog`.
- **FR-3.6:** **Phase 7 Navigation, Reference-Based Library & LLM Item Sanitization:**
  - **Bottom-Up Library Model:** **Items → Room Types → Premise Types → Customer Site** using **Reference + Sparse Metadata Overrides** during planning/setup (`item_id` references canonical wording/translations/defaults; links & site overrides store only differing minutes, frequency, or extra notes — rare custom-text items remain allowed for one-offs) and **Immutable Copied Snapshots** at job dispatch (`job_checklist_items` + `price_snapshot`).
  - **Unified Items & Add-Ons:** Any library `Item` not already active on a customer's checklist can be booked as an add-on (no per-item `"Bookable as add-on"` toggle required). `Items` displays column headings (`ID / Code`, `Item`, `Actions`) with ultra-clean rows (`code` + translated heading + `Edit`), filters by **`In building blocks`** / **`Not in any building block`**, and shows a live **`X / Y` translation progress bar** backed by cache-first + chunked translation requests.
  - **Language-Aware Pop-Up Item Editor & Manual-Create Sanitizer Check:** Clicking `Edit` opens a modal pre-populated in the viewer's chosen language with a **read-only** list of building blocks referencing the item and a **Delete Item** action (with confirmation, soft-deactivating and unlinking from building blocks); non-source edits persist directly to `translation_cache` (`source = 'manual'`) without overwriting canonical Swedish text. Cadence is labeled **Default Cadence**. Creating a new item manually automatically runs the sanitizer check (`POST /api/v1/catalog-items/sanitize/check-single`) to flag duplicates or suggest clean atomic imperative Swedish phrasing before saving.
  - **Batched Local-LLM Item Sanitization:** Ops Lead / Sys Admin can trigger a dry-run **Sanitize Items (LLM)** preview (`POST /api/v1/catalog-items/sanitize/preview`, 2-stage batched pipeline merging split siblings across batches + deterministic exact-text/code dedupe, using direct imperative Swedish phrasing, separate disinfection items, and single `fettfilter` task), review checkboxes, and apply transactionally (`POST /api/v1/catalog-items/sanitize/apply`), reusing matching active items without `_2` bloat, remapping `room_block_item_links`, and soft-deactivating replaced items (`is_active = false`).
  - **Room Types (`Library → Room Types`):** Mirrors the Items polish — ships with a curated **27-room Swedish standard catalog** (`16` Residential including `Badrum`, `WC / Gästtoalett`, `Tvättstuga`, `Balkong`, `Inglasad balkong` → `Balkong`, `Gästrum`/`Hobbyrum`/`Hemmakontor`/`Klädkammare` → `Sovrum`, `Matplats` → `Vardagsrum`; `6` Commercial Offices including `Pentry / Fikarum` → `Kök`, `WC (Kontor)` → `WC`, `Korridor & Kapprum` → `Hall`; `5` Property/BRF rooms including `Gemensam tvättstuga` → `Tvättstuga`). Supports **single-parent inheritance with subtraction** (`room_block_item_links.is_active = false` excludes inherited items with one-click Restore), live effective `linkedItemCount` badges, `editingLanguage` manual edits, confirmation-guarded Delete, headed table (`ID / Code`, `Item`, `Default Cadence`, `Minutes (override)`, `Actions`), and searchable picker.
  - **Premise Types (`Library → Premise Types`):** Organized into two primary groups — **`Residential`** (5 Swedish layouts with explicit room quantities: `1 ROK`, `2 ROK`, `3 ROK`, `4 ROK`, `5+ ROK`) and **`Commercial`** (**`Offices`**: `Litet kontor`, `Mellanstort kontor`, `Stort kontor`, `Butik / Praktik`; **`Properties`**: `Trapphus (Litet BRF)`, `Trapphus med hiss`, `Fastighet (Fullservice)`) — composed from Room Types via a headed table (`ID / Code`, `Room Type`, `Default Qty`, `Actions`) with searchable picker; language-aware pop-up editor modal (`editingLanguage` writing manual translations to `translation_cache`) with confirmation-guarded **Delete Premise Type** (soft-deactivate). Document import is reframed as **`Extract Doc`** (retrieving information into the library rather than saving ready-made monolithic documents). Building form (`dwelling_type`: `Lägenhet`, `Radhus`, `Villa`, `Fritidshus`, `Attefallshus`) is captured separately as an optional attribute on each customer site under `Customers → Site Profile`.
  - **Job Types (`Library → Job Types`):** Ships with **12 curated Swedish Job Types** (`10` Residential, `1` Commercial, `1` Property) supporting **single-parent inheritance** (`parent_job_type_id` — e.g. `Vårstädning` inherits defaults from `Storstädning`, `Provstädning` inherits from `Hemstädning`) and **modifiable marketing aliases** (`aliases TEXT[]` — e.g. `Storstädning` carries `Vårstädning` & `Julstädning`). Rendered in a headed grid (`ID / Code`, `Job Type`, `Category`, `Pricing`, `RUT`, `Actions`) with inherited rate hints, language-aware pop-up editor modal (`editingLanguage` writing manual EN/ES edits to `translation_cache`), confirmation-guarded Delete, and **`Sanitize (LLM)`**.
  - **Sanitize (LLM) on Every Library Sub-Tab:** In addition to `Items`, **`Room Types`**, **`Premise Types`**, and **`Job Types`** each provide a **`Sanitize (LLM)`** button backed by a dedicated domain prompt (`POST /api/v1/library/sanitize/:scope/{preview,apply}`) — flagging compound rooms/inheritance opportunities, job-type-named premise templates (`1 ROK`, `2 ROK`, etc.), duplicate job types, category mismatches, and RUT eligibility errors via a dry-run checkbox modal before applying.
  - **Clean Top-Level Ops Lead Navigation (6 tabs):** `Jobs`, `Customers` (hosting the exclusive `Site Customizer`), **`Employees`** *(decoupled from login `users` so a single `user` can link to a `customer`, an `employee`, or **both** simultaneously)*, **`Library`** (4 bottom-up sub-tabs with shallow 2-column master–detail + modals: `Items` → `Room Types` → `Premise Types` [formerly Templates; category-filtered blocks & `+ Link Job Type` picker; LLM Import modal] → `Job Types` [Active/Hidden toggle, category, default pricing]), `Users`, and `Inactivity Warnings` *(with live count badge covering both customers and employees)*.
  - **Employees Directory (`Employees`):** Defaults to **Active only**, sorted by **Last Job Date** (descending). Provides filters for search (`name`/`email`/`phone`/`@user`), status (`Active only` / `All` / `Inactive`), last job recency (`Any` / `30d` / `90d` / `180d` / `Older / No jobs`), and minimum `Hours / Month`; clickable column headings (`Name`, `Status`, `Last Job`, `Hours / Mo`, `Customers`, `Account`, `Actions`) with sort direction indicators; and a pop-up **Employee Editor Modal** for editing employee details, linking a user account, and inspecting/filtering **customers the employee works for** (with last job date, visit count, and rolling 30-day hours synced read-only from `HEMS_Econ` `dbo.Schedules` and augmented by live Checklist v2 jobs).
  - **Top Header Clock & Build Metadata:** `AppShell` displays a live localized date and 24-hour clock (`HH:MM:SS`) centered at the top of the window, with the release version and build number/commit SHA directly underneath. Clicking the logged-in user's name (or **`My Details`** inside `EmployeeView`) opens **`UserProfileModal`** where employees and other users can view their username, roles, status, and work summary, and edit their own display name, given/family name, email, phone, and preferred language (synced to any linked employee record).
  - **One Account per Employee & User Deletion:** Each employee record may be linked to **at most one** user account (`409 Conflict` enforced by API and PostgreSQL partial unique index `uq_users_tenant_employee_id`). Each user account may hold **at most one** Employee connection and **at most one** Customer connection (at most one instance per role). `ops_lead` and `sys_admin` can edit users, roles, connected role instances, and passwords via the consistent **`UserEditorModal`** dialog (clean plain `username` without `@` prefix or duplicate bracketed names across lists/listboxes) and delete user accounts with inline confirmation (guarded against self-delete, deleting the last active `sys_admin`, non-admin deleting/editing `sys_admin`, and FK-protected historical job activity).
  - **Dispatch Crew, Overdue Status & Duplicate Prevention (`T7.21`):** The dispatch **Assign Crew** picker is sourced strictly from active **`employees`** records (one entry per employee, mapped to its single linked active user account; uninvited employees render as clickable dashed chips with a tooltip explaining they cannot be dispatched until connected — clicking opens **`EmployeeAccountConnectModal`** to create/invite or link an existing user account and auto-selects them once connected). `HEMS_Econ` syncs `job_types`, `customers`, default `sites`, and `employees` only (**never auto-creating `users` login accounts** — accounts are created exclusively via explicit invitation or bootstrap, while existing linked users have display/contact metadata refreshed). `POST /api/v1/jobs` rejects duplicate active jobs sharing `(siteId, jobTypeId, scheduledDate, scheduledStartTime)` with `409 Conflict` (mirrored by an inline warning in `JobsDispatchPanel`), `DELETE /api/v1/jobs/:jobId` lets `ops_lead`/`sys_admin` remove unstarted `scheduled` jobs with inline confirmation, unstarted `scheduled` jobs whose scheduled date/time is in the past display an **`Overdue`** badge in `JobsLiveMonitorCard` and `JobChecklistModal`, and schedule slot proposal uses local date/time while skipping already-elapsed times today.
  - **Customers & Premises Directories + Recurring Schedules (`Customers`, `Premises`):** Split into two dedicated top-level tabs. **`Customers`** defaults to `Active only` sorted by last visit, with type/status/schedule filters, headed sortable grid, and **`CustomerEditorModal`** (dialog title **`Customer Editor`**) with editable customer details (name, given/family name, `email`/`phone` synced from `HEMS_Econ`, type, RUT, default job/premise type, hourly & per-m² rate overrides in SEK, sign-off, status), foldable **`System Access & Invitation`** section (oral 8-char OTP invite/re-issue prefilled with customer `HEMS_Econ` email/phone, or link existing user so the customer can sign in and follow ongoing job progress), and foldable **`Connected premises`** section (listbox to connect any unconnected premise, inline **`+ Create Premise`** form, `Customize`, and `Disconnect`). **`Employees`** similarly includes **`EmployeeEditorModal`** (title **`Employee Editor`**) with foldable **`System Access & Invitation`** prefilled with employee `HEMS_Econ` email/phone so checklists/jobs can be pushed to invited employees; dual-role accounts preserve both `employee` and `customer` roles. **`Jobs`** (`JobsDispatchPanel`) ranks connected premises by **closest next scheduled occurrence first** (`computeNextScheduledDate`), auto-selects **Job Type**, **Date**, and **Start Time (`HH:MM`)** from the active schedule, **removes the manual Base Checklist selector** (automatic resolution), and proposes **Crew** from the active schedule default employee or the most recent cleaner at that site (`dispatch-hints`, surfacing a hint if the suggested cleaner lacks a user account). The **Live Monitor** defaults to **Scheduled, Ongoing & Today's Completed** (`scope=active`) with a toggle to filter by date; clicking any job row or **`View Checklist`** opens **`JobChecklistModal`** showing the resolved checklist grouped by floor/room (including modern Catalog Library `room_block_item_links` and per-room `site_room_item_overrides`), completion progress, assigned crew, pricing, notes, photos, and sign-off status. **`Premises`** lists each premise (including **`Unassigned`** premises with `customer_id = NULL`, showing only the premise name, default synced as **`Street StreetNumber, City`**, keeping address searchable) with search, customer/type/dwelling-form filters, sorting, **`+ New Premise`** modal (customer optional), and **`PremiseEditorModal`** with **foldable sections** (`CollapsibleSection`): editable **Premise & Customer** (`name`, full `address`, selectable customer or `Unassigned`, `Saved ✓`), `Site Profile & Pricing` (with immediate `Saved ✓` feedback), a clean headed **`Schedule`** table (`Job Type` | `Schedule` | `Duration` | `Employee` | `Actions`) with **`+ Add Schedule`** beneath the last row (opening the headed inline rule form with `Save`/`Cancel` and one-time/recurring contradiction guard; no empty text when schedules exist), and translated physical **`Site Room Layout`** (auto-populated from Premise Type, excluding `alla_rum`, no `Duplicate` button; clicking a room name or `Edit` opens **`SiteRoomEditorModal`** to customize room details and add/remove/restore checklist items per room via `site_room_item_overrides`).

### FR-4: Just-In-Time (JIT) Session Generation & Shift Pre-Fetch
- **FR-4.1:** Checklists are generated just-in-time (`resolveStructuredChecklist` + `calculateJobPriceEstimate`) for each job's `visit_number` and `scheduled_date`, persisting immutable `job_checklist_items` (including `room_label`, `instructions`, `prerequisites`, `frequency_type`, `estimated_minutes`), `jobs.estimated_minutes`, and `jobs.price_snapshot` so later catalog/template/rate edits never alter historical sessions.
- **FR-4.2:** Opening the mobile app pre-generates/fetches **all of the employee's assigned jobs for the day**, refreshing on demand if definitions change prior to job start.

### FR-5: Multi-Employee Execution, Collapsible Rooms, Notes & Exception Photos
- **FR-5.1:** Multiple employees (typically 1–3, supporting 1..N) can be assigned to and work concurrently on the same job checklist.
- **FR-5.2:** V1 item interactions:
  - **Collapsible Room Cards & Guidance:** Web and Mobile group checklist items into collapsible room/section cards with per-room progress (`completed/total`), room estimated minutes, subtle `Vid behov` / `Tillägg` / cadence pills, and translated operational `instructions` & customer `prerequisites`.
  - **Checkbox completion:** Any assigned employee may complete or uncomplete any item at will; every transition records `actor_user_id` and `timestamp` in `job_item_events` (and updates `site_item_completions` for `calendar` items).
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
- **FR-8.3:** **Dynamic Checklist, Section, Instruction, Prerequisite, Add-On & Job-Type Translation:** Because checklist items, room/section headings (`checklist_section`), operational instructions (`checklist_instruction`), customer prerequisites (`checklist_prerequisite`), add-on names (`addon_name`), and **Job Types** (`job_type`) carry `source_language` tags, a single checklist may contain mixed source languages and all text fields are translated via the LLM + PostgreSQL cache into each viewer's language.
- **FR-8.4:** **Note Translation:** Free-text employee notes are LLM-translated on demand (and cached) into the viewer's language, with a **"Show original"** toggle.
- **FR-8.5:** **Configurable Primary + Fallback LLM & Cache:** Uses a configurable primary OpenAI-compatible HTTP endpoint (starting with on-prem `llama.cpp` serving `Qwen4-A35B`) with an optional automatic fallback OpenAI-compatible endpoint (e.g., OpenRouter `qwen/qwen4-35b-a3b` when the local server is busy or unreachable) across all translation, template-import, CLI, and UI-localization clients, backed by a PostgreSQL translation cache keyed by `(source_language, target_language, content_hash, context_type)`.
- **FR-8.6:** **Graceful Degradation:** If no cached translation exists and the LLM endpoint is unavailable or times out, the system displays the original untranslated text with a subtle indicator and never blocks fieldwork. Manual translation overrides are deferred past V1.0.

### FR-9: Customer Lifecycle & Data Retention
- **FR-9.1:** A customer with no job sessions for **23 months** triggers a notification to the Operation Lead (1 month prior to inactivation).
- **FR-9.2:** A customer with no job sessions for **24 months (2 years)** is automatically transitioned to `inactive`.
- **FR-9.3:** Customer data (jobs, checklists, notes, photos) is retained for the entire active lifetime plus **2 years after inactivation**, after which scheduled retention jobs purge/anonymize expired records.

### FR-10: Sys Admin CLI, Configuration & Web Administration
- **FR-10.1:** Sys Admin has both a **CLI** (`checklist-admin`) and a **Web** admin interface, documented in `/docs/sysadmin-guide.md`.
- **FR-10.2:** CLI uses operator-friendly **employee** terminology (`list-employees`, `invite-employee`, `deactivate-employee`) alongside full multi-role user administration (`list-users`, `invite-user` accepting comma-separated roles, `set-user-roles <userId> <roles>`, `deactivate-user`), plus `health`, `activate`, `login`, `list-customers` (showing given & family name + default job type), `list-job-types` (translated), `seed-catalog [--dry-run]`, `list-room-blocks`, `list-addons`, `sync-hems [--dry-run]`, `run-retention [--dry-run]`, and `import-template` (canonical JSON or `.pdf`/`.docx`/`.odp`/`.odt`/`.xlsx`/`.csv`/`.txt` via LLM, supporting `--job-type-codes` and `--create-new`).
- **FR-10.3:** CLI provides dedicated configuration & connectivity-test commands for the **main PostgreSQL database** (`config db`) and the **LLM target** (`config llm`), plus local DB lifecycle commands (`migrate`, `bootstrap-admin`).
- **FR-10.4:** **System Admin Web Health, Sync Reports & `HEMS_Econ` Connection Management (`T7.25`):** System Health displays **Users** (`active/total`), **Customers** (`total/connected`), and **Employees** (`total/connected`). Running a `HEMS_Econ` **Sync** or **Dry Run** immediately displays a structured **Sync Report** modal (`SyncReportModal`) including a **grouped list of actual planned/applied changes** (`created` and `updated` records with field-level `from → to` diffs plus `unchanged` counts across Job Types, Customers, Premises, and Employees), and clicking any historical run opens its saved report. `sys_admin` can manage tenant-scoped `HEMS_Econ` SQL Server settings (**Server/Host**, **Port**, **Database**, **SQL Username**, **SQL Password** encrypted at rest with AES-256-GCM and never returned in responses, **Trust server certificate**, plus **Test Connection**). System Admin **User Management** matches the headed table layout and opens `UserEditorModal` on clicking a username or **Edit**.

### FR-11: Time Estimation, Hybrid Swedish Pricing (RUT / B2B) & Future Add-On Readiness
- **FR-11.1:** **Integer Precision & Hybrid Pricing Modes:** All prices and rates are stored in **integer öre** (`100` öre = `1 SEK`) and percentages in **basis points** (`2500` = `25%` VAT). Job Types define default `pricing_mode` (`hourly`, `per_sqm`, `fixed`), gross rate, RUT eligibility, and VAT, overridable per Customer and per Site.
- **FR-11.2:** **Two-Factor Swedish RUT (50%) vs. B2B (`exkl. moms`):**
  - Customers carry an editable classification **`customer_type`** (`private` | `company` | `null` unclassified).
  - RUT deduction applies **only when both criteria hold**: (1) the **customer** is eligible (never `company`, never `customer.is_rut_eligible = false`, never opted out via `site.is_rut_eligible = false`) **and** (2) the **job type / add-on item** is RUT-eligible. A site-level `true` override can never grant RUT to a company customer or a non-RUT item.
  - When eligible, rates are treated as **inkl. moms** (gross), 50% RUT deduction applies strictly to RUT-eligible base labor and RUT-eligible add-ons, and separate `travel_fee_ore` / `material_fee_ore` remain non-RUT per Skatteverket rules.
  - When ineligible (e.g., company customers or *Kontorsstädning*/*Trappstädning*), rates are treated as **exkl. moms**, VAT (`25%`) is added on top, and `rut_discount_ore = 0`.
- **FR-11.3:** **Occupancy & Pets Duration Factor:** Site Profiles store `occupant_count` (people living/working) and `pet_count`. Additive extra minutes (`max(0, occupant_count - baseline_occupants) * extra_minutes_per_occupant + pet_count * extra_minutes_per_pet`) are added to `estimated_minutes` and hourly estimates, using tenant defaults configurable by **Sys Admin** (`GET`/`PUT /api/v1/admin/settings/duration`, defaults: baseline `2`, `+5 min`/extra person, `+10 min`/pet).
- **FR-11.4:** **Estimated vs. Actual Time & Strict Price Privacy:** `estimated_minutes` is visible to Operation Leads, Customers, and Employees (supporting O-L estimated vs. actual tracked time comparison). **All pricing fields (`priceSnapshot`, rates, add-on prices) are strictly stripped from Employee-only responses** (`403` on `/api/v1/catalog/addons` and omitted from job DTOs).
- **FR-11.5:** **Customer Add-On Catalog Readiness:** `checklist_addons` (`customer_bookable`), `job_addons` (`status`: `requested | approved | included | declined`), and `GET /api/v1/catalog/addons` establish the contract for future self-service Customer App add-on booking without schema rework.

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
| **UI Look & Feel** | Platform-native **iOS 27 SwiftUI + Liquid Glass** (`apps/ios`) and Android UX via React Native (Expo, `apps/mobile`); isolated design system (`packages/ui-design`) synced to native tokens | White-label theming per SaaS tenant |

---

## 6. Release Scope Matrix (V1.0 vs. Planned Expansion)

| Capability | V1.0 (In Scope) | V1.1 / V2 / Future ERP (Designed For) |
|---|---|---|
| Unified Mobile App (Employee, Customer, O-L) — Android & iOS | Yes | Enhanced offline execution & push notifications |
| Web App for all 4 roles + Sys Admin CLI | Yes | Expanded reporting & billing dashboards |
| `Customer -> Site` (1:N), Room Blocks, Add-Ons, Site Room Multiplicity, Hybrid Cadence & RUT/B2B Pricing | Yes | Customer App self-service add-on booking UI |
| Per-item `source_language` + LLM translation cache + note translation | Yes | Manual translation pinning/overrides, RTL (`ar`/`he`), >3 languages |
| Oral OTP activation + OS Keychain/Keystore | Yes | OIDC/SSO, passkeys, immediate push token revocation |
| Exception compressed JPEGs + 2-day local confirmed-sync purge | Yes | Richer photo annotations, S3/R2 cloud storage |
| Start/Stop time tracking behind `TimeTrackingProvider` | Yes | GPS check-in/geofencing via provider metadata |
| Read-only `HEMS_Econ` SQL Server sync (`packages/hems-sync`) | Yes | Replace MS Access with native Schedule/Invoice/Salary modules in same PG |
| Auto-inactivation (23m warning → 24m inactive → +2y purge) | Yes | Full GDPR DSAR export & legal hold controls |
| Automated `rclone` encrypted cloud backups | Post-1.0 | Automated nightly `pg_dump` + media `rclone` sync & restore tests |
