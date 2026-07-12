@echo off
title Build All Downloader-Setup.exe (all-in-one)
cd /d "%~dp0.."
setlocal

set "ISCC="
if exist "%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" set "ISCC=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if exist "%ProgramFiles%\Inno Setup 6\ISCC.exe" set "ISCC=%ProgramFiles%\Inno Setup 6\ISCC.exe"
if exist "%LocalAppData%\Programs\Inno Setup 6\ISCC.exe" set "ISCC=%LocalAppData%\Programs\Inno Setup 6\ISCC.exe"

if not defined ISCC (
  echo Inno Setup 6 not found.
  echo Install from: https://jrsoftware.org/isdl.php
  pause
  exit /b 1
)

if not exist "installer\redistrib" mkdir "installer\redistrib"

set "NODE_MSI=node-v24.18.0-x64.msi"
if not exist "installer\redistrib\%NODE_MSI%" (
  if exist "D:\%NODE_MSI%" (
    echo Copying Node.js MSI from D:\ ...
    copy /Y "D:\%NODE_MSI%" "installer\redistrib\%NODE_MSI%" >nul
  ) else if exist "downloads\%NODE_MSI%" (
    echo Copying Node.js MSI from downloads\ ...
    copy /Y "downloads\%NODE_MSI%" "installer\redistrib\%NODE_MSI%" >nul
  )
)

if not exist "installer\redistrib\%NODE_MSI%" (
  echo Missing: installer\redistrib\%NODE_MSI%
  echo Put Node.js Windows x64 MSI there, then run BUILD-EXE.bat again.
  echo Download: https://nodejs.org/en/download
  pause
  exit /b 1
)

if not exist "dist" mkdir dist

echo Using: %ISCC%
echo Node MSI: installer\redistrib\%NODE_MSI%
echo Building all-in-one installer (All Downloader + Node.js)...
"%ISCC%" "installer\AllDownloader.iss"
if errorlevel 1 (
  echo BUILD FAILED
  pause
  exit /b 1
)

echo.
echo ========================================
echo  SUCCESS
echo  dist\AllDownloader-Setup.exe
echo ========================================
dir "dist\AllDownloader-Setup.exe"
echo.
echo New PC: run AllDownloader-Setup.exe only.
echo  - Node.js installs automatically if missing
echo  - ffmpeg / yt-dlp / packages are INSIDE the EXE (fast install)
echo  - Normal Chrome / Edge / Opera: click Allow (no extra shortcuts)
echo.
pause
