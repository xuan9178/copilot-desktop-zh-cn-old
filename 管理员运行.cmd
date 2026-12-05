@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Copilot ZH - Admin

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Asking for administrator permission...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

reg add "HKLM\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments" /v github.exe /t REG_SZ /d "--remote-debugging-port=9222 --lang=zh-CN" /f
if errorlevel 1 (
  echo Failed to write the machine-level setting.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22+ is required: https://nodejs.org
  pause
  exit /b 1
)

echo Done. Starting Copilot...
node src\cli.js start
pause
