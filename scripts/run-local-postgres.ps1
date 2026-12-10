# Starts a project-local PostgreSQL cluster for machines without Docker.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/run-local-postgres.ps1
param(
    [int]$Port = 5433
)

$ErrorActionPreference = "Stop"

$pgBin = $env:PG_BIN
if (-not $pgBin) {
    $pgBin = "C:\Program Files\PostgreSQL\16\bin"
}
if (-not (Test-Path (Join-Path $pgBin "initdb.exe"))) {
    throw "PostgreSQL binaries not found. Set PG_BIN to the folder containing initdb.exe."
}

$dataDir = Join-Path $PSScriptRoot "..\backend\.pgdata"
$dataDir = [System.IO.Path]::GetFullPath($dataDir)

if (-not (Test-Path (Join-Path $dataDir "PG_VERSION"))) {
    Write-Host "Initialising cluster in $dataDir"
    & (Join-Path $pgBin "initdb.exe") -D $dataDir -U civiclens -A trust -E UTF8 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "initdb failed" }
}

& (Join-Path $pgBin "pg_ctl.exe") -D $dataDir status *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Starting PostgreSQL on port $Port"
    & (Join-Path $pgBin "pg_ctl.exe") -D $dataDir -l (Join-Path $dataDir "server.log") -o "-p $Port" start | Out-Null
    Start-Sleep -Seconds 2
}

& (Join-Path $pgBin "createdb.exe") -h localhost -p $Port -U civiclens civiclens 2>$null
Write-Host ""
Write-Host "PostgreSQL is running on localhost:$Port (user: civiclens, db: civiclens)."
Write-Host "Set this in backend/.env:"
Write-Host "DATABASE_URL=postgresql+psycopg://civiclens@localhost:$Port/civiclens"
