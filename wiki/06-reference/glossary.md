---
title: Project Glossary
pillar: reference
status: active
updated: 2026-12-16
sources:
  - docs/PRD.md
  - docs/ARCHITECTURE.md
related:
  - qa-and-faq.md
  - ../index.md
---

# Project Glossary

| Term | Definition |
|---|---|
| **BYOD** | Bring Your Own Device — employees install Checklist Field on personal iOS/Android phones; photos stay sandboxed inside private app storage. |
| **Canonical Template JSON** | The versioned (`version: 1`) Zod-validated JSON interchange format used by `@checklist/template-import` and `POST /api/v1/templates/import`. |
| **CNG (Continuous Native Generation)** | Expo's workflow (`expo prebuild`) where `apps/mobile/android/` and `ios/` are generated deterministically from `app.json` + plugins and kept out of Git. |
| **Core Master Data** | `tenants`, `customers`, `sites`, `users`, and `job_types` in PostgreSQL—designed as the shared foundation for future Scheduling/Invoicing/Salary modules. |
| **Dynu DDNS** | Dynamic DNS updater keeping `sincera.casacam.net` pointed at the mini PC's dynamic fiber public IP address. |
| **Fail-Closed Auth** | Security policy where every non-public API/SSE endpoint rejects missing or invalid credentials (`401`/`403`) with zero fallback to default tenants or query parameters. |
| **Graceful Degradation** | Serving untranslated `sourceText` with `translated: false` whenever no cache hit exists and the LLM endpoint is unreachable/slow, ensuring fieldwork never blocks. |
| **`HEMS_Econ`** | Legacy SQL Server database backing the MS Access system; production copy migrated from `192.168.2.217` into SQL Server 2022 Express on `sincera-mini` (`127.0.0.1:1433` for API, `192.168.2.20:1433` LAN-only; dev copy remains on `192.168.2.9:1433`), pulled read-only (excluding PII/payroll/schedules) via `@checklist/hems-sync`. |
| **JIT Snapshot** | Just-In-Time generation of `job_checklist_items` from `Base Template + Site Overrides` at job/shift load time, frozen so future template edits never mutate historical jobs. |
| **OKF** | Open Knowledge Framework — structured documentation taxonomy (`01-overview`..`06-reference`, YAML frontmatter, Q&A, glossary) combined here with Karpathy's LLM-Wiki (`index.md`, `SCHEMA.md`, `log.md`). |
| **Oral OTP** | Single-use 8-character activation code (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, no `0/O/1/I`) issued by O-L/Sys Admin and read verbally to onboard users without an SMS/email gateway. |
| **Retention Lifecycle** | Automated customer aging: `active` → `inactivity_warned` (23 months, notifies O-L) → `inactive` (24 months) → `purged` (+2 years post-inactivation, deletes jobs & photos). |
| **`sincera-mini`** | Dedicated Fedora 45 Linux mini PC (`192.168.2.20`, `https://sincera.casacam.net`) hosting production PostgreSQL 18, SQL Server 2022 Express (Podman Quadlet), `checklist-api`, and Caddy. |
| **SSE (Server-Sent Events)** | Unidirectional HTTP event stream (`/api/v1/jobs/:jobId/events`) pushing live peer updates to assigned crew devices; uses `flush_interval -1` in Caddy. |
