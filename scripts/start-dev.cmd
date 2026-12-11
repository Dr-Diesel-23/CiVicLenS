@echo off
setlocal EnableExtensions
title CivicLens dev launcher

set "ROOT=%~dp0.."
pushd "%ROOT%" || goto :error

where node >nul 2>&1
if errorlevel 1 (
    echo [X] Node.js was not found in PATH.
    goto :error
)

set "PY=python"
where python >nul 2>&1
if errorlevel 1 (
    where py >nul 2>&1
    if errorlevel 1 (
        echo [X] Python was not found in PATH.
        goto :error
    )
    set "PY=py -3"
)

if not exist "backend\.venv\Scripts\python.exe" (
    echo [1/5] Creating Python virtual environment...
    %PY% -m venv "backend\.venv" || goto :error
    echo [2/5] Installing backend dependencies...
    "backend\.venv\Scripts\python.exe" -m pip install -r "backend\requirements-dev.txt" || goto :error
) else (
    echo [1/5] Python environment found.
)

if not exist "backend\.env" (
    copy /Y "backend\.env.example" "backend\.env" >nul
    echo [2/5] Created backend\.env from .env.example
) else (
    echo [2/5] backend\.env found.
)

if not exist "frontend\node_modules" (
    echo [3/5] Installing frontend dependencies...
    pushd "frontend"
    call npm install || (popd & goto :error)
    popd
) else (
    echo [3/5] Frontend dependencies found.
)

echo [4/5] Starting PostgreSQL on port 5433...
start "CivicLens DB" /wait powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\run-local-postgres.ps1"
if errorlevel 1 goto :error

echo [5/5] Applying database migrations...
pushd "backend"
".venv\Scripts\python.exe" -m alembic -c "..\database\alembic.ini" upgrade head
if errorlevel 1 (
    popd
    goto :error
)
popd

echo Starting FastAPI on http://localhost:8000 ...
netstat -ano | findstr /C:":8000 " | findstr /C:"LISTENING" >nul
if errorlevel 1 (
    start "CivicLens API" /D "%ROOT%\backend" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
) else (
    echo   Port 8000 is already in use - not starting another API.
)

echo Starting Next.js on http://localhost:3000 ...
netstat -ano | findstr /C:":3000 " | findstr /C:"LISTENING" >nul
if errorlevel 1 (
    start "CivicLens Web" /D "%ROOT%\frontend" cmd /k "npm run dev"
) else (
    echo   Port 3000 is already in use - not starting another web server.
)

ping -n 7 127.0.0.1 >nul
start "" "http://localhost:3000"

echo.
echo CivicLens is starting:
echo   Web: http://localhost:3000
echo   API: http://localhost:8000/docs
echo.
echo Close the "CivicLens API" and "CivicLens Web" windows to stop them.
exit /b 0

:error
echo.
echo Startup failed. Read the messages above.
popd
pause
exit /b 1
