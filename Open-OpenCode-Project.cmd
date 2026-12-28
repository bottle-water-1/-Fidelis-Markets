@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title Fidelis Markets - OpenCode setup

echo ==============================================
echo  Fidelis Markets - OpenCode project launcher
echo ==============================================
echo.
echo Project folder: %CD%
echo.

where opencode >nul 2>nul
if %errorlevel%==0 goto :have_opencode

echo [1/3] OpenCode is not installed. Installing...
echo.

where winget >nul 2>nul
if %errorlevel%==0 (
  echo Trying winget...
  winget install --id SST.opencode -e --accept-package-agreements --accept-source-agreements
)

where opencode >nul 2>nul
if %errorlevel%==0 goto :installed

where npm >nul 2>nul
if %errorlevel%==0 (
  echo Trying npm global install...
  call npm install -g opencode-ai
)

where opencode >nul 2>nul
if %errorlevel%==0 goto :installed

echo.
echo OpenCode could not be installed automatically.
echo Install Node.js/npm from https://nodejs.org (then re-run this file),
echo or install OpenCode manually: https://opencode.ai
echo.
pause
exit /b 1

:installed
echo.
echo OpenCode install step finished.

:have_opencode
echo [2/3] OpenCode is available.
for /f "delims=" %%V in ('opencode --version 2^>nul') do (
  echo Version: %%V
  goto :version_done
)
:version_done
echo.

if not exist "node_modules" (
  echo [info] node_modules not found. If this is a fresh copy, run:
  echo        npm install
  echo        copy .env.example .env
  echo        npm run db:migrate
  echo.
)

echo [3/3] Starting OpenCode in this project...
echo.
echo IMPORTANT: This project includes AGENTS.md with full handoff context.
echo When OpenCode opens, ask it: "Read AGENTS.md and tell me the current
echo project status and what to continue next."
echo.

start "OpenCode" cmd /k "cd /d ""%~dp0"" && opencode ."
echo OpenCode launch command sent. You can close this window.
echo.
pause
exit /b 0