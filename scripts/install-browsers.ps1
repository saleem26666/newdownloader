param(
  [string]$InstallDir = "",
  [switch]$LaunchBrowsers
)

$ErrorActionPreference = "Stop"

if (-not $InstallDir) {
  $InstallDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
} else {
  $InstallDir = (Resolve-Path -LiteralPath $InstallDir).Path
}

$extSource = Join-Path $InstallDir "extension"
$extDest = Join-Path $env:LOCALAPPDATA "AllDownloader\extension"
$profileFlag = "--disable-features=DisableLoadExtensionCommandLineSwitch"
$extArg = "--load-extension=`"$extDest`""

Write-Host "============================================"
Write-Host "  All Downloader — Browser Extension"
Write-Host "============================================"

if (-not (Test-Path (Join-Path $extSource "manifest.json"))) {
  throw "Extension missing: $extSource"
}

# ALWAYS refresh LocalAppData copy (Chrome Load unpacked works best from user folder)
New-Item -ItemType Directory -Force -Path (Split-Path $extDest) | Out-Null
if (Test-Path $extDest) {
  Remove-Item -Recurse -Force $extDest
}
Copy-Item -Recurse -Force $extSource $extDest

# Also create unmistakable Desktop folder for Load unpacked (NOT the icons subfolder)
$deskLoad = Join-Path ([Environment]::GetFolderPath("Desktop")) "SELECT-THIS-AllDownloader-Extension"
if (Test-Path $deskLoad) { Remove-Item -Recurse -Force $deskLoad }
Copy-Item -Recurse -Force $extDest $deskLoad
Set-Content -Path (Join-Path $deskLoad "icons\DO-NOT-SELECT-THIS-FOLDER.txt") -Value "WRONG FOLDER. Go UP and select SELECT-THIS-AllDownloader-Extension (has manifest.json)." -Encoding UTF8

# Force Allow / first-run again after reinstall
Remove-Item -Force (Join-Path $env:LOCALAPPDATA "AllDownloader\allow-prompted.flag") -ErrorAction SilentlyContinue

if (-not (Test-Path (Join-Path $extDest "manifest.json"))) {
  throw "Copy failed — manifest.json not found in $extDest"
}

Write-Host "[OK] Extension copied to:"
Write-Host "     $extDest"
Write-Host "[OK] Desktop Load folder:"
Write-Host "     $deskLoad"
Write-Host "[OK] Files:"
Get-ChildItem $extDest -Name | ForEach-Object { Write-Host "     - $_" }

function Find-Browser([string[]]$paths) {
  foreach ($p in $paths) {
    if ($p -and (Test-Path $p)) { return $p }
  }
  return $null
}

$chrome = Find-Browser @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$edge = Find-Browser @(
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
)
$opera = Find-Browser @(
  "$env:LOCALAPPDATA\Programs\Opera\opera.exe",
  "$env:ProgramFiles\Opera\opera.exe",
  "${env:ProgramFiles(x86)}\Opera\opera.exe",
  "$env:LOCALAPPDATA\Programs\Opera GX\opera.exe"
)

$ws = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath("Desktop")
$startMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\AllDownloader"
New-Item -ItemType Directory -Force -Path $startMenu | Out-Null

# Shortcut that opens the extension folder for Load unpacked
$folderLnk = Join-Path $desktop "All Downloader Extension Folder.lnk"
$s = $ws.CreateShortcut($folderLnk)
$s.TargetPath = $extDest
$s.WorkingDirectory = $extDest
$s.Description = "Select this folder in Chrome Load unpacked"
if (Test-Path (Join-Path $InstallDir "app.ico")) { $s.IconLocation = (Join-Path $InstallDir "app.ico") }
$s.Save()
Write-Host "[OK] Desktop shortcut: All Downloader Extension Folder"

$oldNames = @(
  "TubeFetch Chrome.lnk", "TubeFetch Edge.lnk", "TubeFetch Opera.lnk",
  "All Downloader Chrome.lnk", "All Downloader Edge.lnk", "All Downloader Opera.lnk"
)
foreach ($dir in @($desktop, $startMenu, [Environment]::GetFolderPath("CommonDesktopDirectory"))) {
  if (-not (Test-Path $dir)) { continue }
  foreach ($n in $oldNames) {
    $p = Join-Path $dir $n
    if (Test-Path $p) { Remove-Item -Force $p -ErrorAction SilentlyContinue }
  }
}

function Clean-ExtArgs([string]$args) {
  if (-not $args) { return "" }
  $args = ($args -replace '--load-extension="[^"]*"', '').Trim()
  $args = ($args -replace "--load-extension=[^\s]+", "").Trim()
  $args = ($args -replace '--disable-extensions-except="[^"]*"', '').Trim()
  $args = ($args -replace "--disable-extensions-except=[^\s]+", "").Trim()
  $args = ($args -replace '--disable-features=DisableLoadExtensionCommandLineSwitch', '').Trim()
  $args = ($args -replace '--user-data-dir="[^"]*AllDownloader[^"]*"', '').Trim()
  $args = ($args -replace '--user-data-dir="[^"]*TubeFetch[^"]*"', '').Trim()
  return ($args -replace '\s{2,}', ' ').Trim()
}

$browserMap = @{ "chrome.exe" = $true; "msedge.exe" = $true; "opera.exe" = $true }
$dirs = @(
  $desktop,
  [Environment]::GetFolderPath("CommonDesktopDirectory"),
  "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
  "$env:ProgramData\Microsoft\Windows\Start Menu\Programs"
)
$patched = 0
foreach ($dir in $dirs) {
  if (-not (Test-Path $dir)) { continue }
  Get-ChildItem -Path $dir -Filter "*.lnk" -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      $sc = $ws.CreateShortcut($_.FullName)
      if (-not $sc.TargetPath) { return }
      $leaf = (Split-Path $sc.TargetPath -Leaf).ToLowerInvariant()
      if (-not $browserMap.ContainsKey($leaf)) { return }
      if ($_.Name -like "All Downloader *" -or $_.Name -like "TubeFetch *") { return }
      $clean = Clean-ExtArgs ([string]$sc.Arguments)
      $sc.Arguments = "$profileFlag $clean $extArg".Trim()
      $sc.Save()
      $script:patched++
    } catch {}
  }
}
Write-Host "[OK] Patched $patched browser shortcut(s)"

# Write load instructions HTML and open it + folder + extensions page
$helpHtml = @"
<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Load All Downloader Extension</title>
<style>
body{font-family:Segoe UI,Arial;background:#0b1220;color:#eef3fb;padding:32px;max-width:760px;margin:auto;line-height:1.55}
h1{color:#fda4af} .card{background:#121a2b;border:1px solid #243047;border-radius:14px;padding:18px;margin:14px 0}
code,path{color:#fda4af;background:#0a1220;padding:2px 8px;border-radius:6px} .ok{color:#4ade80;font-weight:700} .bad{color:#f87171;font-weight:700}
ol{color:#cbd5e1}
</style></head><body>
<h1>Load Extension (English)</h1>
<div class="card">
<p class="ok">Use the Desktop folder named:</p>
<p><path>SELECT-THIS-AllDownloader-Extension</path></p>
<p class="bad">Do NOT select the icons folder inside it.</p>
<p>Correct folder contains <b>manifest.json</b> next to icons.</p>
<ol>
<li>Open <b>chrome://extensions</b></li>
<li>Developer mode ON</li>
<li>Load unpacked</li>
<li>Go to Desktop → open <b>SELECT-THIS-AllDownloader-Extension</b></li>
<li>You must see <b>manifest.json</b> in the list</li>
<li>Click <b>Select Folder</b></li>
<li>Card <b>All Downloader</b> must appear Enabled</li>
</ol>
</div>
</body></html>
"@
$helpPath = Join-Path $env:LOCALAPPDATA "AllDownloader\LOAD-EXTENSION.html"
Set-Content -Path $helpPath -Value $helpHtml -Encoding UTF8
Start-Process $helpPath
Start-Process explorer.exe -ArgumentList $deskLoad

if ($LaunchBrowsers) {
  if ($chrome) {
    Start-Process $chrome "chrome://extensions"
  } elseif ($edge) {
    Start-Process $edge "edge://extensions"
  }
}

Write-Host ""
Write-Host "DONE. Use folder:"
Write-Host "  $extDest"
Write-Host "Load unpacked → select that folder (must contain manifest.json)"
Write-Host ""
