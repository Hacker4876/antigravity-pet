Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
electronExe = appDir & "\node_modules\electron\dist\electron.exe"
WshShell.CurrentDirectory = appDir
If fso.FileExists(electronExe) Then
  WshShell.Run """" & electronExe & """ .", 0, False
Else
  WshShell.Run "cmd /c npx.cmd electron .", 0, False
End If
