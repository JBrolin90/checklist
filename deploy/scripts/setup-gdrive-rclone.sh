#!/usr/bin/env bash
set -euo pipefail
umask 077

if [ "$(id -u)" -ne 0 ]; then
  echo "ERROR: Run as root." >&2
  exit 1
fi

RCLONE_CONF="/etc/rclone/rclone.conf"
mkdir -p /etc/rclone
chown root:root /etc/rclone
chmod 700 /etc/rclone

echo "=== Google Drive + rclone crypt Setup (sincera-mini) ==="
read -rp "Google OAuth Client ID: " CLIENT_ID
read -rsp "Google OAuth Client Secret (input hidden): " CLIENT_SECRET
echo ""

if [ -z "$CLIENT_ID" ] || [ -z "$CLIENT_SECRET" ]; then
  echo "ERROR: Client ID and Client Secret cannot be empty." >&2
  exit 1
fi

echo ""
echo "Starting OAuth flow..."
echo "When rclone prints http://127.0.0.1:53682/auth?..., open that URL in your workstation browser."
echo "(Requires SSH port forward: ssh -t -L 53682:127.0.0.1:53682 root@192.168.2.20 /usr/local/sbin/setup-gdrive-rclone.sh)"
echo ""

rclone --config "$RCLONE_CONF" config create gdrive drive \
  client_id "$CLIENT_ID" \
  client_secret "$CLIENT_SECRET" \
  scope drive.file \
  config_is_local true

rclone --config "$RCLONE_CONF" mkdir gdrive:sincera-mini-backups

CRYPT_PASS="$(openssl rand -base64 32)"
CRYPT_SALT="$(openssl rand -base64 32)"

rclone --config "$RCLONE_CONF" config create gdrive-crypt crypt \
  remote "gdrive:sincera-mini-backups" \
  filename_encryption standard \
  directory_name_encryption true \
  password "$CRYPT_PASS" \
  password2 "$CRYPT_SALT" \
  --obscure

chown root:root "$RCLONE_CONF"
chmod 600 "$RCLONE_CONF"

echo ""
echo "========================================================================"
echo "SAVE THESE IN YOUR PASSWORD MANAGER (required to decrypt if SSD fails):"
echo "  rclone crypt password  : ${CRYPT_PASS}"
echo "  rclone crypt password2 : ${CRYPT_SALT}"
echo "========================================================================"
echo ""

systemctl enable --now offsite-backup.timer
echo "Running initial live encrypted backup..."
systemctl start offsite-backup.service

echo ""
echo "=== Encrypted Google Drive Top-Level Folders (decrypted view via gdrive-crypt:) ==="
rclone --config "$RCLONE_CONF" lsf gdrive-crypt:
echo "Done! offsite-backup.timer is enabled and scheduled nightly at 02:30."
