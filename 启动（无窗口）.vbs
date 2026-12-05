Option Explicit
Dim fso, sh, base
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
base = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = base

If sh.Run("cmd /c where node >nul 2>nul", 0, True) <> 0 Then
  MsgBox "Node.js 22+ is required." & vbCrLf & "Download: https://nodejs.org", 48, "GitHub Copilot ZH"
  WScript.Quit
End If

sh.Run "cmd /c node src\cli.js start", 0, False
