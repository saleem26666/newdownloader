@echo off
title All Downloader — Install Extension
cd /d "%~dp0"

set "SRC="
if exist "%~dp0AllDownloader-Extension\manifest.json" set "SRC=%~dp0AllDownloader-Extension"
if not defined SRC if exist "%~dp0extension\manifest.json" set "SRC=%~dp0extension"
if not defined SRC if exist "%~dp0manifest.json" set "SRC=%~dp0"

if not defined SRC (
  echo ERROR: Extension folder not found.
  echo Unzip AllDownloader-Extension.zip first, then run this file again.
  pause
  exit /b 1
)

set "DEST=%USERPROFILE%\Desktop\AllDownloader-Extension"
echo.
echo Copying extension to Desktop...
echo   FROM: %SRC%
echo   TO:   %DEST%
echo.
if exist "%DEST%" rmdir /s /q "%DEST%" 2>nul
mkdir "%DEST%" 2>nul
xcopy /E /I /Y "%SRC%\*" "%DEST%\" >nul
if not exist "%DEST%\manifest.json" (
  echo ERROR: Copy failed. Try running as the same Windows user who uses Chrome.
  pause
  exit /b 1
)

echo Opening the extension folder and browser pages...
explorer "%DEST%"
timeout /t 1 /nobreak >nul

start "" "chrome" "chrome://extensions" 2>nul
start "" "msedge" "edge://extensions" 2>nul
start "" "opera" "opera://extensions" 2>nul

echo.
echo ============================================================
echo  DO THESE 4 STEPS IN THE BROWSER:
echo.
echo  1. Turn ON  Developer mode  (top-right switch)
echo  2. Click    Load unpacked
echo  3. Select folder on Desktop:
echo       AllDownloader-Extension
echo     (folder that has manifest.json inside)
echo  4. Click Allow / Enable if the browser asks
echo.
echo  Browser NEVER auto-allows — you must click Allow yourself.
echo ============================================================
echo.
pause
