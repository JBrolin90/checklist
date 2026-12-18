#!/usr/bin/env bash
set -euo pipefail
umask 077

ENV_FILE="/etc/checklist/mssql.env"
STAGING_DIR="/var/backups/mssql/staging"
DAILY_ROOT="/var/backups/mssql/daily"
TODAY="$(date +%F)"
OUT_DIR="${DAILY_ROOT}/${TODAY}"
RETENTION_DAYS=7

# Load MSSQL_SA_PASSWORD without echoing it
MSSQL_SA_PASSWORD="$(grep -E '^MSSQL_SA_PASSWORD=' "$ENV_FILE" | cut -d= -f2-)"
if [ -z "$MSSQL_SA_PASSWORD" ]; then
  echo "ERROR: MSSQL_SA_PASSWORD missing in $ENV_FILE" >&2
  exit 1
fi

mkdir -p "$OUT_DIR"

mapfile -t DBS < <(
  podman exec -e "SQLCMDPASSWORD=${MSSQL_SA_PASSWORD}" mssql \
    /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -h -1 -W \
    -Q "SET NOCOUNT ON; SELECT name FROM sys.databases WHERE database_id > 4 AND state_desc = 'ONLINE' ORDER BY name;" \
    | tr -d '\r' | sed '/^[[:space:]]*$/d'
)

if [ "${#DBS[@]}" -eq 0 ]; then
  echo "ERROR: No online user databases found to back up" >&2
  exit 1
fi

for db in "${DBS[@]}"; do
  db_esc="${db//]/]]}"
  sq="'"
  db_lit="${db//${sq}/${sq}${sq}}"
  staging_bak="${STAGING_DIR}/${db}.bak"
  out_zst="${OUT_DIR}/${db}.bak.zst"

  podman exec -e "SQLCMDPASSWORD=${MSSQL_SA_PASSWORD}" mssql \
    /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b \
    -Q "BACKUP DATABASE [${db_esc}] TO DISK = N'/var/opt/mssql/backup/${db_lit}.bak' WITH INIT, CHECKSUM;"

  zstd -T2 -3 --rm -f -q -o "$out_zst" "$staging_bak"
  chmod 600 "$out_zst"
done

find "$DAILY_ROOT" -mindepth 1 -maxdepth 1 -type d -mtime +"$RETENTION_DAYS" -exec rm -rf {} +
echo "Backed up ${#DBS[@]} databases to ${OUT_DIR}"
