@echo off
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*MPCPianoRoll\server.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId }; foreach($f in 'Startup','Desktop'){ Remove-Item (Join-Path ([Environment]::GetFolderPath($f)) 'MPC Piano Roll.lnk') -ErrorAction SilentlyContinue }"
rmdir /s /q "%LOCALAPPDATA%\MPCPianoRoll"
echo Usunieto.
pause
