# Installs backend deps, applies migrations, and starts FastAPI with reload.
# Run PostgreSQL first (docker compose up db, or scripts/run-local-postgres.ps1).
param(
    [int]$Port = 8000
)

$ErrorActionPreference = "Stop"
Push-Location (Join-Path $PSScriptRoot "..\backend")

try {
    if (-not (Test-Path ".venv\Scripts\python.exe")) {
        Write-Host "Creating virtual environment"
        python -m venv .venv
    }

    & ".venv\Scripts\python.exe" -m pip install -q -r requirements-dev.txt

    if (-not (Test-Path ".env")) {
        Copy-Item ".env.example" ".env"
        Write-Host "Created backend/.env from .env.example"
    }

    & ".venv\Scripts\python.exe" -m alembic -c "..\database\alembic.ini" upgrade head
    & ".venv\Scripts\python.exe" -m uvicorn app.main:app --reload --port $Port
}
finally {
    Pop-Location
}
