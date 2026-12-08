param(
  [string]$BackupDir = ".\backups",
  [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"
if (-not $env:DATABASE_URL) {
  Write-Error "DATABASE_URL environment variable is required."
  exit 1
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$ts = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$outFile = Join-Path $BackupDir "feedo_pg_$ts.dump"

Write-Host "[backup-db] Running pg_dump to $outFile..."
& pg_dump $env:DATABASE_URL --format=custom --no-owner --no-acl --file=$outFile

Get-ChildItem -Path $BackupDir -Filter "feedo_pg_*" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) } |
  Remove-Item -Force

Write-Host "[backup-db] Backup completed: $outFile"
