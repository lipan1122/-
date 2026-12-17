@echo off
rem Genie Game Toolkit build (run from "x64 Native Tools Command Prompt for VS 2019/2022")
setlocal
cd /d "%~dp0"
echo === build client ===
cl /nologo /std:c++17 /O2 /EHsc /DUNICODE /D_UNICODE /Fe:client\rw_client.exe client\rw_client.cpp
if errorlevel 1 exit /b 1
echo === build manual_map ===
cl /nologo /std:c++17 /O2 /EHsc /Fe:injector\manual_map.exe injector\manual_map.cpp
if errorlevel 1 exit /b 1
echo === build esp_overlay ===
cl /nologo /std:c++17 /O2 /EHsc /DUNICODE /D_UNICODE /Fe:esp\esp_overlay.exe esp\esp_overlay.cpp user32.lib gdi32.lib
if errorlevel 1 exit /b 1
echo === build aimbot ===
cl /nologo /std:c++17 /O2 /EHsc /DUNICODE /D_UNICODE /Fe:aimbot\aimbot.exe aimbot\aimbot.cpp user32.lib
if errorlevel 1 exit /b 1
echo === build driver (requires WDK + elevated shell) ===
call driver\build_driver.bat
echo [DONE] outputs: client\rw_client.exe injector\manual_map.exe esp\esp_overlay.exe aimbot\aimbot.exe driver\RwDriver.sys
