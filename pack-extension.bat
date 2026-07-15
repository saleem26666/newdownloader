@echo off
title Pack All Downloader Extension ZIP
cd /d "%~dp0"

set "OUT=%~dp0dist"
set "STAGE=%TEMP%\AllDownloader-Extension-pack"
set "ZIP=%OUT%\AllDownloader-Extension.zip"

if not exist "%OUT%" mkdir "%OUT%"
if exist "%STAGE%" rmdir /s /q "%STAGE%"
mkdir "%STAGE%\AllDownloader-Extension"

echo Copying extension files...
xcopy /E /I /Y "%~dp0extension\*" "%STAGE%\AllDownloader-Extension\" >nul
if errorlevel 1 (
  echo ERROR: could not copy extension folder
  pause
  exit /b 1
)

copy /Y "%~dp0CLIENT-INSTALL-EXTENSION.bat" "%STAGE%\INSTALL-EXTENSION.bat" >nul
copy /Y "%~dp0extension\HOW-TO-INSTALL.txt" "%STAGE%\HOW-TO-INSTALL.txt" >nul

if exist "%ZIP%" del /f /q "%ZIP%"
powershell -NoProfile -Command "Compress-Archive -Path '%STAGE%\*' -DestinationPath '%ZIP%' -Force"
if errorlevel 1 (
  echo ERROR: zip failed
  pause
  exit /b 1
)

rmdir /s /q "%STAGE%"
echo.
echo OK: %ZIP%
echo Give this ZIP to clients. They unzip, run INSTALL-EXTENSION.bat
echo.
pause
