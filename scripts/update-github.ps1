# All Downloader - update GitHub (safe ASCII-only script)
# Double-click UPDATE-GITHUB.bat  OR run:
#   powershell -ExecutionPolicy Bypass -File .\scripts\update-github.ps1

param(
  [string]$Message = ""
)

$ErrorActionPreference = "Continue"
Set-Location (Split-Path -Parent $PSScriptRoot)

$repo = "https://github.com/saleem26666/all-downloader.git"
$branch = "main"

Write-Host ""
Write-Host "=== All Downloader UPDATE GitHub ===" -ForegroundColor Cyan
Write-Host $repo
Write-Host ("Folder: {0}" -f (Get-Location))
Write-Host ""

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "ERROR: Install Git from https://git-scm.com" -ForegroundColor Red
  Read-Host "Enter dabao"
  exit 1
}

if (-not (Test-Path ".\.git")) {
  git init -b $branch
  if ($LASTEXITCODE -ne 0) {
    git init
    git branch -M $branch
  }
}

git remote remove origin 2>$null
git remote add origin $repo

git add -A
git status --short

$pending = @(git diff --cached --name-only)
if ($pending.Count -eq 0) {
  Write-Host "Koi naya change nahi."
  Read-Host "Enter dabao"
  exit 0
}

if (-not $Message) {
  $Message = Read-Host "Commit message (Enter = update)"
  if (-not $Message) { $Message = "update" }
}

git commit -m $Message
git push -u origin $branch

if ($LASTEXITCODE -ne 0) {
  Write-Host "PUSH FAIL. Run: gh auth login" -ForegroundColor Yellow
  Read-Host "Enter dabao"
  exit 1
}

Write-Host "SUCCESS" -ForegroundColor Green
Write-Host "https://github.com/saleem26666/all-downloader"
Start-Process "https://github.com/saleem26666/all-downloader"
Read-Host "Enter dabao"
exit 0
