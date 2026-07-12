# All Downloader - push to GitHub (PowerShell)
# Run:  powershell -ExecutionPolicy Bypass -File .\scripts\push-github.ps1
# Or double-click: PUSH-GITHUB.bat

param(
  [string]$GitHubUser = "saleem26666",
  [string]$RepoName = "all-downloader",
  [string]$Branch = "main",
  [string]$Message = "All Downloader: initial commit",
  [ValidateSet("public", "private")]
  [string]$Visibility = "public"
)

$ErrorActionPreference = "Continue"
Set-Location (Split-Path -Parent $PSScriptRoot)

if (-not (Test-Path ".\package.json")) {
  throw "Run this from All Downloader project. package.json not found."
}

Write-Host ""
Write-Host "=== All Downloader -> GitHub ===" -ForegroundColor Cyan
Write-Host ("https://github.com/{0}/{1}" -f $GitHubUser, $RepoName)
Write-Host ("Folder: {0}" -f (Get-Location))
Write-Host ""

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw "Git not installed. Install from https://git-scm.com"
}

if (-not (Test-Path ".\.gitignore")) {
  throw ".gitignore missing - aborting"
}

if (-not (Test-Path ".\.git")) {
  Write-Host "Initializing git..."
  git init -b $Branch
  if ($LASTEXITCODE -ne 0) {
    git init
    git branch -M $Branch
  }
}

Write-Host "Staging files..."
git add -A
git status --short

$pending = @(git diff --cached --name-only)
if ($pending.Count -gt 0) {
  git commit -m $Message
} else {
  Write-Host "Nothing new to commit."
}

git remote remove origin 2>$null
git remote add origin ("https://github.com/{0}/{1}.git" -f $GitHubUser, $RepoName)
Write-Host ("Remote: https://github.com/{0}/{1}.git" -f $GitHubUser, $RepoName)

$hasGh = [bool](Get-Command gh -ErrorAction SilentlyContinue)
if ($hasGh) {
  Write-Host "Checking GitHub CLI..."
  gh auth status 2>$null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Login required..." -ForegroundColor Yellow
    gh auth login
  }
  gh repo view ("{0}/{1}" -f $GitHubUser, $RepoName) 2>$null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Creating GitHub repo..."
    gh repo create ("{0}/{1}" -f $GitHubUser, $RepoName) --$Visibility --source=. --remote=origin --push
    if ($LASTEXITCODE -eq 0) {
      Write-Host ("SUCCESS: https://github.com/{0}/{1}" -f $GitHubUser, $RepoName) -ForegroundColor Green
      Start-Process ("https://github.com/{0}/{1}" -f $GitHubUser, $RepoName)
      Write-Host ""
      Write-Host "Press Enter to close..."
      [void][System.Console]::ReadLine()
      exit 0
    }
  }
}

Write-Host "Pushing..."
git push -u origin $Branch
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "PUSH FAILED. Try:" -ForegroundColor Yellow
  Write-Host "1. Open https://github.com/new and create repo named all-downloader (empty)"
  Write-Host "2. Run: gh auth login"
  Write-Host "3. Run this script again"
  Write-Host ""
  Write-Host "Press Enter to close..."
  [void][System.Console]::ReadLine()
  exit 1
}

Write-Host ("SUCCESS: https://github.com/{0}/{1}" -f $GitHubUser, $RepoName) -ForegroundColor Green
Start-Process ("https://github.com/{0}/{1}" -f $GitHubUser, $RepoName)
Write-Host ""
Write-Host "Press Enter to close..."
[void][System.Console]::ReadLine()
exit 0
