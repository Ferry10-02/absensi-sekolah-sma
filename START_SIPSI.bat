@echo off
title SIPSI Absensi - Launcher
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-sipsi.ps1" -OpenBrowser %*
echo.
pause
