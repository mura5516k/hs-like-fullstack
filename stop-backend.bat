@echo off
setlocal
cd /d "%~dp0"

echo Stopping Docker services...
docker compose down
if errorlevel 1 (
  echo.
  echo Failed to stop services.
  echo Check status with: docker compose ps
  pause
  exit /b 1
)

echo.
echo Services stopped.
echo You can confirm with: docker compose ps
exit /b 0