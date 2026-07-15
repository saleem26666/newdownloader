@echo off
title All Downloader
cd /d "%~dp0"

rem Prefer system Node even if PATH not refreshed after installer
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
if exist "%LocalAppData%\Programs\node\node.exe" set "PATH=%LocalAppData%\Programs\node;%PATH%"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js not found — installing from bundled MSI...
  set "NODEMSI=%~dp0installer\redistrib\node-v24.18.0-x64.msi"
  if not exist "%NODEMSI%" (
    echo ERROR: Bundled Node MSI missing: %NODEMSI%
    echo Install AllDownloader-Setup.exe v1.8+ again.
    pause
    exit /b 1
  )
  msiexec /i "%NODEMSI%" /qn /norestart ACCEPTLICENSE=yes
  if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
  if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
  where node >nul 2>&1
  if errorlevel 1 (
    echo Node install finished but node.exe not on PATH yet.
    echo Reboot once, then run All Downloader again.
    pause
    exit /b 1
  )
)

if not exist "node_modules\express" (
  echo First run setup...
  call SETUP.bat
)

if not exist "bin\yt-dlp.exe" call npm run setup

rem First-time: ask download folder (visible Downloads) + show app location
set "NEEDSETUP=1"
if exist "%LocalAppData%\AllDownloader\settings.json" (
  findstr /I /C:"\"setupDone\": true" "%LocalAppData%\AllDownloader\settings.json" >nul 2>&1 && set "NEEDSETUP=0"
)
if exist "%~dp0data\settings.json" (
  findstr /I /C:"\"setupDone\": true" "%~dp0data\settings.json" >nul 2>&1 && set "NEEDSETUP=0"
)
rem Force setup again if downloadDir still points at hidden AppData
if exist "%LocalAppData%\AllDownloader\settings.json" (
  findstr /I /C:"AppData" "%LocalAppData%\AllDownloader\settings.json" >nul 2>&1 && set "NEEDSETUP=1"
)
if exist "%~dp0data\settings.json" (
  findstr /I /C:"AppData" "%~dp0data\settings.json" >nul 2>&1 && set "NEEDSETUP=1"
)

if "%NEEDSETUP%"=="1" (
  echo Opening first-time setup — choose your download folder...
  powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0scripts\first-run-setup.ps1" -AppRoot "%~dp0"
)

call "%~dp0run-service.bat"
ping 127.0.0.1 -n 2 >nul
start "" "http://127.0.0.1:9460/"
exit /b 0
