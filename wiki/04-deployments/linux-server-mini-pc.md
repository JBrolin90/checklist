---
title: Linux Server Deployment (Fedora 45 Mini PC)
pillar: deployments
status: active
updated: 2026-12-12
sources:
  - docs/sysadmin-guide.md
  - deploy/README.md
  - deploy/systemd/checklist-api.service
related:
  - web-deployment.md
  - android-deployment.md
  - ../05-operations/troubleshooting-runbook.md
---

# Linux Server Deployment — Fedora 45 Mini PC (`sincera-mini`)

Production runs natively on **`sincera-mini`** (`192.168.2.20`, Intel Celeron J3455 4-core, 7.6 GiB RAM, 117 GB SSD, Fedora Linux 45) with zero container overhead.

---

## 1. Live Production Topology

```mermaid
flowchart TB
    Internet["Internet / Field Devices (https://sincera.casacam.net)"]
    Router["Router (Ports 80 & 443 -> 192.168.2.20, Dynu DDNS)"]

    subgraph MiniPC["sincera-mini (192.168.2.20 — Fedora 45, multi-user.target, SELinux Enforcing)"]
        FW["firewalld (public zone: ssh, http, https ONLY)"]
        Caddy["Caddy 2.11.9 (Auto Let's Encrypt TLS, HTTP/2 & HTTP/3)"]
        WebStatic["/opt/checklist/apps/web/dist (httpd_sys_content_t)"]
        API["checklist-api.service (Node 22.23.4, user: checklist, 127.0.0.1:3001)"]
        PG["PostgreSQL 18.3 (localhost:5432, scram-sha-256, db: checklist, schema: public)"]
        Uploads["/var/lib/checklist/uploads (0750, checklist:checklist)"]
    end

    subgraph LAN["On-Prem LAN (from Mini PC)"]
        LLM["llama.cpp Qwen4-35B (192.168.2.5:9931)"]
        HEMS["HEMS_Econ SQL Server (192.168.2.9:1433)"]
    end

    Internet --> Router --> FW --> Caddy
    Caddy -- static files --> WebStatic
    Caddy -- "/api/* (flush_interval -1), /health, /ready" --> API
    API --> PG
    API --> Uploads
    API --> LLM
    API --> HEMS
```

---

## 2. Provisioned System Layout

| Component | Configuration |
|---|---|
| **Boot Target** | `multi-user.target` (headless; 182 consumer/office/game packages removed; KDE remains on disk for manual `systemctl start graphical.target`) |
| **Service Account** | `checklist:checklist` (`--system`, `/usr/sbin/nologin`) |
| **App & Env** | Code at `/opt/checklist`; secrets in `/etc/checklist/api.env` (`0600`), symlinked to `/opt/checklist/.env` |
| **Database** | Local PostgreSQL 18.3 (`listen_addresses = 'localhost'`, `scram-sha-256`, DB `checklist`, migrations `0001` & `0002` applied) |
| **Security** | `firewalld` `public` zone (`ssh`, `http`, `https` only); SELinux `Enforcing` + `setsebool -P httpd_can_network_connect 1`; hardened `systemd` (`ProtectSystem=strict`, `NoNewPrivileges=true`, `ReadWritePaths=/var/lib/checklist/uploads`) |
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
