@echo off
setlocal
cd /d "%~dp0\.."
set "ROOT=%CD%"

powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'powershell.exe' -and $_.CommandLine -match 'tray\.ps1' -and $_.CommandLine -match 'All Downloader|newdownloder' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

start "" /B powershell.exe -sta -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%ROOT%\scripts\tray.ps1" -StatePath "%ROOT%\data\tray-state.json" -AppUrl "http://127.0.0.1:9460" -Folder "%ROOT%\downloads"
