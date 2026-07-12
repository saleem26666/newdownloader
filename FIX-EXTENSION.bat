@echo off
title All Downloader - Fix Extension
cd /d "%~dp0"

set "DEST=%LOCALAPPDATA%\AllDownloader\extension"
echo Copying extension to:
echo   %DEST%

if not exist "%LOCALAPPDATA%\AllDownloader" mkdir "%LOCALAPPDATA%\AllDownloader"
if exist "%DEST%" rmdir /s /q "%DEST%"
xcopy /E /I /Y "%~dp0extension\*" "%DEST%\" >nul
if not exist "%DEST%\manifest.json" (
  echo FAILED: manifest.json missing
  pause
  exit /b 1
)

echo.
echo OK. Files in folder:
dir /b "%DEST%"
echo.
echo NEXT STEPS (English):
echo  1. Open chrome://extensions
echo  2. Turn Developer mode ON
echo  3. Click Load unpacked
echo  4. Paste this path in the folder window address bar and press Enter:
echo     %DEST%
echo  5. Click Select Folder
echo  6. Confirm "All Downloader" card appears and is Enabled
echo  7. Keep Developer mode ON, then restart Chrome — extension should stay
echo.
explorer "%DEST%"
start "" "chrome://extensions"
pause
