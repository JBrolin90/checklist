---
title: Vision, Incarnation 1 Harvest & Strategic Roadmap
pillar: overview
status: active
updated: 2026-12-12
sources:
  - Prompt1.md
  - docs/PRD.md
  - docs/ARCHITECTURE.md
related:
  - decisions-adr.md
  - ../02-development/codebase-and-packages.md
  - ../06-reference/qa-and-faq.md
---

# Vision, Incarnation 1 Harvest & Strategic Roadmap

## 1. System Vision
**Checklist Management System V2** is a client-server checklist platform designed primarily for cleaning and field-service staff working on customers' premises. It unifies four roles around a central Fastify API and PostgreSQL database:

| Role | Surfaces | Core Purpose |
|---|---|---|
| **Employee** | Standalone Mobile (Android/iOS) + Web | Execute today's assigned checklists live with peers, track Start/Stop time, record notes & exception photos |
| **Customer** | Standalone Mobile (Android/iOS) + Web | Monitor live job progress (auto-refresh + timestamp), read translated notes, optionally sign off |
| **Operation Lead** | Standalone Mobile (Android/iOS) + Web | Manage customers/sites (1:N), templates/overrides, crew dispatch, oral OTP invites, inactivity alerts |
| **Sys Admin** | CLI (`checklist-admin`) + Web | Configure DB/LLM, run migrations, sync `HEMS_Econ`, import templates, monitor health & retention |

---

## 2. Clean-Slate V2 with Selective Harvest (Incarnation 1 Audit)
Before writing V2, we audited Incarnation 1 (`/home/joachim/lab/checklist`) and chose a **clean-slate rebuild in `/home/joachim/lab/prj/checklist`** while harvesting proven lab knowledge:

- **Harvested & Upgraded:**
  - Local `llama.cpp` / `Qwen4-35B-Quality` quirks (`chat_template_kwargs: { enable_thinking: false }` + `<think>` tag stripping) → extracted into `@checklist/llm`.
  - Verified read-only `HEMS_Econ` SQL Server table/column mappings (`192.168.2.9:1433`, strict exclusion of `PersonalNumber`, payroll, bank, and pricing) → extracted into `@checklist/hems-sync`.
  - Ambiguity-free 8-character oral OTP alphabet (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) + `timingSafeEqual` → isolated in `@checklist/shared/otp`.
  - Expo SDK 58 + `react-native-safe-area-context` Android edge-to-edge layout fixes.
- **Discarded & Replaced:**
  - Unauthenticated fallback routes & monolithic `index.ts` → global fail-closed `requireAuth` + modular route plugins.
  - Monolithic 300–400 line Web/Mobile `App.tsx` files → `< 300`-line discipline + isolated `@checklist/ui-design`.
  - Flat `customers.address` & pre-authored multi-locale template tables → `Customer -> Site` (1:N) + single-language `source_language` items translated dynamically via LLM + PostgreSQL cache.

---

## 3. Long-Term Unified PostgreSQL ERP Roadmap

```mermaid
flowchart TB
    subgraph V1["Release 1.0 (Current Production)"]
        Access["Legacy MS Access + HEMS_Econ SQL Server"]
        Sync["packages/hems-sync (Read-Only Pull)"]
        PGCore1["PostgreSQL: Core Master Data (customers, sites, users, job_types)"]
        Chk["Checklist Domain (templates, overrides, snapshots, notes, photos, time)"]
        Access --> Sync --> PGCore1
        Chk --> PGCore1
    end

    subgraph V11["Release 1.1 / V2 Expansion"]
        Cadence["Rolling Cadence Rules (every Nth visit)"]
        GPS["GPS TimeTrackingProvider Adapter"]
        Offline["Offline-First SQLite Queue"]
        Backups["Nightly rclone Encrypted Cloud Backups"]
    end

    subgraph ERP["Long-Term Unified ERP (MS Access Retired)"]
        PGCore2["PostgreSQL: Shared Core Master Data (Single Source of Truth)"]
        M1["Checklist Module"]
        M2["Scheduling Module"]
        M3["Invoicing Module"]
        M4["Salary / Payroll Module"]
        M1 --> PGCore2
        M2 --> PGCore2
        M3 --> PGCore2
        M4 --> PGCore2
    end

    V1 --> V11
    V11 -. Retire HEMS_Econ & Unplug hems-sync .-> ERP
```
