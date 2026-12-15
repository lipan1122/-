@echo off
chcp 65001 >nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Force %*
set "EC=%ERRORLEVEL%"
if not defined NO_PAUSE (echo %cmdcmdline% | find /i "/c" >nul && pause)
exit /b %EC%
