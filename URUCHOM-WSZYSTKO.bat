@echo off
setlocal
cd /d "%~dp0" || goto err

echo [1/3] Instalacja narzedzia...
call "%~dp0INSTALUJ.bat" || goto err
cd /d "%~dp0" || goto err

set "OLD=%~d0\2026\Remakes\MPC Piano Roll"
if not exist "%OLD%" goto tools
if not exist "%~d0\_DO_USUNIECIA" mkdir "%~d0\_DO_USUNIECIA"
move "%OLD%" "%~d0\_DO_USUNIECIA\MPC Piano Roll stare %RANDOM%" >nul || echo Nie udalo sie przeniesc starego folderu - mozna to zrobic recznie.
:tools

echo [2/3] Sprawdzam git...
where git >nul 2>nul || winget install --id Git.Git -e --source winget
set "PATH=%PATH%;%ProgramFiles%\Git\cmd"
where git >nul 2>nul || goto err

echo [3/3] Wysylam na GitHub...
set "URL=https://github.com/patrykkowalski0617/mpc-piano-roll.git"
if not exist .git git init || goto err
git symbolic-ref HEAD refs/heads/main || goto err
set "R=%CD%"
git status >nul 2>nul || git config --global --add safe.directory "%R:\=/%"
git config user.name >nul || git config user.name "patrykkowalski0617"
git config user.email >nul || git config user.email "patrykkowalski0617@users.noreply.github.com"
git remote get-url origin >nul 2>nul || git remote add origin "%URL%"
git remote set-url origin "%URL%" || goto err
rem keep whatever is already in the GitHub repo, our files go on top
git fetch -q origin main 2>nul && git reset -q origin/main
git add README.md .gitattributes INSTALUJ.bat ODINSTALUJ.bat URUCHOM-WSZYSTKO.bat app || goto err
git diff --cached --quiet || git commit -m "MPC Piano Roll" || goto err
git push -u origin main || goto err
echo.
echo Gotowe: https://github.com/patrykkowalski0617/mpc-piano-roll
pause
exit /b 0
:err
echo.
echo Cos poszlo nie tak - zrob zdjecie tego okna i pokaz Claude.
pause
exit /b 1
