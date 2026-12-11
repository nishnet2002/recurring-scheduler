Set shell = CreateObject("WScript.Shell")
Set fileSystem = CreateObject("Scripting.FileSystemObject")
shell.CurrentDirectory = fileSystem.GetParentFolderName(WScript.ScriptFullName)
shell.Run "cmd /c npm run preview -- --host localhost --port 4173 --strictPort", 0, False
