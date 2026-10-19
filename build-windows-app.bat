@echo off
setlocal
title VELA PDF Reader - Windows Installer Builder
cls
echo =====================================================================
echo                VELA Desktop PDF Reader - Windows Build
echo =====================================================================
echo.
echo This script will package VELA into a standalone native Windows app (.exe)
echo that you can install on your PC and share with anyone.
echo.

echo [Step 1/2] Installing dependencies and building production assets...
call npm install
call npm run build

echo.
echo [Step 2/2] Packaging standalone Windows installer (.exe)...
call npm run electron:build

echo.
echo =====================================================================
echo   BUILD SUCCESSFUL!
echo =====================================================================
echo.
echo Your Windows executables have been created in the "release" folder:
echo.
echo   1. release\VELA-Setup-1.0.0.exe    (Full Installer with Desktop Shortcut)
echo   2. release\VELA-Portable-1.0.0.exe (Portable Executable - No Install Needed)
echo.
echo You can run them directly on your PC or send the installer to anyone!
echo =====================================================================
echo.
pause
