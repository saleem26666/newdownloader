@echo off
title All Downloader - Push to GitHub
cd /d "%~dp0"

rem Keep this window open even if something fails
set "REPO_NAME=all-downloader"
set "GITHUB_USER=saleem26666"
set "BRANCH=main"

echo.
echo ============================================
echo   All Downloader - GitHub Push
echo   Repo: https://github.com/%GITHUB_USER%/%REPO_NAME%
echo ============================================
echo.
echo Folder: %CD%
echo.

where git >nul 2>&1
if errorlevel 1 (
  echo ERROR: Git not found. Install from https://git-scm.com
  echo.
  goto end
)

if not exist ".gitignore" (
  echo ERROR: .gitignore missing in this folder.
  echo Make sure you opened: D:\newdownloder\PUSH-GITHUB.bat
  echo.
  goto end
)

if not exist ".git" (
  echo Initializing git repo...
  git init -b %BRANCH%
  if errorlevel 1 (
    git init
    git branch -M %BRANCH%
  )
)

echo Staging files...
git add -A
echo.
git status --short
echo.

set "MSG=All Downloader initial push"
echo Commit message: %MSG%

git diff --cached --quiet
if errorlevel 1 (
  git commit -m "%MSG%"
  if errorlevel 1 (
    echo Commit failed. If "nothing to commit" appeared, that is OK.
  )
) else (
  echo No new changes to commit ^(maybe already committed^).
)

echo.
git remote remove origin 2>nul
git remote add origin "https://github.com/%GITHUB_USER%/%REPO_NAME%.git"
echo Remote set: https://github.com/%GITHUB_USER%/%REPO_NAME%.git
echo.

where gh >nul 2>&1
if not errorlevel 1 (
  echo Checking GitHub CLI login...
  gh auth status
  if errorlevel 1 (
    echo.
    echo Login required — browser may open...
    gh auth login
  )
)

echo.
echo Pushing to GitHub...
git push -u origin %BRANCH%
if errorlevel 1 (
  echo.
  echo ========== PUSH FAILED ==========
  echo 1. Repo empty hona chahiye: https://github.com/%GITHUB_USER%/%REPO_NAME%
  echo 2. Login try karo:  gh auth login
  echo 3. Phir is bat file ko dobara chalao
  echo =================================
  echo.
  goto end
)

echo.
echo ========== SUCCESS ==========
echo https://github.com/%GITHUB_USER%/%REPO_NAME%
echo =============================
echo.
start "" "https://github.com/%GITHUB_USER%/%REPO_NAME%"

:end
echo.
echo ---- Ye window band karne ke liye koi bhi key dabao ----
pause >nul
exit /b 0
