---
title: Operation Lead Guide (Templates, Overrides & Dispatch)
pillar: usage
status: active
updated: 2026-12-16
sources:
  - docs/PRD.md
  - apps/web/src/views/OpsLeadView.tsx
  - apps/mobile/src/screens/OpsLeadScreen.tsx
related:
  - employee-guide.md
  - customer-guide.md
  - sysadmin-and-cli.md
---

# Operation Lead Guide

Operation Leads own day-to-day business operations via the Web app (`https://sincera.casacam.net`) and Mobile quick-monitor view.

---

## 1. Master Data (`Customer -> Site` & Default Job Type)
- **Customers & Multiple Sites (1:N):** Each customer can have multiple premises (`sites`), each with its own address, sign-off override, and checklist customizations.
- **Given & Family Names:** Individual customers and employees store explicit `givenName` and `familyName` (alongside company/display names).
- **Default Job Type:** Assign a `defaultJobTypeId` on a customer (and optionally override on a specific site). When dispatching a job, `jobTypeId` defaults automatically to `site.defaultJobTypeId ?? customer.defaultJobTypeId`, and can still be changed per assignment.
- **`HEMS_Econ` Sync:** Trigger read-only master-data sync anytime from the Operation Lead Notifications/Sync panel (`POST /api/v1/sync/hems`).

---

## 2. Structured Catalog, Layered Templates, Site Rooms & Pricing
- **Catalog Tab (Room Blocks & Add-Ons):** Manage reusable **Room/Zone Blocks** (`room_blocks`, `room_block_items` with default frequency, estimated minutes, instructions, and prerequisites) and **Add-On Packages** (`checklist_addons`, e.g., *Ugn invändigt*, *Kyl/Frys*, *Byte av sängkläder*). Sys Admins can seed the Swedish standard cleaning catalog via one click or `checklist-admin seed-catalog`.
- **Layered Templates & Multi-Job-Type Links:** Templates can extend a parent template (`parent_template_id`, e.g., *Storstädning* extending *Hemstädning Standard*), attach reusable Room Blocks, associate with **0..N Job Types** (`PUT /api/v1/templates/:templateId/job-types`), or import from PDF/DOCX/ODF/Excel via LLM (`POST /api/v1/templates/parse-document`).
- **Site Room Layout, Profile & Pricing Preview:** Configure each site's `area_sqm`, `is_rut_eligible`, custom hourly/m² rates, travel/material fees, and real room multiplicity (`SiteRoomsEditor`, e.g., `Stora Badrummet` + `Gäst-WC`), apply `add`/`subtract`/`modify` item overrides, and preview resolved tasks + estimated duration + RUT/VAT price breakdown by Visit # (`GET /api/v1/sites/:siteId/resolved-checklist`).
- **Per-Item Languages & Full Guidance Translation:** Every item, room heading, operational instruction, customer prerequisite, and add-on name translates into each viewer's language via `@checklist/llm` + `translation_cache`.

---

## 3. Dispatch, Oral OTP Invites & Retention Warnings
- **Dispatch & Crew Assignment:** Schedule a job for a site, optionally override the job type and `requiresSignoff`, and assign **1..N employees**. Checklists are snapshotted just-in-time so later template edits never alter historical sessions.
- **Multi-Role User Onboarding & Editing:** Invite users (`username`, `givenName`, `familyName`, multi-select `RoleSelector` chip widget for `employee`/`customer`/`ops_lead`—and `sys_admin` when logged in as Sys Admin—plus customer assignment when `customer` is selected) and read the generated **8-character OTP** orally to the user. Existing user roles can be updated inline anytime via **Edit Roles** → **Save Roles** (`PATCH /api/v1/users/:userId/roles`). Updating your own roles refreshes your active session immediately; on Web, click any assigned role pill in the top-left header to switch views (and on Mobile, tap header role pills or the workspace switcher bar whenever your roles cover multiple screens).
- **Live Monitor & Inactivity Inbox:** Monitor live jobs (20s refresh + visible timestamp) and review **23-month customer inactivity warnings** (1 month before automatic inactivation at 24 months).
