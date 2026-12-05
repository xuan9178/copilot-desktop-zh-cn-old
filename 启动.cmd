@echo off
chcp 65001 >nul
cd /d "%~dp0"
title GitHub Copilot ZH

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22+ is required: https://nodejs.org
  echo Install Node.js, then run this file again.
  pause
  exit /b 1
)

set "NODE_MAJOR="
for /f "delims=." %%v in ('node -p "process.versions.node" 2^>nul') do set "NODE_MAJOR=%%v"
if not defined NODE_MAJOR (
  echo Could not read the Node.js version.
  echo Please reinstall Node.js 22 or newer from https://nodejs.org
  pause
  exit /b 1
)
if %NODE_MAJOR% LSS 22 (
  echo Node.js 22+ is required. Current major version: %NODE_MAJOR%
  echo Download: https://nodejs.org
  pause
  exit /b 1
)

node src\cli.js start
echo.
echo Exit code: %ERRORLEVEL%
pause
