@echo off
set "LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\CopilotZH.lnk"
if exist "%LNK%" (
  del "%LNK%"
  echo Removed. Copilot will no longer be translated automatically.
) else (
  echo Nothing to remove.
)
pause
