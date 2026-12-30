@echo off
title SIPSI Absensi - Stop Server
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop-sipsi.ps1"
echo.
pause
