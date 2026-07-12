@echo off
title Update yt-dlp
cd /d "%~dp0"
if not exist "bin\yt-dlp.exe" (
  echo yt-dlp missing - run SETUP.bat
  pause
  exit /b 1
)
echo Updating yt-dlp...
"bin\yt-dlp.exe" -U
echo.
echo Done. Run START.bat next.
echo Tip: For YouTube cookie auth, close Chrome before downloading.
pause
