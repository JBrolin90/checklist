---
title: Security, Privacy & Retention Operations
pillar: operations
status: active
updated: 2026-12-16
sources:
  - apps/api/src/server.ts
  - apps/api/src/modules/auth/guard.ts
  - apps/api/src/modules/auth/tokens.ts
  - packages/hems-sync/src/mappers.ts
  - apps/mobile/src/services/photo-sandbox.ts
related:
  - localization-and-llm.md
  - troubleshooting-runbook.md
  - ../06-reference/qa-and-faq.md
---

# Security, Privacy & Retention Operations

## 1. Fail-Closed Authentication & RBAC
- **Global Guard:** `createRequireAuth` runs on every `/api/v1/*` route except explicit public auth endpoints (`/health`, `/ready`, `/openapi.json`, `/api/v1/auth/activate`, `/api/v1/auth/login`, `/api/v1/auth/refresh`).
- **Credentials & Tokens:**
  - Passwords hashed with salted `crypto.scrypt` and verified with `crypto.timingSafeEqual` (minimum 8 chars).
  - Oral 8-char OTPs hashed with SHA-256, single-use (`usedAt`), 48-hour expiry.
  - Access JWTs (HS256, 15 min) + rotating Refresh Tokens (30 days, SHA-256 hashed in `user_sessions`) + 60s single-use SSE tickets (`POST /api/v1/auth/sse-ticket`).
- **Multi-Role RBAC & Ownership Isolation:** Users hold non-empty `roles: UserRole[]` (`users.roles TEXT[]` checked via `hasRole` / `requireRole`). Non-`sys_admin` callers are blocked (`403`) from granting or revoking `sys_admin` during `POST /api/v1/auth/invite` or `PATCH /api/v1/users/:userId/roles`. Every query filters by `tenant_id`; `assertJobAccess` and `listJobsForActor` evaluate all held roles (Employees access jobs in `job_assignments`; Customers access jobs for their `customer_id`; dual-role users merge both scopes); `apps/api/src/modules/jobs/sanitizer.ts` strips `priceSnapshot` and all pricing fields for employee-only callers (`403` on `/api/v1/catalog/addons`); `pino` logs redact `password`, `newPassword`, `otp`, `authorization`, and `refreshToken`.

---

## 2. BYOD & Media Hygiene
- **Private App Sandbox:** Mobile photos live inside `FileSystem.documentDirectory + 'checklist_photos/'`—never exported to the device's personal gallery.
- **Immutability:** Employees cannot delete uploaded photos (`apps/api/src/modules/media/routes.ts` exposes `POST` upload and authorized `GET` stream only).
- **48-Hour Confirmed-Sync Purge:** Local mobile cleanup (`computePurgePlan`) deletes files older than 48 hours **only when `syncedAt !== null`**, warning the user if unsynced photos remain.

---

## 3. `HEMS_Econ` PII Exclusion & Customer Retention Lifecycle
- **Excluded Columns:** `PersonalNumber`, `SalaryPerHour`, `PayDay`, `TaxTable`, `SocialFee`, `Bank`, `Account`, `PriceLow`, `PriceHigh`, `CreditDays`, `InvoiceFolder` are never queried or stored.
- **Retention State Machine:**
  - **23 months** without a job session → Customer moves to `inactivity_warned` + Operation Lead notification created.
  - **24 months** without a job session → Customer automatically moves to `inactive`.
  - **+2 years** after inactivation → Retention job purges/anonymizes jobs, plans, and deletes stored JPEG files via `StorageProvider.delete`.
- **Future Multi-Tenant SaaS:** All tenant-owned tables already enforce `tenant_id` so PostgreSQL Row-Level Security (RLS) can be enabled without schema rewrites.
