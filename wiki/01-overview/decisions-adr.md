---
title: Architecture Decision Records (ADRs)
pillar: overview
status: active
updated: 2026-12-12
sources:
  - docs/PRD.md
  - docs/ARCHITECTURE.md
related:
  - vision-and-roadmap.md
  - ../02-development/codebase-and-packages.md
---

# Architecture Decision Records (ADR-001 — ADR-013)

| ID | Decision | Rationale & Guardrail |
|---|---|---|
| **ADR-001** | **Modular Monolith + Extractable `packages/*`** | Single low-overhead API process for the mini PC, while `db`, `llm`, `storage`, `time-tracking`, `ui-design`, `hems-sync`, and `template-import` remain self-contained packages with zero `apps/*` imports. |
| **ADR-002** | **100% TypeScript Across Server, Web, Mobile & CLI** | Shared Zod contracts, types, and i18n keys in `@checklist/shared` eliminate contract drift between backend and all clients. |
| **ADR-003** | **~200-Line Target / `< 300`-Line Hard Ceiling** | Enforced via ESLint `max-lines: 299` and `scripts/check-file-lines.mjs` so AI agents and humans keep modules small, readable, and SRP-compliant. |
| **ADR-004** | **Fail-Closed Auth by Default** | Global `requireAuth` preHandler on `/api/v1/*` (except explicit public auth/health endpoints) + central `requireRole` and `assertJobAccess` ownership checks. |
| **ADR-005** | **Oral 8-Char OTP + OS Keychain/Keystore** | Eliminates SMS/email gateway dependencies in V1; ambiguity-free OTP activates `username + password`, and mobile stores tokens in `expo-secure-store`. |
| **ADR-006** | **`Customer -> Site` (1:N) + Default Job Type** | Supports multi-premise customers, site-level add/subtract overrides, and `default_job_type_id` on customers/sites (overridable per job assignment). |
| **ADR-007** | **Per-Item & Job-Type `source_language` + PG Hash Cache** | Allows mixed-language (`sv`/`es`/`en`) checklists translated dynamically at shift generation via configurable OpenAI-compatible LLM (`Qwen4-35B` or cloud) with graceful fallback. |
| **ADR-008** | **SSE Peer Push vs. 15–30s Tracking Refresh** | Employees on the same job receive instant SSE updates (`flush_interval -1` in Caddy); O-L & Customer dashboards poll every ~20s with manual refresh and a visible timestamp. |
| **ADR-009** | **Isolated `@checklist/ui-design` Package** | Decouples visual tokens, WCAG AA status badges, Web CSS variables, and iOS/Android platform metrics from app logic (`token-discipline.test.ts` forbids hardcoded hex literals in clients). |
| **ADR-010** | **Native Linux `systemd` + Caddy Auto-TLS (DDNS)** | Zero container overhead on the Celeron mini PC; Caddy handles Let's Encrypt certificates and HTTP/2+HTTP/3 automatically for `sincera.casacam.net`. |
| **ADR-011** | **Expo SDK 58 CNG Standalone Builds** | Single React Native codebase produces genuine native iOS & Android apps (`com.checklist.field`) without Expo Go in production; `@checklist/shared/otp` isolates Node `crypto` away from Metro. |
| **ADR-012** | **Shared Core Master Data for Future ERP** | `HEMS_Econ` sync (`@checklist/hems-sync`) populates `tenants`, `customers`, `sites`, `users`, and `job_types` idempotently while excluding PII/payroll, preparing PostgreSQL to host future Scheduling, Invoicing, and Salary modules. |
| **ADR-013** | **Multi-Role RBAC (`users.roles TEXT[]`) & `AGENTS.md` Living-Doc Mandate** | Stores `roles TEXT[]` (with `resolvePrimaryRole` fallback `sys_admin > ops_lead > employee > customer`), exposes `RoleSelector` chips + workspace switchers on Web & Mobile and `PATCH /api/v1/users/:userId/roles` with `sys_admin` grant/revoke protection; root `AGENTS.md` auto-enforces keeping `docs/` and `wiki/` in sync on every change. |
| **ADR-014** | **Native iOS 27 SwiftUI + Liquid Glass Client (`apps/ios`)** | Builds a dedicated zero-dependency Swift 6 / SwiftUI app targeting **iOS 27 (SDK 27)** with native Liquid Glass chrome (`GlassEffectContainer`, `.glassEffect`, `.buttonStyle(.glass)`, `.tabBarMinimizeBehavior(.onScrollDown)`), Keychain-only token storage, `URLSession.bytes` SSE, and `AVFoundation` sandboxed photo capture—while keeping `@checklist/ui-design` and `@checklist/shared` as the single source of truth via `npm run ios:sync`. |
