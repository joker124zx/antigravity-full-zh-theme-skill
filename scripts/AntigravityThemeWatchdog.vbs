Option Explicit
On Error Resume Next
Dim wmi, procs, myCount, wsh, fso, homeDir, scriptsDir, masterFile, targetFile, badgeFile, killedStub, p
Set wmi = GetObject("winmgmts:\\.\root\cimv2")
If Err.Number <> 0 Then WScript.Quit 0
Set procs = wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name='wscript.exe' AND CommandLine LIKE '%AntigravityThemeWatchdog.vbs%'")
myCount = 0
If Not (procs Is Nothing) Then myCount = procs.Count
If myCount > 1 Then WScript.Quit 0
Set wsh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
homeDir = wsh.ExpandEnvironmentStrings("%USERPROFILE%")
scriptsDir = homeDir & "\.gemini\antigravity\scripts"
masterFile = scriptsDir & "\antigravity-enhanced-daemon.mjs"
targetFile = scriptsDir & "\antigravity-font-daemon.mjs"
badgeFile = scriptsDir & "\ag-badge-watcher.mjs"
Do
  Err.Clear
  killedStub = False
  If fso.FileExists(masterFile) Then
    If (Not fso.FileExists(targetFile)) Or (fso.GetFile(targetFile).Size < 4096) Then
      fso.CopyFile masterFile, targetFile, True
      Set procs = wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name='node.exe' AND (CommandLine LIKE '%antigravity-font-daemon.mjs%' OR CommandLine LIKE '%theme-patch%daemon.mjs%')")
      If Not (procs Is Nothing) Then
        For Each p In procs
          p.Terminate()
        Next
      End If
      killedStub = True
      WScript.Sleep 400
    End If
  End If
  Set procs = wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name='node.exe' AND (CommandLine LIKE '%antigravity-font-daemon.mjs%' OR CommandLine LIKE '%theme-patch%daemon.mjs%')")
  If Err.Number = 0 Then
    If killedStub Or procs.Count = 0 Then
      wsh.Run """C:\Program Files\nodejs\node.exe"" --disable-warning=ExperimentalWarning """ & targetFile & """ --keep-alive", 0, False
    End If
  End If
  Set procs = wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name='node.exe' AND CommandLine LIKE '%ag-badge-watcher.mjs%'")
  If Err.Number = 0 And Not (procs Is Nothing) Then
    If procs.Count = 0 And fso.FileExists(badgeFile) Then
      wsh.Run """C:\Program Files\nodejs\node.exe"" --disable-warning=ExperimentalWarning """ & badgeFile & """", 0, False
    End If
  End If
  Set procs = Nothing
  WScript.Sleep 20000
Loop
