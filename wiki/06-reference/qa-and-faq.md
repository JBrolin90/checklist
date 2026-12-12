---
title: Questions & Answers (FAQ)
pillar: reference
status: active
updated: 2026-12-12
sources:
  - Prompt1.md
  - docs/PRD.md
  - docs/ARCHITECTURE.md
  - docs/sysadmin-guide.md
related:
  - glossary.md
  - ../01-overview/vision-and-roadmap.md
  - ../04-deployments/android-deployment.md
---

# Questions & Answers (FAQ)

## Product & Workflows

**Q: Why is there one unified mobile app instead of separate apps for Employees, Customers, and Operation Leads?**  
A: Maintaining one React Native (Expo) app (`com.checklist.field`) eliminates duplicated builds and store submissions. Upon login, `resolveAvailableScreens(user.roles)` enables every workspace matching the user's roles, and a header switcher bar lets multi-role users switch between Operation Lead, Employee, and Customer views cleanly.

**Q: Can a single user account hold multiple roles (e.g. `ops_lead` + `employee`)?**  
A: Yes. Both Web and Mobile use the multi-select `RoleSelector` widget when inviting users or editing existing users (`Edit Roles`), and `checklist-admin` accepts comma-separated roles (`ops_lead,employee`) on `invite-user` and `set-user-roles`. Non-`sys_admin` callers cannot grant or revoke `sys_admin`.

**Q: Can multiple cleaning employees work on the same job at the same time?**  
A: Yes. Operation Leads assign 1..N employees to a job. Checkboxes, notes, and photos are synced in real time between peer devices via SSE (`GET /api/v1/jobs/:jobId/events`). In V1, any assigned employee can complete or uncomplete any item, and every transition is recorded in `job_item_events`.

**Q: Can an employee delete an exception photo after uploading it?**  
A: No. Photos and notes are append-only in V1 (`apps/api/src/modules/media/routes.ts` intentionally omits any delete route). Only the automated +2-year post-inactivation retention purge removes stored photos.

**Q: How does Customer Sign-Off work?**  
A: Operation Leads enable or disable sign-off per customer, per site, or per job (`requiresSignoff`). When disabled, the sign-off button is completely hidden. When enabled, the Customer signs off from **their own device** (Web or Mobile).

**Q: What if a customer has multiple buildings or addresses?**  
A: Master data models `Customer -> Site` (1:N). Each site has its own address, optional default job type, optional sign-off override, and site-specific checklist add/subtract overrides.

---

## Mobile App & Expo Go

**Q: Why didn't typing `https://sincera.casacam.net` into Expo Go work like a real app?**  
A: Expo Go is a developer-only preview shell that expects a local Metro bundler (`npm run dev:mobile`), not a production web server. End users never install Expo Go—they install the standalone **Checklist Field** app (`com.checklist.field`), which already has `https://sincera.casacam.net` baked in.

**Q: Why use native React Native (Expo) instead of a PWA?**  
A: Employees use personal BYOD phones and need OS Keychain/Keystore credential persistence (`expo-secure-store`), private camera capture without saving to personal photo galleries (`expo-file-system`), and reliable 48-hour confirmed-sync local photo purging—especially on iOS where Safari PWA storage is restricted.

---

## Localization & LLM

**Q: What happens if `llama.cpp` (`Qwen4-35B`) is busy or offline during a shift?**  
A: Fieldwork never stops. Cached translations are served from PostgreSQL (`translation_cache`), and any uncached cache misses fall back gracefully to the original `sourceText` with a subtle untranslated indicator (`translated: false`).

**Q: Can we switch from local `llama.cpp` to a cloud LLM API later without code changes?**  
A: Yes. Run `npm run cli -- config llm --base-url ... --model ... --api-key ... --test` (or update `/etc/checklist/api.env`) and restart `checklist-api`.

**Q: How do we import legacy checklists stored in PDF or Excel?**  
A: Run `npm run cli -- import-template <file.pdf|file.xlsx> --dry-run --out canonical.json`. The `@checklist/template-import` module extracts text/rows locally and uses the configured LLM to produce a validated `version: 1` Canonical JSON file you can review before importing.

---

## Master Data, `HEMS_Econ` & Future ERP

**Q: Does syncing `HEMS_Econ` import salaries, personal numbers (personnummer), or schedules?**  
A: Never. `packages/hems-sync` uses an explicit non-PII SQL column whitelist (`EXCLUDED_SENSITIVE_COLUMNS` excludes `PersonalNumber`, `SalaryPerHour`, `Bank`, `Account`, `PriceLow`, `PriceHigh`, etc.), and schedules remain 100% owned by PostgreSQL.

**Q: How does this fit replacing the legacy MS Access app later?**  
A: PostgreSQL tables are separated into **Core Master Data** (`tenants`, `customers`, `sites`, `users`, `job_types`) and **Checklist Domain** tables. Future Scheduling, Invoicing, and Salary modules can plug directly into Core Master Data in the same PostgreSQL instance and retire `@checklist/hems-sync`.

---

## Hosting, Security & Backups

**Q: How are employees' personal phones kept clean of customer photos?**  
A: Photos are compressed inside private app storage (`checklist_photos/`), never written to the camera roll, and auto-purged locally after 48 hours **only once server-confirmed synced**.

**Q: Why isn't `rclone` encrypted backup enabled yet?**  
A: Per V1 scope, `rclone` encrypted cloud backups are scheduled immediately post-1.0 during the `20:00–06:00` maintenance window (see [deploy/README.md](../../deploy/README.md)).
