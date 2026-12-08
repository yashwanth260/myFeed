# Feedo Backup & Recovery Guide

## 1. Automated Daily Backups
Scripts provided:
- Linux/macOS/CI: `scripts/backup-db.sh` (runs `pg_dump` -> `gzip -9`, optional GPG encryption via `BACKUP_GPG_RECIPIENT`, enforces `chmod 600`, prunes backups older than `RETENTION_DAYS=14`).
- Windows: `scripts/backup-db.ps1` (runs `pg_dump --format=custom` with 14-day retention).

Example cron (daily at 02:00 UTC):
```cron
0 2 * * * DATABASE_URL="postgresql://..." BACKUP_DIR="/var/backups/feedo" BACKUP_GPG_RECIPIENT="ops@feedo.in" /app/scripts/backup-db.sh >> /var/log/feedo-backup.log 2>&1
```

## 2. Restore Procedure
1. **Verify integrity** of the target backup file (`gzip -t feedo_pg_YYYYMMDDTHHMMSSZ.sql.gz`).
2. **Restore into a clean staging DB first** before touching production:
   ```bash
   gunzip -c feedo_pg_YYYYMMDDTHHMMSSZ.sql.gz | psql "$STAGING_DATABASE_URL"
   ```
3. **Run Prisma verification:** `npx prisma migrate status` and smoke-test `/api/v1/health`.

## 3. Backup Security
- Never store unencrypted dumps inside public buckets or Git repositories.
- Restrict backup directory permissions (`0700` dir, `0600` files) and rotate GPG/storage keys quarterly.
