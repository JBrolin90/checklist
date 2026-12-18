---
title: Linux Server Deployment (Fedora 45 Mini PC)
pillar: deployments
status: active
updated: 2026-12-16
sources:
  - docs/sysadmin-guide.md
  - deploy/README.md
  - deploy/systemd/checklist-api.service
  - deploy/systemd/mssql.container
  - deploy/systemd/mssql-backup.timer
  - deploy/systemd/pg-backup.timer
  - deploy/systemd/offsite-backup.timer
  - deploy/systemd/hems-win-sync.timer
related:
  - web-deployment.md
  - android-deployment.md
  - ../05-operations/troubleshooting-runbook.md
---

# Linux Server Deployment — Fedora 45 Mini PC (`sincera-mini`)

Production runs on **`sincera-mini`** (`192.168.2.20`, Intel Celeron J3455 4-core, 7.6 GiB RAM, 117 GB SSD, Fedora Linux 45) natively via `systemd` for PostgreSQL, API, and Caddy, plus a single Podman Quadlet (`mssql.service`) hosting SQL Server 2022 Express.

---

## 1. Live Production Topology

```mermaid
flowchart TB
    Internet["Internet / Field Devices (https://sincera.casacam.net)"]
    Router["Router (Ports 80 & 443 -> 192.168.2.20, Dynu DDNS)"]
    LANClients["LAN MS Access / BLA Client (192.168.2.0/24 -> :1433)"]

    subgraph MiniPC["sincera-mini (192.168.2.20 — Fedora 45, multi-user.target, SELinux Enforcing)"]
        FW["firewalld + raw PREROUTING (public: ssh/http/https; 1433 LAN-only)"]
        Caddy["Caddy 2.11.9 (Auto Let's Encrypt TLS, HTTP/2 & HTTP/3)"]
        WebStatic["/opt/checklist/apps/web/dist (httpd_sys_content_t)"]
        API["checklist-api.service (Node 22.23.4, user: checklist, 127.0.0.1:3001)"]
        PG["PostgreSQL 18.3 (localhost:5432, scram-sha-256, db: checklist, schema: public)"]
        MSSQL["mssql.service (SQL Server 2022 Express Podman Quadlet, 15 GiB ext4 loopback, :1433)"]
        Uploads["/var/lib/checklist/uploads (0750, checklist:checklist)"]
        SQLBackups["/var/backups/mssql/daily (Option A zstd, 7-day retention)"]
        PGBackups["/var/backups/postgres/daily (custom zstd, 7-day retention)"]
        Rclone["rclone crypt (offsite-backup.timer 02:30)"]
    end

    subgraph Cloud["Encrypted Off-Site"]
        GDrive["Google Drive (gdrive:sincera-mini-backups)"]
    end

    subgraph LAN["On-Prem LAN (from Mini PC)"]
        LLM["llama.cpp Qwen4-35B (192.168.2.5:9931)"]
        WinSQL["Windows 11 HEMS_Econ (192.168.2.217:1433, intermittent)"]
    end

    Internet --> Router --> FW --> Caddy
    LANClients --> FW --> MSSQL
    Caddy -- static files --> WebStatic
    Caddy -- "/api/* (flush_interval -1), /health, /ready" --> API
    API --> PG
    API --> Uploads
    API --> LLM
    API -- 127.0.0.1:1433 --> MSSQL
    WinSQL -. "4x daily best-effort sync (hems-win-sync.timer)" .-> MSSQL
    MSSQL -. 02:00 nightly timer .-> SQLBackups
    PG -. 02:15 nightly timer .-> PGBackups
    SQLBackups --> Rclone
    PGBackups --> Rclone
    Uploads --> Rclone
    Rclone -- encrypted sync --> GDrive
```

---

## 2. Provisioned System Layout

| Component | Configuration |
|---|---|
| **Boot Target** | `multi-user.target` (headless; 182 consumer/office/game packages removed; KDE remains on disk for manual `systemctl start graphical.target`) |
| **Service Account** | `checklist:checklist` (`--system`, `/usr/sbin/nologin`) |
| **App & Env** | Code at `/opt/checklist`; secrets in `/etc/checklist/api.env` (`0600`, `HEMS_SQL_HOST=127.0.0.1`), symlinked to `/opt/checklist/.env` |
| **PostgreSQL** | Local PostgreSQL 18.3 (`listen_addresses = 'localhost'`, `scram-sha-256`, DB `checklist`) |
| **SQL Server 2022 Express** | Podman Quadlet `/etc/containers/systemd/mssql.container` (`--memory=2560m`, `MSSQL_MEMORY_LIMIT_MB=2048`, `StopTimeout=40`, env `/etc/checklist/mssql.env` `0600`) backed by 15 GiB `ext4` loopback `/var/lib/mssql/data.img` → `/var/lib/mssql/data` (`fstab`, `noatime`, `:Z`, `10001:0`). Hosts `HEMS_Econ` (migrated from `192.168.2.217` SQL 2025 Express) + 9 `BLA*` DBs (migrated from `192.168.2.9`), all in `SIMPLE` recovery with shrunk logs capped at `512 MB`. (2022 Express used because Celeron J3455 lacks AVX/AVX2 required by 2025 Linux.) |
| **Nightly SQL Backups** | `mssql-backup.timer` (`02:00` daily) → `/usr/local/sbin/mssql-backup.sh` runs `BACKUP DATABASE ... WITH CHECKSUM` into `/var/backups/mssql/staging`, compresses with `zstd -T2 -3 --rm` into `/var/backups/mssql/daily/YYYY-MM-DD/`, and prunes directories older than 7 days (`~115 MiB`/day). |
| **Nightly PG Backups** | `pg-backup.timer` (`02:15` daily) → `/usr/local/sbin/pg-backup.sh` dumps `checklist` via `pg_dump --format=custom --compress=zstd` into `/var/backups/postgres/daily/YYYY-MM-DD/checklist.dump` (verified by `pg_restore --list`, 7-day retention). |
| **Encrypted Off-Site Sync** | `offsite-backup.timer` (`02:30` daily) → `/usr/local/sbin/offsite-backup.sh` syncs SQL Server, PostgreSQL, uploads, and host configs via `rclone crypt` (`gdrive-crypt:`) to Google Drive (`/etc/rclone/rclone.conf` `0600`, authorized via `/usr/local/sbin/setup-gdrive-rclone.sh`). |
| **Windows `HEMS_Econ` Sync** | `hems-win-sync.timer` (`07:30`, `12:30`, `17:30`, `21:30` daily) → `/usr/local/sbin/hems-win-sync.mjs` (`/etc/checklist/hems-win-sync.env`) checks `192.168.2.217:1433`, syncs changed tables transactionally via `BINARY_CHECKSUM` (or staging-DB swap on schema change), and exits `0` (`SKIP`) if the Windows PC is offline/timed out. |
| **Security** | `firewalld` `public` zone (`ssh`, `http`, `https` publicly; `1433/tcp` rich rule for `192.168.2.0/24`) + `firewalld --direct` `raw PREROUTING` drop rules on `enp2s0` (`! -s 192.168.2.0/24` IPv4 & all IPv6 on `1433/tcp`) before `netavark` DNAT; SELinux `Enforcing` + `setsebool -P httpd_can_network_connect 1`; hardened `systemd` (`ProtectSystem=strict`, `NoNewPrivileges=true`, `ReadWritePaths=/var/lib/checklist/uploads`) |
| **TLS & DDNS** | Caddy `2.11.9` serving `sincera.casacam.net` with automatic Let's Encrypt ACME TLS-ALPN-01 (`HTTP/2` + `HTTP/3`) |
| **CLI Wrapper** | `/usr/local/bin/checklist-admin` (`node /opt/checklist/apps/cli/dist/index.js`) |

---

## 3. Standard Redeploy & Maintenance Commands

```bash
# Deploy latest code from workstation -> sincera-mini
rsync -az --delete \
  --exclude 'node_modules' --exclude '.git' --exclude '.env' \
  --exclude 'uploads' --exclude 'dist' --exclude '.expo' \
  /home/joachim/lab/prj/checklist/ root@192.168.2.20:/opt/checklist/

ssh root@192.168.2.20 '
  chown -R checklist:checklist /opt/checklist
  su -s /bin/bash checklist -c "cd /opt/checklist && npm ci --no-audit --no-fund && npm run build && checklist-admin migrate"
  chmod o+x /opt/checklist /opt/checklist/apps /opt/checklist/apps/web
  chmod -R a+rX /opt/checklist/apps/web/dist
  restorecon -Rv /opt/checklist/apps/web/dist
  systemctl restart checklist-api caddy
'
```

- **Overnight Maintenance Window:** Active hours are `06:00–20:00`; run updates and post-1.0 `rclone` encrypted off-site backups (`pg_dump` + `/var/lib/checklist/uploads`) between `20:00` and `06:00`.
