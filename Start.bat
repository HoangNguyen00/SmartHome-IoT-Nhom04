@echo off
chcp 65001 >nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows-tools.ps1" start
set "result=%errorlevel%"
echo.
pause
exit /b %result%
