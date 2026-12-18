#!/usr/bin/env bash
set -euo pipefail
umask 077

RCLONE_CONF="/etc/rclone/rclone.conf"
RCLONE_FLAGS=(--config "$RCLONE_CONF" --transfers=2 --checkers=4 --fast-list --stats=0 --log-level=INFO)

if [ ! -f "$RCLONE_CONF" ]; then
  echo "ERROR: $RCLONE_CONF not found. Run /usr/local/sbin/setup-gdrive-rclone.sh first." >&2
  exit 1
fi

if ! rclone --config "$RCLONE_CONF" listremotes | grep -qx 'gdrive-crypt:'; then
  echo "ERROR: Remote 'gdrive-crypt:' not found in $RCLONE_CONF. Run /usr/local/sbin/setup-gdrive-rclone.sh." >&2
  exit 1
fi

TMP_CFG="$(mktemp -d)"
trap 'rm -rf "$TMP_CFG"' EXIT
chmod 700 "$TMP_CFG"

mkdir -p "${TMP_CFG}/checklist"
for f in /etc/checklist/*.env; do
  [ -f "$f" ] && cp -p "$f" "${TMP_CFG}/checklist/"
done
[ -f /etc/caddy/Caddyfile ] && cp -p /etc/caddy/Caddyfile "${TMP_CFG}/"
[ -f /etc/containers/systemd/mssql.container ] && cp -p /etc/containers/systemd/mssql.container "${TMP_CFG}/"
[ -f /etc/fstab ] && cp -p /etc/fstab "${TMP_CFG}/"

echo "[offsite-backup] Syncing SQL Server daily backups..."
rclone "${RCLONE_FLAGS[@]}" sync /var/backups/mssql/daily gdrive-crypt:mssql

echo "[offsite-backup] Syncing PostgreSQL daily backups..."
rclone "${RCLONE_FLAGS[@]}" sync /var/backups/postgres/daily gdrive-crypt:postgres

echo "[offsite-backup] Syncing Checklist photo uploads..."
rclone "${RCLONE_FLAGS[@]}" sync /var/lib/checklist/uploads gdrive-crypt:uploads

echo "[offsite-backup] Syncing host config snapshot..."
rclone "${RCLONE_FLAGS[@]}" sync "$TMP_CFG" gdrive-crypt:config

echo "[offsite-backup] Completed encrypted Google Drive sync at $(date -Is)"
