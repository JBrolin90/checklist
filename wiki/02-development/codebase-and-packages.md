---
title: Monorepo Codebase, Extractable Packages & Agent Roles
pillar: development
status: active
updated: 2026-12-16
sources:
  - docs/ARCHITECTURE.md
  - docs/TASKS.md
  - eslint.config.mjs
  - scripts/check-file-lines.mjs
related:
  - dev-environment.md
  - testing-and-quality.md
  - ../01-overview/decisions-adr.md
---

# Monorepo Codebase, Extractable Packages & Agent Roles

## 1. Acyclic Workspace Dependency Graph

```mermaid
flowchart LR
    Shared["packages/shared"]
    UIDesign["packages/ui-design"]
    DB["packages/db"]
    LLM["packages/llm"]
    Storage["packages/storage"]
    Time["packages/time-tracking"]
    Hems["packages/hems-sync"]
    TplImp["packages/template-import"]

    API["apps/api"]
    Web["apps/web"]
    Mobile["apps/mobile"]
    iOS["apps/ios (SwiftUI)"]
    CLI["apps/cli"]

    DB --> Shared
    LLM --> Shared
    Storage --> Shared
    Time --> Shared
    UIDesign --> Shared
    Hems --> DB
    Hems --> Shared
    TplImp --> LLM

    API --> Shared
    API --> DB
    API --> LLM
    API --> Storage
    API --> Time
    API --> Hems
    API --> TplImp

    Web --> Shared
    Web --> UIDesign
    Mobile --> Shared
    Mobile --> UIDesign
    iOS -. "ios:sync" .-> Shared
    iOS -. "ios:sync" .-> UIDesign
    CLI --> Shared
    CLI --> DB
    CLI --> LLM
    CLI --> TplImp
```

**Hard Boundary Rule:** No package under `packages/*` may import from `apps/*`, and `@checklist/shared`'s root entry (`packages/shared/src/index.ts`) MUST NEVER import `node:*` built-ins (Node-only OTP helpers live at subpath `@checklist/shared/otp`).

---

## 2. Package & Application Inventory

### Extractable Packages (`packages/*`)
| Package | Path | Responsibility & Ports |
|---|---|---|
| `@checklist/shared` | `packages/shared/` | Domain DTOs, Zod schemas, pure structured JIT resolver (`structured-resolver.ts`, template layering, room multiplicity, hybrid cadences), integer-öre Swedish RUT/B2B pricing calculator (`pricing-calculator.ts`), static `en`/`sv`/`es` i18n, and `@checklist/shared/otp` |
| `@checklist/db` | `packages/db/` | Drizzle ORM schemas (`core`, `checklist`, `catalog`, `system`), migrations `0001`–`0005`, `search_path` scoping, tenant-scoped repos, and idempotent Swedish catalog seed (`seedSwedishCatalog`) |
| `@checklist/llm` | `packages/llm/` | `TranslationProvider` port, `OpenAiCompatibleTranslationProvider` (Qwen4 `<think>` stripping, batch JSON, fallback), `NoopTranslationProvider` |
| `@checklist/storage` | `packages/storage/` | `StorageProvider` port, `LocalDiskStorageProvider` (SHA-256 + path-traversal guard), `InMemoryStorageProvider` |
| `@checklist/time-tracking` | `packages/time-tracking/` | `TimeTrackingProvider` port + GPS-ready `ClockEventMetadata` + Start/Stop session guards |
| `@checklist/ui-design` | `packages/ui-design/` | Isolated tokens (colors, typography, 4px layout, touch targets >= 44pt/48dp), Web CSS vars, native iOS/Android platform themes |
| `@checklist/hems-sync` | `packages/hems-sync/` | `MasterDataSyncProvider` read-only SQL Server `HEMS_Econ` sync (`dbo.Jobs`, `dbo.Customers` + default `sites`, `dbo.Employees`) |
| `@checklist/template-import` | `packages/template-import/` | Canonical `version: 1` JSON validation + `.pdf` (`pdftotext`), `.docx`/`.odp`/`.odt` (pure-Node ZIP/XML), `.xlsx`/`.xls`/`.csv`/`.ods` (`xlsx`) → section-aware LLM converter (`parseTemplateBuffer`) |

### Applications (`apps/*`)
| App | Path | Stack |
|---|---|---|
| `@checklist/api` | `apps/api/` | Fastify 5 modular monolith, fail-closed auth, SSE hub, OpenAPI 3.1 (`/openapi.json`), `pino` redaction |
| `@checklist/web` | `apps/web/` | React 19.3 + Vite 6 SPA (Employee, Customer, Operation Lead, Sys Admin) |
| `@checklist/mobile` | `apps/mobile/` | Expo SDK 58 (React Native 0.88) Android app (`com.checklist.field`) + legacy iOS fallback |
| `ChecklistField` | `apps/ios/` | Native SwiftUI + Liquid Glass iOS 27 (SDK 27, Swift 6.0) app synced via `npm run ios:sync` |
| `@checklist/cli` | `apps/cli/` | `checklist-admin` CLI (`commander`) for local DB lifecycle & remote Admin API operations |

---

## 3. Code Quality & AI Agent Ownership

- **File Size Limit:** Every source file (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.swift`) targets **~200 lines** and is strictly capped at **299 lines** via ESLint `max-lines` ([eslint.config.mjs](../../eslint.config.mjs)) and [check-file-lines.mjs](../../scripts/check-file-lines.mjs). Zero `any` is allowed.
- **Role Separation:**
  - **Principal Architect:** `docs/*`, `wiki/*`, `packages/shared`
  - **UI Designer:** `packages/ui-design` (isolated from API/business logic)
  - **Backend / Platform Engineer:** `packages/db`, adapter packages, `apps/api`
  - **Web / Mobile / CLI & Ops Engineers:** `apps/web`, `apps/mobile`, `apps/cli`, `deploy/*`
  - **QA & Security Reviewer:** Unit/integration suites, bundle purity, fail-closed auth audits
