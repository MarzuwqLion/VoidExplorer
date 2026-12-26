@echo off
rem Opens the game in your usual browser. Nothing has to be installed and no internet is needed.
rem The whole game is in one file, play\Sojourner.html. After a change to the source, make it again with: npm run build:play
setlocal
title Sojourner
set "GAME=%~dp0play\Sojourner.html"
if exist "%GAME%" goto play

echo.
echo   The game file is missing. It should be here:
echo   "%GAME%"
echo.
echo   If you downloaded the project as a ZIP, choose "Extract all" first,
echo   then start this file from the extracted folder.
echo.
pause
exit /b 1

:play
start "" "%GAME%"
exit /b 0
