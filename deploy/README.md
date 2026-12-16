# Native Linux (`systemd`) & Caddy Production Deployment

This directory contains native Linux deployment templates for running **Checklist Management System V2** on a dedicated Fedora / Linux mini PC without Docker overhead.

## 1. Prerequisites

- Fedora / RHEL / Debian Linux with **Node.js >= 22**, **PostgreSQL**, and **Caddy** installed.
- Router port forwarding for TCP `80` (ACME HTTP-01 challenge) and `443` (HTTPS) to the mini PC.
- Local firewall open for HTTP/HTTPS:
  ```bash
  sudo firewall-cmd --permanent --add-service=http --add-service=https
  sudo firewall-cmd --reload
  ```

## 2. System User, Directories & Build

```bash
sudo useradd --system --home-dir /opt/checklist --shell /sbin/nologin checklist
sudo mkdir -p /opt/checklist /etc/checklist /var/lib/checklist/uploads
sudo chown -R checklist:checklist /opt/checklist /var/lib/checklist/uploads
```

Clone/deploy the repository into `/opt/checklist`, install dependencies, and build all workspaces:

```bash
cd /opt/checklist
npm ci
npm run build
```

## 3. Environment Configuration

Create `/etc/checklist/api.env` (readable only by `root:checklist`, mode `0640`) based on `.env.example`:

```bash
sudo cp /opt/checklist/.env.example /etc/checklist/api.env
sudo chown root:checklist /etc/checklist/api.env
sudo chmod 0640 /etc/checklist/api.env
```

Key production values in `/etc/checklist/api.env`:
- `HOST=127.0.0.1` and `PORT=3001` (bind loopback only; Caddy terminates TLS on `:443`).
- Strong random `AUTH_JWT_SECRET` and `AUTH_REFRESH_SECRET` (`>= 32` chars).
- `PHOTO_STORAGE_DIR=/var/lib/checklist/uploads` (matches `ReadWritePaths` in `checklist-api.service`).
- `DATABASE_URL` and `DATABASE_SCHEMA=checklist_v2`.
- `LLM_BASE_URL` pointing to your LAN `llama.cpp` server (e.g., `http://192.168.2.5:9931/v1`) or cloud OpenAI-compatible API, plus optional `LLM_FALLBACK_BASE_URL` / `LLM_FALLBACK_MODEL` / `LLM_FALLBACK_API_KEY` (e.g., OpenRouter `qwen/qwen4-35b-a3b`) when the primary server is busy or unreachable.

## 4. Database Migrations & Initial Sys Admin Bootstrap

Run migrations and bootstrap the first tenant + `sys_admin` account (prints an oral 8-char OTP):

```bash
set -a && source /etc/checklist/api.env && set +a
node /opt/checklist/apps/cli/dist/index.js migrate
node /opt/checklist/apps/cli/dist/index.js bootstrap-admin --tenant-slug default --username sysadmin
```

## 5. Install & Enable `systemd` Units and Caddy

```bash
sudo cp /opt/checklist/deploy/systemd/checklist-api.service /etc/systemd/system/
sudo cp /opt/checklist/deploy/systemd/ddns-updater.service /etc/systemd/system/
sudo cp /opt/checklist/deploy/systemd/ddns-updater.timer /etc/systemd/system/
sudo cp /opt/checklist/deploy/caddy/Caddyfile.example /etc/caddy/Caddyfile
# Edit /etc/caddy/Caddyfile with your real domain, and create /etc/checklist/ddns.env (mode 0640)

sudo systemctl daemon-reload
sudo systemctl enable --now checklist-api.service caddy.service ddns-updater.timer
```

Verify health and logs:

```bash
curl -s http://127.0.0.1:3001/health
journalctl -u checklist-api.service -f
```

## 6. Post-1.0 Backup Notes (`rclone` Encrypted Off-Site Backups)

Operating hours are `06:00–20:00`, leaving a `20:00–06:00` overnight maintenance window:
- Schedule a nightly `systemd` timer (e.g., `02:30` local time) running:
  1. `pg_dump --format=custom --schema=checklist_v2 "$DATABASE_URL" > /var/backups/checklist/db-$(date +%F).dump`
  2. `rclone sync /var/backups/checklist crypt-remote:checklist/db`
  3. `rclone sync /var/lib/checklist/uploads crypt-remote:checklist/uploads`
- Use an `rclone` `crypt` remote so both database dumps and exception photos are encrypted client-side before leaving the LAN, and periodically verify restores against a scratch schema.
