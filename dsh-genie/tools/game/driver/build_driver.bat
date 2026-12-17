@echo off
rem GenieRW driver build — x64 WDK required
rem 用法:
rem   build_driver.bat            (自动探测 WDK 用 cl/link)
rem   build_driver.bat clean
setlocal enabledelayedexpansion
cd /d "%~dp0"

set WDK_ROOT=C:\Program Files (x86)\Windows Kits\10
set WDK_VER=10.0.22621.0
if not exist "%WDK_ROOT%\Include\%WDK_VER%" (
  for /f "delims=" %%v in ('dir /b /ad "%WDK_ROOT%\Include" 2^>nul ^| findstr /r "^10\." ^| sort /r') do (
    set WDK_VER=%%v & goto :found
  )
)
:found
set INC=%WDK_ROOT%\Include\%WDK_VER%
set LIB=%WDK_ROOT%\Lib\%WDK_VER%

if "%1"=="clean" (
  del /q *.obj *.sys *.pdb 2>nul
  exit /b 0
)

cl /nologo /kernel /GS- /Gz /W4 /O2 /c /DUNICODE /D_UNICODE ^
  /I"%INC%\km" /I"%INC%\km\crt" /I"%INC%\shared" ^
  /FI"%INC%\km\warning.h" RwDriver.c
if errorlevel 1 exit /b 1

link /nologo /driver /entry:DriverEntry /subsystem:native /nodefaultlib ^
  /LIBPATH:"%LIB%\km\x64" ^
  /OUT:RwDriver.sys RwDriver.obj ^
  ntoskrnl.lib BufferOverflowK.lib hal.lib wmilib.lib
if errorlevel 1 exit /b 1
echo [OK] built %~dp0RwDriver.sys
echo 测试签名/加载（管理员 PowerShell）:
echo   bcdedit /set testsigning on   ^&^& 重启
echo   sc create GenieRw type= kernel start= demand binPath= "%CD%\RwDriver.sys"
echo   sc start GenieRw
echo 或使用 BYOVD/虚机加载；卸载: sc stop GenieRw ^&^& sc delete GenieRw
