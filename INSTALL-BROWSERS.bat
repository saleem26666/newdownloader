@echo off
title All Downloader - Install Browser Extensions
cd /d "%~dp0"

echo Syncing extension folder...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-browsers.ps1" -InstallDir "%~dp0." -LaunchBrowsers

echo.
echo Extension folder (for Load unpacked):
echo   %LOCALAPPDATA%\AllDownloader\extension
echo   %~dp0extension
echo.
echo Opening extension folder now...
if exist "%LOCALAPPDATA%\AllDownloader\extension\manifest.json" (
  explorer "%LOCALAPPDATA%\AllDownloader\extension"
) else (
  explorer "%~dp0extension"
)

echo.
echo If Allow popup did not appear:
echo  1. Open chrome://extensions
echo  2. Developer mode ON
echo  3. Load unpacked → select the folder that just opened
echo.
pause
