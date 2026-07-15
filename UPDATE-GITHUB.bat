@echo off
title All Downloader - Update GitHub
cd /d "%~dp0"

set "REPO=https://github.com/saleem26666/all-downloader.git"
set "BRANCH=main"

echo.
echo ========================================
echo   All Downloader - UPDATE GitHub
echo   %REPO%
echo ========================================
echo.
echo Folder: %CD%
echo.

where git >nul 2>&1
if errorlevel 1 (
  echo ERROR: Git install nahi hai. https://git-scm.com
  goto end
)

if not exist ".git" (
  echo Pehli dafa setup...
  git init -b %BRANCH%
  if errorlevel 1 (
    git init
    git branch -M %BRANCH%
  )
  git remote remove origin 2>nul
  git remote add origin %REPO%
)

git remote get-url origin >nul 2>&1
if errorlevel 1 (
  git remote add origin %REPO%
) else (
  git remote set-url origin %REPO%
)

echo Files add ho rahi hain...
git add -A

git status --short
echo.

git diff --cached --quiet
if not errorlevel 1 (
  echo Koi naya change nahi - GitHub pe pehle se latest hai.
  goto end
)

set "MSG="
set /p MSG=Commit message likho [Enter = update]: 
if "%MSG%"=="" set "MSG=update"

git commit -m "%MSG%"
if errorlevel 1 (
  echo Commit fail.
  goto end
)

echo.
echo GitHub pe push...
git push -u origin %BRANCH%
if errorlevel 1 (
  echo.
  echo PUSH FAIL. Try:
  echo   gh auth login
  echo   phir is bat ko dobara chalao
  goto end
)

echo.
echo ========================================
echo   SUCCESS - update GitHub pe aa gaya
echo   https://github.com/saleem26666/all-downloader
echo ========================================
start "" "https://github.com/saleem26666/all-downloader"

:end
echo.
echo Window band karne ke liye koi key dabao...
pause >nul
exit /b 0
