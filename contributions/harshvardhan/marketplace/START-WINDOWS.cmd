@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 if exist "%LOCALAPPDATA%\Programs\node-portable\node-v24.22.1-win-x64\node.exe" set "PATH=%LOCALAPPDATA%\Programs\node-portable\node-v24.22.1-win-x64;%PATH%"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found. Install official Node.js 24 with npm, reopen this terminal, and try again.
  echo See docs\WINDOWS_SETUP.md for the portable Node PATH option.
  pause
  exit /b 1
)
node -e "if(Number(process.versions.node.split('.')[0])<24){console.error('Node.js 24 or later is required');process.exit(1)}"
if errorlevel 1 (
  pause
  exit /b 1
)
where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo npm was not found. Repair the Node.js installation with npm enabled.
  pause
  exit /b 1
)
call npm.cmd ci
if errorlevel 1 (
  echo Dependency installation failed. Read the error above; do not continue with a partial install.
  pause
  exit /b 1
)
call npm.cmd run dev
if errorlevel 1 (
  echo Startup failed. See docs\WINDOWS_SETUP.md and the error above.
  pause
  exit /b 1
)
