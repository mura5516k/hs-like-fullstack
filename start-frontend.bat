@echo off
setlocal
cd /d "%~dp0frontend"

echo [1/3] Installing dependencies if needed...
call npm install
if errorlevel 1 (
  echo.
  echo npm install failed.
  pause
  exit /b 1
)

echo [2/3] Starting Vite dev server on port 5173...
start "frontend-dev" cmd /k "cd /d %~dp0frontend && npm run dev"

echo [3/3] Waiting briefly then opening browser...
timeout /t 3 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo Frontend started.
echo URL: http://localhost:5173
exit /b 0
