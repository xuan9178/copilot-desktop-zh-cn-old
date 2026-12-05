Option Explicit
Dim fso, sh, base, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
base = fso.GetParentFolderName(WScript.ScriptFullName)

cmd = "powershell -NoProfile -Command ""Get-CimInstance Win32_Process -Filter 'Name=''node.exe''' | Where-Object { $_.CommandLine -like '*src\cli.js start*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"""
sh.Run cmd, 0, True

If fso.FileExists(base & "\injector.pid") Then fso.DeleteFile base & "\injector.pid", True
MsgBox "Stopped. Refresh Copilot to switch back to English.", 64, "GitHub Copilot ZH"
