@echo off
title Fix Startup Error
echo Removing broken PersonalDownloader.vbs...
del /f /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\PersonalDownloader.vbs" 2>nul

echo Creating All Downloader startup...
(
echo ' All Downloader auto-start
echo Set sh = CreateObject^("WScript.Shell"^)
echo Dim app
echo app = sh.ExpandEnvironmentStrings^("%%LOCALAPPDATA%%\All Downloader"^)
echo If CreateObject^("Scripting.FileSystemObject"^).FileExists^(app ^& "\START.bat"^) Then
echo   sh.CurrentDirectory = app
echo   sh.Run """" ^& app ^& "\START.bat""", 0, False
echo End If
) > "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\AllDownloader.vbs"

echo.
echo DONE.
echo Purana error wala script delete.
echo All Downloader will start automatically at Windows login.
pause
