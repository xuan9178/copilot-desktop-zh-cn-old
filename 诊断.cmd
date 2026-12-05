@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Copilot ZH - Doctor

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22+ is required: https://nodejs.org
  pause
  exit /b 1
)

if exist "D:\GitHub Copilot\github.exe" (
  tasklist /FI "IMAGENAME eq github.exe" 2>nul | find /I "github.exe" >nul
  if errorlevel 1 (
    echo Starting Copilot, please wait 12 seconds...
    start "" "D:\GitHub Copilot\github.exe"
    timeout /t 12 /nobreak >nul
  )
)

node src\cli.js doctor > doctor-output.txt 2>&1
type doctor-output.txt
echo.
echo Saved to doctor-output.txt
pause
