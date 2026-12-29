@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 22 or later from https://nodejs.org/ first. & pause & exit /b 1)
if not exist "dist\index.html" (
  call npm ci --ignore-scripts --no-fund --no-audit || (pause & exit /b 1)
  call npm run build || (pause & exit /b 1)
)
start "" /b cmd /c "timeout /t 2 >nul & start http://127.0.0.1:8787"
node local.mjs %*
pause
