@echo off
setlocal

echo Stopping frontend dev server on port 5173...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr :5173 ^| findstr LISTENING') do (
  taskkill /PID %%p /F >nul 2>&1
)

echo Done.
echo If still running, close the "frontend-dev" command window manually.
exit /b 0
