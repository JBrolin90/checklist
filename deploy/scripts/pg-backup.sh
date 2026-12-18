#!/usr/bin/env bash
set -euo pipefail
umask 077

DAILY_ROOT="/var/backups/postgres/daily"
TODAY="$(date +%F)"
OUT_DIR="${DAILY_ROOT}/${TODAY}"
OUT_FILE="${OUT_DIR}/checklist.dump"
TMP_FILE="${OUT_DIR}/checklist.dump.tmp"
RETENTION_DAYS=7

mkdir -p "$OUT_DIR"

su -s /bin/bash postgres -c "pg_dump --format=custom --compress=zstd checklist" > "$TMP_FILE"
if [ ! -s "$TMP_FILE" ]; then
  echo "ERROR: pg_dump produced empty archive" >&2
  rm -f "$TMP_FILE"
  exit 1
fi

pg_restore --list "$TMP_FILE" >/dev/null
mv -f "$TMP_FILE" "$OUT_FILE"
chmod 600 "$OUT_FILE"

find "$DAILY_ROOT" -mindepth 1 -maxdepth 1 -type d -mtime +"$RETENTION_DAYS" -exec rm -rf {} +
echo "Backed up PostgreSQL database checklist to ${OUT_FILE} ($(du -h "$OUT_FILE" | cut -f1))"
