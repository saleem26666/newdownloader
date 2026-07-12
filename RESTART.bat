@echo off
title All Downloader Restart
cd /d "%~dp0"
echo Stopping old All Downloader on port 9460...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":9460" ^| findstr LISTENING') do (
  echo Killing PID %%a
  taskkill /F /PID %%a >nul 2>&1
)
ping 127.0.0.1 -n 2 >nul
echo Starting All Downloader with new code...
start "" /B node server.js --background
ping 127.0.0.1 -n 2 >nul
call "%~dp0scripts\launch-tray.bat"
echo Done. Open http://127.0.0.1:9460/
start "" "http://127.0.0.1:9460/"
exit /b 0
