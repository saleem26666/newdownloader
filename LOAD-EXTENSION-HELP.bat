@echo off
title All Downloader - Load Extension Help
cd /d "%~dp0"

echo ========================================
echo  All Downloader Extension - How to load
echo ========================================
echo.
echo The Windows folder dialog only shows FOLDERS
echo (not files — that is normal).
echo.
echo manifest.json is inside the folder even if you
echo do not see it in the dialog.
echo.
echo STEPS:
echo  1. Chrome: chrome://extensions
echo  2. Turn on Developer mode
echo  3. Click Load unpacked
echo  4. Go to this folder:
echo.
echo     %~dp0extension
echo.
echo  5. SELECT the "extension" folder
echo     (do not open it — do not click icons inside)
echo  6. Click "Select Folder"
echo.
echo Opening Explorer on the extension folder...
echo.
explorer /select,"%~dp0extension\manifest.json"
start "" chrome "chrome://extensions"
pause
