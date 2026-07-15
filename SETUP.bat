@echo off
title All Downloader Setup
cd /d "%~dp0"
set "SILENT=0"
if /i "%~1"=="/silent" set "SILENT=1"

rem Prefer freshly installed Node even if PATH not refreshed yet
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
if exist "%LocalAppData%\Programs\node\node.exe" set "PATH=%LocalAppData%\Programs\node;%PATH%"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js missing — installing from bundled MSI...
  set "NODEMSI=%~dp0installer\redistrib\node-v24.18.0-x64.msi"
  if exist "%NODEMSI%" (
    msiexec /i "%NODEMSI%" /qn /norestart ACCEPTLICENSE=yes
    if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
    if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
  )
)
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js required. Bundled MSI not found or install failed.
  echo Re-run AllDownloader-Setup.exe v1.8+ as Administrator.
  if "%SILENT%"=="0" pause
  exit /b 1
)

rem --- Fast path: everything already bundled in the EXE ---
if exist "node_modules\express" if exist "bin\yt-dlp.exe" if exist "bin\ffmpeg.exe" (
  echo Packages + yt-dlp + ffmpeg already present. Skipping downloads.
  echo Setup complete.
  if "%SILENT%"=="0" pause
  exit /b 0
)

if not exist "node_modules\express" (
  echo Installing packages...
  call npm install --omit=dev
  if errorlevel 1 (
    echo npm install failed
    if "%SILENT%"=="0" pause
    exit /b 1
  )
) else (
  echo Packages already present.
)

if not exist "bin\yt-dlp.exe" goto needbins
if not exist "bin\ffmpeg.exe" goto needbins
echo yt-dlp + ffmpeg already present.
goto done

:needbins
echo Downloading missing tools (yt-dlp / ffmpeg)...
call npm run setup
if errorlevel 1 (
  echo setup failed - check internet
  if "%SILENT%"=="0" pause
  exit /b 1
)

:done
echo.
echo Setup complete. Run START.bat next.
if "%SILENT%"=="0" pause
exit /b 0
