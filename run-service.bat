@echo off
REM Force restart so new server.js code loads (old process keeps old code)
cd /d "%~dp0"
setlocal

where node >nul 2>&1
if errorlevel 1 exit /b 1

if not exist "node_modules\express" exit /b 1
if not exist "bin\yt-dlp.exe" exit /b 1

REM Kill any old listener on 9460 so code changes take effect
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":9460" ^| findstr LISTENING') do (
  taskkill /F /PID %%a >nul 2>&1
)
ping 127.0.0.1 -n 2 >nul

call "%~dp0scripts\launch-tray.bat"
start "" /B node server.js --background
exit /b 0
