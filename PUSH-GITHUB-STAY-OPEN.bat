@echo off
title All Downloader - Push (window stays open)
cd /d "%~dp0"
echo.
echo PowerShell script chal rahi hai — window band NAHI hogi.
echo.
powershell.exe -NoExit -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\push-github.ps1"
pause
