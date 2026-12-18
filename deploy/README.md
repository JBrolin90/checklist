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
- `HEMS_SQL_HOST=127.0.0.1` and `HEMS_SQL_PORT=1433` when co-hosting SQL Server 2022 Express on the mini PC (or the LAN IP if hosted externally).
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

## 6. Nightly PostgreSQL & Encrypted Google Drive Backups (`pg-backup` + `offsite-backup`)

Operating hours are `06:00–20:00`, leaving a `20:00–06:00` overnight maintenance window:

1. **Nightly PostgreSQL Custom Dump (`02:15`, 7-Day Retention):**
   ```bash
   sudo mkdir -p /var/backups/postgres/daily && sudo chmod 750 /var/backups/postgres && sudo chmod 700 /var/backups/postgres/daily
   sudo install -m 0750 -o root -g root /opt/checklist/deploy/scripts/pg-backup.sh /usr/local/sbin/pg-backup.sh
   sudo cp /opt/checklist/deploy/systemd/pg-backup.service /opt/checklist/deploy/systemd/pg-backup.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now pg-backup.timer
   ```

2. **Encrypted Off-Site Sync to Google Drive (`02:30`, `rclone crypt`):**
   Uses your own Google Cloud OAuth Client ID (`drive.file` scope) plus `rclone crypt` client-side encryption in `/etc/rclone/rclone.conf` (`0600`) to sync `/var/backups/mssql/daily`, `/var/backups/postgres/daily`, `/var/lib/checklist/uploads`, and `/etc/checklist` + `/etc/caddy/Caddyfile` + `mssql.container` + `/etc/fstab` into `gdrive:sincera-mini-backups`:
   ```bash
   sudo dnf install -y rclone
   sudo install -m 0750 -o root -g root /opt/checklist/deploy/scripts/offsite-backup.sh /usr/local/sbin/offsite-backup.sh
   sudo install -m 0750 -o root -g root /opt/checklist/deploy/scripts/setup-gdrive-rclone.sh /usr/local/sbin/setup-gdrive-rclone.sh
   sudo cp /opt/checklist/deploy/systemd/offsite-backup.service /opt/checklist/deploy/systemd/offsite-backup.timer /etc/systemd/system/
   sudo systemctl daemon-reload

   # Run once from workstation with SSH local port forward for the browser OAuth callback:
   ssh -t -L 53682:127.0.0.1:53682 root@192.168.2.20 /usr/local/sbin/setup-gdrive-rclone.sh
   ```
   Save the printed `rclone crypt` password and salt in a password manager; they are required to decrypt off-site backups if the mini PC SSD fails.

## 7. Co-Hosted SQL Server 2022 Express (`Podman` Quadlet + Option A Backups)

To run `HEMS_Econ` (and legacy `BLA*` accounting DBs) directly on the mini PC alongside PostgreSQL:

1. **Dedicated `ext4` Loopback Volume (Required on Btrfs):**
   SQL Server on Linux requires `ext4` or `xfs` (never Btrfs). Provision a 15 GiB loopback image mounted at `/var/lib/mssql/data`:
   ```bash
   sudo mkdir -p /var/lib/mssql/data /var/backups/mssql/staging /var/backups/mssql/daily
   sudo truncate -s 15G /var/lib/mssql/data.img
   sudo mkfs.ext4 -F -L mssql-data /var/lib/mssql/data.img
   echo '/var/lib/mssql/data.img /var/lib/mssql/data ext4 loop,defaults,noatime 0 2' | sudo tee -a /etc/fstab
   sudo systemctl daemon-reload && sudo mount /var/lib/mssql/data
   sudo chown 10001:0 /var/lib/mssql/data /var/backups/mssql/staging
   sudo chmod 750 /var/lib/mssql/data /var/backups/mssql/staging
   sudo chmod 750 /var/backups/mssql && sudo chmod 700 /var/backups/mssql/daily
   ```

2. **Environment & Podman Quadlet (`mssql.container`):**
   Use **SQL Server 2022 Express** (`MSSQL_PID=Express`, `MSSQL_MEMORY_LIMIT_MB=2048`, `--memory=2560m`) because SQL Server 2025 Linux requires AVX/AVX2 (`x86-64-v3`) whereas Celeron J3455 only supports `x86-64-v2`.
   ```bash
   # Create /etc/checklist/mssql.env (0600 root:root) with ACCEPT_EULA=Y, MSSQL_PID=Express,
   # MSSQL_MEMORY_LIMIT_MB=2048, and MSSQL_SA_PASSWORD=<password>
   sudo cp /opt/checklist/deploy/systemd/mssql.container /etc/containers/systemd/
   sudo systemctl daemon-reload
   sudo systemctl start mssql.service
   ```

3. **LAN-Only Firewall (`192.168.2.0/24` → TCP `1433`):**
   Podman `netavark` performs `PREROUTING` DNAT before `firewalld` `INPUT` rules, so pair the `public` zone rich rule with `raw PREROUTING` direct drop rules on the WAN/LAN NIC (e.g. `enp2s0`):
   ```bash
   sudo firewall-cmd --permanent --zone=public --add-rich-rule='rule family="ipv4" source address="192.168.2.0/24" port port="1433" protocol="tcp" accept'
   sudo firewall-cmd --permanent --direct --add-rule ipv4 raw PREROUTING 0 -i enp2s0 '!' -s 192.168.2.0/24 -p tcp --dport 1433 -j DROP
   sudo firewall-cmd --permanent --direct --add-rule ipv6 raw PREROUTING 0 -i enp2s0 -p tcp --dport 1433 -j DROP
   sudo firewall-cmd --reload
   ```

4. **Option A Recovery & Nightly `zstd` Backups (7-Day Retention):**
   Keep all migrated databases in `RECOVERY SIMPLE` with shrunk logs capped at `512MB`, and schedule nightly `BACKUP DATABASE` + `zstd` compression + 7-day pruning:
   ```bash
   sudo install -m 0750 -o root -g root /opt/checklist/deploy/scripts/mssql-backup.sh /usr/local/sbin/mssql-backup.sh
   sudo cp /opt/checklist/deploy/systemd/mssql-backup.service /etc/systemd/system/
   sudo cp /opt/checklist/deploy/systemd/mssql-backup.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now mssql-backup.timer
   ```

5. **Best-Effort `HEMS_Econ` Sync from Windows 11 PC (`hems-win-sync.timer`):**
   Syncs `HEMS_Econ` from `192.168.2.217:1433` into local `127.0.0.1:1433` 4× daily (`07:30`, `12:30`, `17:30`, `21:30`) using row-count + `BINARY_CHECKSUM` diffing inside a single transaction (falling back to staging-DB rebuild on schema changes), and skips cleanly with exit `0` when the Windows PC is offline/asleep:
   ```bash
   sudo install -m 0750 -o root -g root /opt/checklist/deploy/scripts/hems-win-sync.mjs /usr/local/sbin/hems-win-sync.mjs
   sudo install -m 0640 -o root -g root /opt/checklist/deploy/scripts/hems-win-sync-lib.mjs /usr/local/sbin/hems-win-sync-lib.mjs
   sudo install -m 0640 -o root -g root /opt/checklist/deploy/scripts/hems-win-sync-rebuild.mjs /usr/local/sbin/hems-win-sync-rebuild.mjs
   # Create /etc/checklist/hems-win-sync.env (0600 root:root) with HEMS_WIN_HOST=192.168.2.217, HEMS_WIN_PORT=1433, etc.
   sudo cp /opt/checklist/deploy/systemd/hems-win-sync.service /etc/systemd/system/
   sudo cp /opt/checklist/deploy/systemd/hems-win-sync.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now hems-win-sync.timer
   ```
