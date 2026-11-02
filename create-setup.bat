@echo off
setlocal EnableDelayedExpansion
title VELA PDF Reader - Installer Builder

:: 1. Check if current folder path contains '(', ')', or '$'
set "CURRENT_DIR=%CD%"

echo %CURRENT_DIR% | findstr /C:"(" >nul
if %ERRORLEVEL% equ 0 goto PATH_WARNING

echo %CURRENT_DIR% | findstr /C:")" >nul
if %ERRORLEVEL% equ 0 goto PATH_WARNING

echo %CURRENT_DIR% | findstr /C:"$" >nul
if %ERRORLEVEL% equ 0 goto PATH_WARNING

goto START_BUILD

:PATH_WARNING
cls
echo =====================================================================
echo  [ERROR] INVALID FOLDER PATH DETECTED
echo =====================================================================
echo.
echo The current directory path contains special characters (parentheses or $):
echo   "%CURRENT_DIR%"
echo.
echo Windows build tools and Electron-Builder may fail or corrupt when
echo run inside folder paths containing "(", ")", or "$".
echo.
echo Please move this project folder to a plain path such as:
echo   C:\dev\vela-pdf-reader
echo.
echo =====================================================================
echo.
pause
exit /b 1

:START_BUILD
cls
echo =====================================================================
echo           VELA PDF Reader - Native Windows Installer Build
echo =====================================================================
echo.
echo Working Directory: %CURRENT_DIR%
echo.

:: 2. Install dependencies safely
echo [1/2] Installing dependencies...
call npm install --legacy-peer-deps
if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Dependency installation failed!
    goto BUILD_FAILED
)

:: 3. Run build and packaging
echo.
echo [2/2] Building frontend assets and packaging Windows desktop installer...
call npm run electron:build
if %ERRORLEVEL% neq 0 goto BUILD_FAILED

goto BUILD_SUCCESS

:BUILD_FAILED
echo.
echo =====================================================================
echo  [ERROR] BUILD FAILED!
echo =====================================================================
echo.
echo Common fixes for Windows Electron builds:
echo.
echo   1. Turn Windows Developer Mode ON and clear the winCodeSign cache:
echo      - Go to Windows Settings -^> Privacy ^& Security -^> For developers -^> Developer Mode: ON
echo      - Delete cache folder: %%LOCALAPPDATA%%\electron-builder\Cache\winCodeSign
echo.
echo   2. Close any running instances of VELA and temporarily pause antivirus:
echo      - If VELA.exe is running or locked by Windows Defender, electron-builder cannot overwrite it.
echo.
echo   3. Check internet connection:
echo      - Required to download Electron binary headers and NSIS tools on the first build.
echo.
echo =====================================================================
echo.
pause
exit /b 1

:BUILD_SUCCESS
cls
echo =====================================================================
echo  [SUCCESS] VELA INSTALLER BUILT SUCCESSFULLY!
echo =====================================================================
echo.
set "TARGET_EXE="
for %%F in ("%CURRENT_DIR%\release\VELA-Setup-*.exe") do set "TARGET_EXE=%%~fF"
if not defined TARGET_EXE if exist "%CURRENT_DIR%\release\VELA-Setup.exe" set "TARGET_EXE=%CURRENT_DIR%\release\VELA-Setup.exe"

if defined TARGET_EXE (
    if exist "%TARGET_EXE%" (
        for %%F in ("%TARGET_EXE%") do (
            set /a SIZE_MB=%%~zF / 1048576
            echo   File: %%~fF
            echo   Size: !SIZE_MB! MB (%%~zF bytes)
        )
    )
) else (
    echo   Installer folder: %CURRENT_DIR%\release\
)

echo.
echo Opening release folder in Windows Explorer...
start "" explorer "%CURRENT_DIR%\release"
echo.
echo =====================================================================
echo.
pause
exit /b 0
