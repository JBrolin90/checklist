---
title: Sys Admin & CLI Handbook
pillar: usage
status: active
updated: 2026-12-16
sources:
  - docs/sysadmin-guide.md
  - apps/cli/src/index.ts
related:
  - ops-lead-guide.md
  - ../04-deployments/linux-server-mini-pc.md
  - ../05-operations/troubleshooting-runbook.md
---

# Sys Admin & CLI Handbook (`checklist-admin`)

The Sys Admin operates through the **`checklist-admin` CLI** (on the server via `/usr/local/bin/checklist-admin` or remotely over HTTPS) and the **Sys Admin Web view**. For full parameter tables and step-by-step setup, see [docs/sysadmin-guide.md](../../docs/sysadmin-guide.md).

---

## Command Reference Summary

| Category | Command | Purpose |
|---|---|---|
| **Configuration** | `config db [--url] [--schema] [--test]` | Configure & test PostgreSQL (`DATABASE_URL`, `DATABASE_SCHEMA`) in `.env` (`0600`) |
| | `config llm [--base-url] [--model] [--api-key] [--timeout-ms] [--fallback-*] [--test]` | Configure & test primary and optional fallback OpenAI-compatible LLMs (`llama.cpp` / OpenRouter) |
| **Local DB** | `migrate [--schema <schema>]` | Create schema if missing and apply pending SQL migrations (`0001`, `0002`, `0003`, `0004`, ...) |
| | `bootstrap-admin [--tenant-slug] [--username] ...` | Seed initial tenant + `sys_admin` user and print an oral 8-char OTP |
| **Auth** | `activate <username> <otp> <newPassword>` | Activate account with oral OTP (min 8-char password) and save JWT |
| | `login <username> <password>` | Authenticate and store token in `~/.config/checklist-admin/token.json` |
| | `health` | Check API `/health` liveness |
| **Employees** | `list-employees` | List employees with `givenName`, `familyName`, `username`, `isActive` |
| | `invite-employee <username> <givenName> <familyName>` | Invite an employee and print their oral 8-char OTP |
| | `deactivate-employee <employeeId>` | Deactivate employee and revoke sessions |
| **Users & Data** | `list-users [--role]` / `invite-user ... [roles]` / `set-user-roles` / `deactivate-user` | Manage multi-role accounts across `employee`, `customer`, `ops_lead`, and `sys_admin` (comma-separated roles) |
| | `list-customers [--status]` | Inspect customers, names, retention status, and `defaultJobTypeId` |
| | `list-job-types [--lang <en\|sv\|es>]` | List job types translated into the requested language |
| **Sync & Import** | `sync-hems [--dry-run] [--active-window-days]` | Read-only pull from `HEMS_Econ` SQL Server |
| | `import-template <file> [--job-type-codes] [--create-new] [--dry-run] [--out <json>]` | Import Canonical JSON or convert `.pdf`/`.docx`/`.odp`/`.odt`/`.xlsx`/`.csv`/`.txt` via LLM |
| **Catalog & Seed** | `seed-catalog [--dry-run]` / `list-room-blocks` / `list-addons` | Idempotently seed Swedish cleaning job types, room blocks, add-ons & starter templates; inspect catalog |
| **Retention** | `run-retention [--dry-run]` | Run 23m warning → 24m auto-inactivation → +2y purge |

## Remote CLI Usage from Workstation
```bash
export CHECKLIST_API_URL=https://sincera.casacam.net
npm run cli -- login sysadmin "<password>"
npm run cli -- list-employees
npm run cli -- list-job-types --lang en
```
