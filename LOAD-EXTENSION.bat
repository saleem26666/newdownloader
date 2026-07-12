@echo off
title All Downloader - Load Extension (IMPORTANT)
cd /d "%~dp0"

set "SRC=%~dp0extension"
set "DEST=%LOCALAPPDATA%\AllDownloader\extension"
set "DESK=%USERPROFILE%\Desktop\SELECT-THIS-AllDownloader-Extension"

echo ============================================
echo  All Downloader - Prepare Extension Folder
echo ============================================
echo.

if not exist "%SRC%\manifest.json" (
  echo ERROR: Install folder missing extension\manifest.json
  echo Path: %SRC%
  pause
  exit /b 1
)

if not exist "%LOCALAPPDATA%\AllDownloader" mkdir "%LOCALAPPDATA%\AllDownloader"
if exist "%DEST%" rmdir /s /q "%DEST%"
mkdir "%DEST%"
xcopy /E /I /Y "%SRC%\*" "%DEST%\" >nul

if exist "%DESK%" rmdir /s /q "%DESK%"
mkdir "%DESK%"
xcopy /E /I /Y "%SRC%\*" "%DESK%\" >nul

if not exist "%DEST%\manifest.json" (
  echo ERROR: copy failed
  pause
  exit /b 1
)

echo OK. Extension ready.
echo.
echo ============================================
echo  LOAD UNPACKED - SELECT THIS FOLDER ONLY:
echo  %DESK%
echo ============================================
echo.
echo Inside that folder you MUST see: manifest.json
echo Do NOT open / select the "icons" subfolder.
echo.
echo Steps:
echo  1. chrome://extensions
echo  2. Developer mode ON
echo  3. Load unpacked
echo  4. Select Desktop folder: SELECT-THIS-AllDownloader-Extension
echo  5. Confirm All Downloader card is Enabled
echo.

explorer "%DESK%"
start "" "chrome" "chrome://extensions" 2>nul
if errorlevel 1 start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "chrome://extensions" 2>nul

echo.
pause
