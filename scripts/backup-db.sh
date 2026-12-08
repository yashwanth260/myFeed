#!/usr/bin/env bash
set -euo pipefail

# Encrypted PostgreSQL backup script for Feedo Staging & Production
# Usage: DATABASE_URL="postgresql://..." BACKUP_DIR="/var/backups/feedo" ./scripts/backup-db.sh

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/feedo_pg_${TIMESTAMP}.sql.gz"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is required" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

echo "[backup-db] Starting pg_dump at ${TIMESTAMP}..."
pg_dump "$DATABASE_URL" --no-owner --no-acl --format=plain | gzip -9 > "$OUT_FILE"
chmod 600 "$OUT_FILE"

if [ -n "${BACKUP_GPG_RECIPIENT:-}" ]; then
  gpg --batch --yes --encrypt --recipient "$BACKUP_GPG_RECIPIENT" "$OUT_FILE"
  rm -f "$OUT_FILE"
  OUT_FILE="${OUT_FILE}.gpg"
fi

find "$BACKUP_DIR" -type f -name "feedo_pg_*" -mtime +"$RETENTION_DAYS" -delete
echo "[backup-db] Completed: $OUT_FILE"
