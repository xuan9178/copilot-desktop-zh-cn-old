Option Explicit
Dim fso, sh, base, svc, col
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
base = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = base

If sh.Run("cmd /c where node >nul 2>nul", 0, True) <> 0 Then
  MsgBox "Node.js 22+ is required. Download: https://nodejs.org", 48, "GitHub Copilot ZH"
  WScript.Quit
End If

Set svc = GetObject("winmgmts:\\.\root\cimv2")

Do
  Set col = svc.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name='github.exe'")
  If col.Count > 0 Then
    If Not InjectorAlive() Then
      sh.Run "cmd /c node src\cli.js start", 0, False
    End If
    Do While col.Count > 0
      WScript.Sleep 5000
      Set col = svc.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name='github.exe'")
    Loop
    StopInjector
  End If
  WScript.Sleep 5000
Loop

Function InjectorAlive()
  Dim pid, c
  InjectorAlive = False
  If Not fso.FileExists(base & "\injector.pid") Then Exit Function
  pid = Trim(fso.OpenTextFile(base & "\injector.pid", 1).ReadAll)
  If pid = "" Then Exit Function
  Set c = svc.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE ProcessId=" & pid)
  If c.Count > 0 Then InjectorAlive = True
End Function

Sub StopInjector()
  Dim pid
  If fso.FileExists(base & "\injector.pid") Then
    pid = Trim(fso.OpenTextFile(base & "\injector.pid", 1).ReadAll)
    If pid <> "" Then sh.Run "taskkill /PID " & pid & " /F", 0, False
    fso.DeleteFile base & "\injector.pid", True
  End If
End Sub
