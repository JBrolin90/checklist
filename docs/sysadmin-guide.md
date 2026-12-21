# Sys Admin Guide — Checklist Management System (V1)

> **Audience:** System Administrators & Technical Operators  
> **CLI Binary:** `checklist-admin` (invoked in development via `npm run cli -- <command>`)  
> **Related Docs:** [PRD.md](PRD.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [deploy/README.md](../deploy/README.md)

---

## Chapter 1: Initial Setup & Configuration

This chapter walks through standing up a new Checklist Management System instance from scratch—configuring the PostgreSQL database and LLM translation target, initializing the schema, bootstrapping the first Sys Admin account, synchronizing master data from `HEMS_Econ`, inviting employees, and importing checklist templates.

### 1.1 Initial Setup Workflow

```mermaid
flowchart TD
    Env["1. Configure DB & LLM (.env via config db / config llm)"]
    Mig["2. Apply PostgreSQL Migrations (migrate)"]
    Boot["3. Bootstrap Tenant & Sys Admin (bootstrap-admin -> Oral OTP)"]
    Srv["4. Start API Server & Verify (dev:api or systemd -> health)"]
    Act["5. Activate Sys Admin Account (activate -> Saves Admin JWT)"]
    Sync["6. Pull Master Data from HEMS_Econ (sync-hems --dry-run -> sync-hems)"]
    Imp["7. Import Checklist Templates (import-template JSON / PDF / Excel)"]
    Emp["8. Onboard Operations Lead & Employees (invite-user / invite-employee)"]

    Env --> Mig --> Boot --> Srv --> Act --> Sync --> Imp --> Emp
```

---

### 1.2 Environment & CLI Configuration Basics

The server (`apps/api`) and local CLI commands (`migrate`, `bootstrap-admin`, `config db`, `config llm`, `import-template`) read runtime configuration from the repository root `.env` file (mode `0600`, never committed to Git). See [.env.example](../.env.example) for the complete reference.

| Environment Variable | Default | Purpose |
|---|---|---|
| `CHECKLIST_API_URL` | `http://127.0.0.1:3001` | Base URL used by remote CLI commands |
| `CHECKLIST_ADMIN_TOKEN` | *(reads `~/.config/checklist-admin/token.json`)* | Optional Bearer JWT override for scripted/CI usage |
| `DATABASE_URL` | *(required)* | PostgreSQL connection string (`postgres://user:pass@host:5432/db`) |
| `DATABASE_SCHEMA` | `checklist_v2` (dev) / `public` (prod) | Target PostgreSQL schema (`search_path`) isolating V2 tables |
| `LLM_BASE_URL` | `http://192.168.2.5:9931/v1` | OpenAI-compatible LLM endpoint (`llama.cpp` or cloud API) |
| `LLM_MODEL` | `Qwen4-35B-Quality` | Model name sent to `/v1/chat/completions` |
| `LLM_API_KEY` | *(optional for local)* | Bearer API key for the LLM endpoint |
| `LLM_TIMEOUT_MS` | `30000` | Primary LLM request timeout before fallback or untranslated degradation |
| `LLM_MAX_TOKENS` | `32768` | Default `max_tokens` for OpenAI-compatible LLM requests (prevents truncation on large JSON responses) |
| `LLM_FALLBACK_BASE_URL` | *(optional)* | Optional fallback OpenAI-compatible URL (e.g., `https://openrouter.ai/api/v1`) |
| `LLM_FALLBACK_MODEL` | *(optional)* | Fallback model identifier (e.g., `qwen/qwen4-35b-a3b`) |
| `LLM_FALLBACK_API_KEY` | *(optional)* | Bearer API key for the fallback LLM endpoint |
| `LLM_FALLBACK_TIMEOUT_MS` | `60000` | Request timeout for the fallback LLM endpoint |

---

### 1.3 Step-by-Step Initial Setup Commands

#### Step 1 — Configure & Test the Main PostgreSQL Database (`config db`)
Inspect or update `DATABASE_URL` and `DATABASE_SCHEMA` in `.env` (passwords are always masked in output) and verify live connectivity:

```bash
# Inspect current DB configuration (masked password)
npm run cli -- config db

# Configure database URL and target schema, then test live connection
npm run cli -- config db \
  --url "postgres://checklist:<password>@192.168.2.9:5432/checklist" \
  --schema checklist_v2 \
  --test
```

| Option | Description |
|---|---|
| `--url <postgresUrl>` | Saves `DATABASE_URL` into `.env` (`0600`). |
| `--schema <schema>` | Saves `DATABASE_SCHEMA` into `.env` (validated against `^[a-z_][a-z0-9_]*$`). Use `checklist_v2` on shared dev databases so legacy schemas stay untouched. |
| `--test` | Opens a live PostgreSQL connection and runs `SELECT current_schema(), NOW()` to confirm reachability and permissions. |

---

#### Step 2 — Configure & Test the LLM Translation Target (`config llm`)
Configure the OpenAI-compatible endpoint used for dynamic checklist/note/job-type translation and PDF/Excel template import:

```bash
# Inspect current LLM configuration (masked API key)
npm run cli -- config llm

# Configure on-prem llama.cpp (or any OpenAI-compatible cloud API) and run a live translation ping
npm run cli -- config llm \
  --base-url "http://192.168.2.5:9931/v1" \
  --model "Qwen4-35B-Quality" \
  --api-key "<your-api-key>" \
  --timeout-ms 30000 \
  --test
```

| Option | Description |
|---|---|
| `--base-url <url>` | Base URL of the OpenAI-compatible `/v1` API (`llama.cpp`, OpenAI, Gemini OpenAI-compat, etc.). |
| `--model <model>` | Model identifier sent in `/chat/completions`. |
| `--api-key <key>` | API key persisted to `.env` (`0600`) and masked in terminal output. |
| `--timeout-ms <ms>` | Timeout in milliseconds before fallback or graceful degradation to source text. |
| `--fallback-base-url <url>` | Optional fallback OpenAI-compatible `/v1` API (`LLM_FALLBACK_BASE_URL`, e.g., `https://openrouter.ai/api/v1`). |
| `--fallback-model <model>` | Fallback model identifier (`LLM_FALLBACK_MODEL`, e.g., `qwen/qwen4-35b-a3b`). |
| `--fallback-api-key <key>` | Fallback API key (`LLM_FALLBACK_API_KEY`), masked in output. |
| `--fallback-timeout-ms <ms>` | Fallback timeout in milliseconds (`LLM_FALLBACK_TIMEOUT_MS`, default `60000`). |
| `--test` | Sends a live Swedish-to-English test translation (`"Torka köksbänkar"`) and reports whether primary or fallback (`usedFallback`) succeeded cleanly. |

---

#### Step 3 — Apply PostgreSQL Migrations (`migrate`)
Creates the target schema if needed, initializes the `_migrations` ledger, and applies all pending SQL migrations idempotently (`0001_initial.sql`, `0002_names_jobtypes_defaults.sql`, `0003_user_roles.sql`, `0004_templates_sections_base_checklists.sql`, etc.):

```bash
npm run cli -- migrate
# Optional override:
npm run cli -- migrate --schema checklist_v2
```

| Option | Description |
|---|---|
| `--schema <schema>` | Overrides `DATABASE_SCHEMA` for this run only. |

---

#### Step 4 — Bootstrap Initial Tenant & Sys Admin (`bootstrap-admin`)
Creates the initial organization tenant and `sys_admin` user directly in PostgreSQL and prints a single-use **8-character oral OTP** (ambiguity-free alphabet excluding `0/O/1/I`):

```bash
npm run cli -- bootstrap-admin \
  --tenant-slug default \
  --tenant-name "Your Cleaning Company" \
  --username sysadmin \
  --display-name "Joachim Brolin" \
  --otp-hours 48
```

| Option | Default | Description |
|---|---|---|
| `--schema <schema>` | `DATABASE_SCHEMA` | Target PostgreSQL schema. |
| `--tenant-slug <slug>` | `default` | Unique URL-safe tenant identifier. |
| `--tenant-name <name>` | `Default Organization` | Organization display name. |
| `--username <username>` | `sysadmin` | Login username for the first Sys Admin. |
| `--display-name <name>` | `System Administrator` | Display name shown in UI/audit logs. |
| `--otp-hours <hours>` | `48` | OTP expiration window (`1`–`168` hours). |

---

#### Step 5 — Start the API Server & Verify Liveness (`health`)
Start the API server in a second terminal (or via `systemd` in production—see [deploy/README.md](../deploy/README.md)):

```bash
npm run dev:api
```

Verify the server responds:

```bash
npm run cli -- health
```

---

#### Step 6 — Activate & Authenticate the Sys Admin CLI (`activate` / `login`)
Activate the bootstrapped account with its oral OTP and choose a password (**minimum 8 characters**). Both `activate` and `login` save your JWT securely (`0600`) to `~/.config/checklist-admin/token.json`:

```bash
# First-time activation using the 8-char OTP from Step 4:
npm run cli -- activate sysadmin <OTP> "<StrongPassword8+Chars>"

# Subsequent logins whenever your token expires:
npm run cli -- login sysadmin "<StrongPassword8+Chars>"
```

| Option (`activate`) | Default | Description |
|---|---|---|
| `--tenant-slug <slug>` | `default` | Tenant slug when activating in a multi-tenant deployment. |

---

#### Step 7 — Synchronize Master Data from `HEMS_Econ` (`sync-hems`)
Pulls **Job Types** (`source_language = 'sv'`), **Customers** (with `givenName`, `familyName`, and a default primary **Site**), and **Employees** (with `givenName` and `familyName`) read-only from SQL Server `HEMS_Econ`. Strictly excludes `PersonalNumber`, salary, bank, and pricing columns and never imports schedules.

```bash
# Preview counts without writing master data:
npm run cli -- sync-hems --dry-run

# Run live idempotent upsert:
npm run cli -- sync-hems
```

| Option | Default | Description |
|---|---|---|
| `--dry-run` | `false` | Queries `HEMS_Econ` and logs the audit run without mutating PostgreSQL master tables. |
| `--active-window-days <days>` | `180` | Customers/employees with a recent `HEMS_Econ` schedule within this window are marked active. |

Inspect synced data:

```bash
npm run cli -- list-job-types --lang en   # Returns translated job type names (en | sv | es)
npm run cli -- list-customers             # Shows givenName, familyName, status, defaultJobTypeId
npm run cli -- list-employees             # Shows employees with givenName, familyName, username
```

---

#### Step 8 — Onboard Operations Lead & Employees (`invite-user` / `invite-employee`)
Generate an oral 8-character OTP to hand verbally to staff:

```bash
# Invite a multi-role Operations Lead + Employee:
npm run cli -- invite-user opslead "Anna Lind" ops_lead,employee --given-name Anna --family-name Lind --lang sv

# Update roles on an existing user:
npm run cli -- set-user-roles <user-uuid> ops_lead,employee

# Invite a Cleaning Employee (shorthand employee command):
npm run cli -- invite-employee maria.lopez Maria Lopez --lang es --phone "+46701234567"

# Deactivate a departing employee (revokes sessions immediately):
npm run cli -- deactivate-employee <employee-uuid>
```

| Command | Arguments & Key Options |
|---|---|
| `list-employees` | Lists all employees (`employee` in `roles`) with `givenName`, `familyName`, `displayName`, `username`, `isActive`. |
| `invite-employee <username> <givenName> <familyName>` | Creates/re-invites an employee and prints an oral 8-char OTP. Options: `--lang <en\|sv\|es>`, `--email`, `--phone`. |
| `deactivate-employee <employeeId>` | Deactivates the employee account and revokes active refresh sessions. |
| `list-users [--role <role>]` | Lists accounts across all roles (`employee`, `customer`, `ops_lead`, `sys_admin`) with their full `roles` list. |
| `invite-user <username> <displayName> [roles]` | Invites a user with one or comma-separated roles (e.g. `ops_lead,employee`). Options: `--given-name`, `--family-name`, `--customer-id <uuid>` (required when `customer` is included), `--lang`, `--email`, `--phone`. |
| `set-user-roles <userId> <roles>` | Updates assigned roles (`PATCH /api/v1/users/:userId/roles`). Options: `--customer-id <uuid>` (required if `customer` role is included). |

---

#### Step 9 — Import Checklist Templates (`import-template`)
You can import templates in two ways (and Operation Leads can also upload documents directly in the Web UI via `POST /api/v1/templates/parse-document`):
1. **Direct Canonical JSON (`.json`):** Deterministic, Zod-validated import—no LLM call required.
2. **On-the-Fly Document Conversion (`.pdf`, `.docx`, `.odp`, `.odt`, `.xlsx`, `.xls`, `.csv`, `.ods`, `.txt`, `.md`):** Extracts raw text/rows locally (`pdftotext` for PDF, pure-Node ZIP/XML for `.docx`/`.odp`/`.odt`, `xlsx` for spreadsheets) and converts it on the fly into Canonical JSON (including `sectionName` room headings) using the configured LLM (`config llm`).

##### Canonical Template Import JSON Specification (`version: 1`)
```json
{
  "version": 1,
  "jobTypeCode": "hems-hemstadning-1",
  "templateName": "Standard Hemstädning",
  "defaultSourceLanguage": "sv",
  "items": [
    {
      "itemKey": "kitchen_counters",
      "sourceLanguage": "sv",
      "sourceText": "Torka köksbänkar och diskho",
      "sortOrder": 10
    },
    {
      "itemKey": "bathroom_mirror",
      "sourceLanguage": "sv",
      "sourceText": "Putsa badrumsspegel och rengör handfat",
      "sortOrder": 20
    }
  ]
}
```

##### Recommended Safe Import Workflow (Convert → Review → Apply)
```bash
# 1. Convert an existing PDF or Excel template on the fly, save the canonical JSON, and preview without writing DB:
npm run cli -- import-template ./templates/hemstadning.xlsx \
  --job-type-code hems-hemstadning-1 \
  --template-name "Standard Hemstädning" \
  --lang sv \
  --out ./templates/hemstadning.canonical.json \
  --dry-run

# 2. Review ./templates/hemstadning.canonical.json, then import deterministically:
npm run cli -- import-template ./templates/hemstadning.canonical.json
```

| Option | Description |
|---|---|
| `--job-type-code <code>` | Target job type code (from `list-job-types`). |
| `--job-type-codes <codes>` | Comma-separated list of target job type codes to associate with the template. |
| `--job-type-id <uuid>` | Alternative to `--job-type-code` using the job type UUID directly. |
| `--template-name <name>` | Overrides or hints the template display name. |
| `--lang <en\|sv\|es>` | Default `sourceLanguage` hint when converting raw documents. |
| `--create-new` | Always create a new template instead of updating an existing default template. |
| `--out <jsonPath>` | Writes the validated Canonical JSON to disk so you can inspect, edit, or version-control it. |
| `--dry-run` | Runs conversion & server validation without creating or replacing template items in PostgreSQL. |

---

#### Step 10 — Seed Swedish Standard Checklist Catalog (`seed-catalog`)
Idempotently populate standard Swedish cleaning Job Types (`hemstadning`, `storstadning`, `flyttstadning`, `visningsstadning`, `kontorsstadning`, `trappstadning`), reusable Room/Zone Blocks, Add-On Packages, and layered starter templates (requires migration `0005_structured_checklists_pricing.sql`):

```bash
# Preview what will be created without writing to PostgreSQL
npm run cli -- seed-catalog --dry-run

# Seed catalog idempotently (safe to re-run; skips existing codes/templates)
npm run cli -- seed-catalog

# Inspect catalog room blocks and add-ons
npm run cli -- list-room-blocks
npm run cli -- list-addons
```

---

#### Step 11 — Verify Retention Policy (`run-retention`)
Preview or execute the automated customer inactivity and 2-year retention policy (23-month warning to Operation Lead → 24-month auto-inactivation → +2-year post-inactivation purge):

```bash
npm run cli -- run-retention --dry-run
npm run cli -- run-retention
```

---

## Chapter 2: Production Server Provisioning & Operations (Fedora Mini PC)

This chapter documents the native Linux (`systemd` + Caddy + PostgreSQL 18) production deployment on `sincera-mini` (`192.168.2.20`, Fedora Linux 45).

### 2.1 Server Architecture & Paths

| Component | Location / Unit | Notes |
|---|---|---|
| **Application Root** | `/opt/checklist` | Owned by unprivileged system user `checklist:checklist` |
| **Production Environment** | `/etc/checklist/api.env` (`0600`) | Symlinked at `/opt/checklist/.env` so API and CLI share one source of truth |
| **Photo Storage** | `/var/lib/checklist/uploads` (`0750`) | Sandboxed local disk store (`StorageProvider: local`); `ReadWritePaths` in systemd |
| **PostgreSQL 18** | `postgresql.service` | Loopback-only (`localhost:5432`), `scram-sha-256`, database `checklist`, schema `public` |
| **SQL Server 2022 Express** | `mssql.service` (`/etc/containers/systemd/mssql.container`) | Podman Quadlet (`MSSQL_MEMORY_LIMIT_MB=2048`, `--memory=2560m`) on 15 GiB `ext4` loopback (`/var/lib/mssql/data`); hosts `HEMS_Econ` + 9 `BLA*` DBs in `SIMPLE` recovery (`HEMS_SQL_HOST=127.0.0.1` in `api.env`) |
| **SQL Server Backup Timer** | `mssql-backup.timer` (`02:00` daily) | Runs `/usr/local/sbin/mssql-backup.sh`: `BACKUP DATABASE` → `zstd` → `/var/backups/mssql/daily/YYYY-MM-DD/` (7-day retention) |
| **PostgreSQL Backup Timer** | `pg-backup.timer` (`02:15` daily) | Runs `/usr/local/sbin/pg-backup.sh`: `pg_dump --format=custom --compress=zstd checklist` → `/var/backups/postgres/daily/YYYY-MM-DD/checklist.dump` (7-day retention) |
| **Encrypted Off-Site Sync** | `offsite-backup.timer` (`02:30` daily) | Runs `/usr/local/sbin/offsite-backup.sh` via `rclone` + `gdrive-crypt:` (`/etc/rclone/rclone.conf` `0600`); syncs SQL Server, PostgreSQL, uploads, and host configs to Google Drive (`setup-gdrive-rclone.sh`) |
| **Windows `HEMS_Econ` Sync** | `hems-win-sync.timer` (`07:30`, `12:30`, `17:30`, `21:30`) | Runs `/usr/local/sbin/hems-win-sync.mjs` (`/etc/checklist/hems-win-sync.env`); best-effort sync from `192.168.2.217:1433` → `127.0.0.1:1433` (skips cleanly with exit `0` if offline/timed out) |
| **Backend API** | `checklist-api.service` | Binds strictly to `127.0.0.1:3001`, hardened systemd unit, retention timer enabled |
| **Reverse Proxy & Web** | `caddy.service` (`/etc/caddy/Caddyfile`) | Serves `/opt/checklist/apps/web/dist` and proxies `/api/*` (SSE `flush_interval -1`), `/health`, `/ready`, `/openapi.json` |
| **CLI Wrapper** | `/usr/local/bin/checklist-admin` | Run `su -s /bin/bash checklist -c "cd /opt/checklist && checklist-admin <cmd>"` |

### 2.2 Headless Boot & Manual Desktop Access
The server boots headless (`multi-user.target`) to save ~1+ GiB RAM while keeping KDE Plasma on disk:
```bash
# Check boot target
systemctl get-default   # multi-user.target

# Start desktop manually on the local console if ever needed:
systemctl start graphical.target
```

### 2.3 Firewall & SELinux Hardening
- **`firewalld` (`public` zone on `enp2s0`):** Allows `ssh` (`22`), `http` (`80`), and `https` (`443`) publicly, plus a LAN-only rich rule for TCP `1433` (`192.168.2.0/24`) paired with `raw PREROUTING` direct drop rules on `enp2s0` (`! -s 192.168.2.0/24` IPv4 and all IPv6 on `1433/tcp`) so Podman `netavark` DNAT cannot expose SQL Server outside the LAN. PostgreSQL (`5432`) and Fastify (`3001`) remain loopback-only.
- **SELinux (`Enforcing`):**
  - `setsebool -P httpd_can_network_connect 1` allows Caddy to proxy to `127.0.0.1:3001`.
  - `/opt/checklist/apps/web/dist` is labeled `httpd_sys_content_t` via `semanage fcontext` + `restorecon`.
  - `/var/lib/mssql/data` and `/var/backups/mssql/staging` use Podman `:Z` relabeling on the dedicated `ext4` loopback mount (ownership `10001:0`, mode `0750`).

### 2.4 Enabling Public HTTPS via DDNS + Let's Encrypt
Currently `/etc/caddy/Caddyfile` serves LAN HTTP on `:80` (`http://192.168.2.20/`). When you are ready to expose the server publicly with Dynu DDNS and router port-forwarding (`80/tcp` and `443/tcp` → `192.168.2.20`):
1. Edit `/etc/caddy/Caddyfile` and replace `:80 {` with your public domain, e.g. `checklist.yourdomain.com {`.
2. Reload Caddy:
   ```bash
   systemctl reload caddy.service
   ```
   Caddy automatically obtains and renews Let's Encrypt TLS certificates and redirects HTTP → HTTPS.

### 2.5 Day-2 Operations & Redeployment
```bash
# Inspect service health and live logs
systemctl status postgresql checklist-api caddy mssql mssql-backup.timer pg-backup.timer offsite-backup.timer hems-win-sync.timer
journalctl -u checklist-api -f
journalctl -u mssql -f
journalctl -u hems-win-sync.service -n 30

# Trigger immediate backups / off-site sync
systemctl start mssql-backup.service && ls -lh /var/backups/mssql/daily/
systemctl start pg-backup.service && ls -lh /var/backups/postgres/daily/
systemctl start offsite-backup.service && journalctl -u offsite-backup.service -n 30

# Trigger an immediate best-effort HEMS_Econ sync from Windows PC (192.168.2.217)
systemctl start hems-win-sync.service

# Bootstrap initial Sys Admin on sincera-mini (one-time)
su -s /bin/bash checklist -c "cd /opt/checklist && checklist-admin bootstrap-admin --tenant-slug default --tenant-name 'Your Company' --username sysadmin --display-name 'Joachim Brolin'"

# Update deployment from dev workstation
rsync -az --delete --exclude node_modules --exclude .git --exclude .env --exclude uploads --exclude dist --exclude .expo /home/joachim/lab/prj/checklist/ root@192.168.2.20:/opt/checklist/
```

---

## Chapter 3: Client Assets & Native iOS 27 Build Preparation

### Syncing Design Tokens & Localization for Native iOS (`apps/ios`)
The native SwiftUI + Liquid Glass iOS 27 app (`apps/ios/ChecklistField.xcodeproj`, `com.checklist.field`) consumes design tokens from `@checklist/ui-design` and `en`/`sv`/`es` UI strings from `@checklist/shared` via an automated generator:

```bash
npm run build && npm run ios:sync
```

Whenever design tokens or translation bundles change, re-run `npm run ios:sync` to regenerate `apps/ios/ChecklistField/DesignSystem/GeneratedDesignTokens.swift` and `apps/ios/ChecklistField/Resources/Translations.json` before archiving in **Xcode 27** on macOS. See [apps/ios/README.md](../apps/ios/README.md) and [wiki/04-deployments/ios-deployment.md](../wiki/04-deployments/ios-deployment.md) for signing, simulator testing, and TestFlight distribution.
ssh root@192.168.2.20 'chown -R checklist:checklist /opt/checklist && su -s /bin/bash checklist -c "cd /opt/checklist && npm ci --no-audit --no-fund && npm run build && checklist-admin migrate" && restorecon -Rv /opt/checklist/apps/web/dist && systemctl restart checklist-api caddy'
```

---

*Planned future chapters: Chapter 3 — Backup & Restore (`rclone` Encrypted Off-Site) · Chapter 4 — Multi-Tenant SaaS Onboarding & Monitoring.*
