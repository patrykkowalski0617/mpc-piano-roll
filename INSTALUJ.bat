@echo off
set "T=%LOCALAPPDATA%\MPCPianoRoll"
if not exist "%T%" mkdir "%T%"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*MPCPianoRoll\server.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId }"
copy /y "%~dp0app\server.ps1" "%T%\" >nul || goto err
copy /y "%~dp0app\index.html" "%T%\" >nul || goto err
copy /y "%~dp0app\music.js" "%T%\" >nul || goto err
copy /y "%~dp0app\run.vbs" "%T%\" >nul || goto err
copy /y "%~dp0app\icon.ico" "%T%\" >nul || goto err
powershell -NoProfile -ExecutionPolicy Bypass -Command "$w=New-Object -ComObject WScript.Shell; foreach($p in @(@([Environment]::GetFolderPath('Startup'),''),@([Environment]::GetFolderPath('Desktop'),' open'))){$s=$w.CreateShortcut((Join-Path $p[0] 'MPC Piano Roll.lnk')); $s.TargetPath='wscript.exe'; $s.IconLocation=$env:T+'\icon.ico'; $s.Arguments='\"'+$env:T+'\run.vbs\"'+$p[1]; $s.Save()}" || goto err
wscript "%T%\run.vbs" open
echo Gotowe. Okno piano rolla powinno sie zaraz otworzyc.
timeout /t 5 >nul
exit /b 0
:err
echo Cos poszlo nie tak - zrob zdjecie tego okna i pokaz Claude.
pause
exit /b 1
