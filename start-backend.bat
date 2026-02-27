@echo off
setlocal
cd /d "%~dp0"

echo [1/3] Starting Docker services...
docker compose up -d
if errorlevel 1 (
  echo.
  echo Failed to start Docker services.
  echo Check Docker Desktop and run: docker compose logs --no-color
  pause
  exit /b 1
)

echo [2/3] Waiting for backend health...
set "HEALTH_OK="
set /a RETRIES=30

:wait_loop
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "try { (Invoke-RestMethod -Method Get -Uri 'http://localhost:3000/health' -TimeoutSec 2).ok } catch { '' }"`) do set "HEALTH_OK=%%i"

if /I "%HEALTH_OK%"=="True" goto ready

set /a RETRIES-=1
if %RETRIES% LEQ 0 goto timeout

timeout /t 1 /nobreak >nul
goto wait_loop

:ready
echo [3/3] Backend is ready.
echo.
echo Open these URLs in your browser:
echo   Health  : http://localhost:3000/health
echo   API root: http://localhost:3000/api/v1
echo   Ranking : http://localhost:3000/api/v1/ranking
echo.
echo Opening API root...
start "" "http://localhost:3000/api/v1"
exit /b 0

:timeout
echo.
echo Backend health check timed out.
echo You can inspect logs with:
echo   docker compose logs -f backend
echo   docker compose logs -f db
pause
exit /b 1