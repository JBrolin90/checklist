---
title: Operation Lead Guide (Templates, Overrides & Dispatch)
pillar: usage
status: active
updated: 2026-12-12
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

## 2. Templates, Per-Item Languages & Site Overrides
- **One Template per Job Type:** Create a standardized checklist template for each job type (`Job Types` themselves carry a `sourceLanguage`, typically `sv`, and translate into each viewer's language).
- **Per-Item `sourceLanguage`:** Every template item and custom site-override item is tagged with its own `sourceLanguage` (`sv`, `es`, or `en`), so mixed-language checklists work naturally.
- **Site Overrides (`add` / `subtract`):** Customize a template for a specific site by adding extra items or removing base items without altering the base template.
- **Template Import:** Existing templates in Canonical JSON (`.json`) or legacy `.pdf`/`.xlsx`/`.csv` can be imported via CLI (`import-template`) or `POST /api/v1/templates/import` (with `dryRun` preview).

---

## 3. Dispatch, Oral OTP Invites & Retention Warnings
- **Dispatch & Crew Assignment:** Schedule a job for a site, optionally override the job type and `requiresSignoff`, and assign **1..N employees**. Checklists are snapshotted just-in-time so later template edits never alter historical sessions.
- **Multi-Role User Onboarding & Editing:** Invite users (`username`, `givenName`, `familyName`, multi-select `RoleSelector` chip widget for `employee`/`customer`/`ops_lead`—and `sys_admin` when logged in as Sys Admin—plus customer assignment when `customer` is selected) and read the generated **8-character OTP** orally to the user. Existing user roles can be updated inline anytime via **Edit Roles** → **Save Roles** (`PATCH /api/v1/users/:userId/roles`). Updating your own roles refreshes your active session immediately; on Web, click any assigned role pill in the top-left header to switch views (and on Mobile, tap header role pills or the workspace switcher bar whenever your roles cover multiple screens).
- **Live Monitor & Inactivity Inbox:** Monitor live jobs (20s refresh + visible timestamp) and review **23-month customer inactivity warnings** (1 month before automatic inactivation at 24 months).
