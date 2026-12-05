@echo off
chcp 65001 >nul
set "LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\CopilotZH.lnk"

powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%LNK%'); $s.TargetPath='wscript.exe'; $s.Arguments='\"%~dp0后台守望.vbs\"'; $s.WorkingDirectory='%~dp0'; $s.Save()"
if errorlevel 1 (
  echo Failed to create the startup shortcut.
  pause
  exit /b 1
)

echo Done. Next time you open Copilot, Chinese will appear automatically.
echo When you close Copilot, the helper exits too.

start "" wscript.exe "%~dp0后台守望.vbs"
echo Started the watcher now.
pause
