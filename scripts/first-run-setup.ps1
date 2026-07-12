# All Downloader — first-run setup (visible download folder + show app location)
param(
  [Parameter(Mandatory = $true)]
  [string]$AppRoot
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class AdSetupFg {
  public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
  public const uint SWP_NOSIZE = 0x0001;
  public const uint SWP_NOMOVE = 0x0002;
  public const uint SWP_SHOWWINDOW = 0x0040;
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  public static void ForceFront(IntPtr h) {
    ShowWindow(h, 9);
    SetWindowPos(h, HWND_TOPMOST, 0,0,0,0, SWP_NOMOVE|SWP_NOSIZE|SWP_SHOWWINDOW);
    SetForegroundWindow(h);
  }
}
"@

$AppRoot = $AppRoot.TrimEnd('\', '/')
$defaultDl = Join-Path $env:USERPROFILE "Downloads\AllDownloader"
$dataDir = Join-Path $AppRoot "data"
$settingsFile = Join-Path $dataDir "settings.json"
# If app is under Program Files, keep settings in LocalAppData (writable)
if ($AppRoot -match 'Program Files') {
  $dataDir = Join-Path $env:LOCALAPPDATA "AllDownloader"
  $settingsFile = Join-Path $dataDir "settings.json"
}

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
New-Item -ItemType Directory -Force -Path $defaultDl | Out-Null

$form = New-Object System.Windows.Forms.Form
$form.Text = "All Downloader - First Setup"
$form.Width = 560
$form.Height = 420
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.TopMost = $true
$form.ShowInTaskbar = $true
$form.BackColor = [System.Drawing.Color]::FromArgb(16, 24, 38)
$form.ForeColor = [System.Drawing.Color]::White
$form.Font = New-Object System.Drawing.Font("Segoe UI", 10)

$title = New-Object System.Windows.Forms.Label
$title.Text = "Welcome to All Downloader"
$title.Font = New-Object System.Drawing.Font("Segoe UI", 16, [System.Drawing.FontStyle]::Bold)
$title.AutoSize = $true
$title.Location = New-Object System.Drawing.Point(24, 18)
$form.Controls.Add($title)

$sub = New-Object System.Windows.Forms.Label
$sub.Text = "Choose where your files save. (Normal apps use Downloads — not hidden AppData.)"
$sub.AutoSize = $false
$sub.Width = 500
$sub.Height = 40
$sub.Location = New-Object System.Drawing.Point(24, 52)
$sub.ForeColor = [System.Drawing.Color]::FromArgb(180, 196, 216)
$form.Controls.Add($sub)

$lblApp = New-Object System.Windows.Forms.Label
$lblApp.Text = "App location (install folder)"
$lblApp.AutoSize = $true
$lblApp.Location = New-Object System.Drawing.Point(24, 100)
$form.Controls.Add($lblApp)

$txtApp = New-Object System.Windows.Forms.TextBox
$txtApp.Text = $AppRoot
$txtApp.ReadOnly = $true
$txtApp.Width = 420
$txtApp.Location = New-Object System.Drawing.Point(24, 124)
$txtApp.BackColor = [System.Drawing.Color]::FromArgb(30, 41, 59)
$txtApp.ForeColor = [System.Drawing.Color]::White
$txtApp.BorderStyle = "FixedSingle"
$form.Controls.Add($txtApp)

$btnOpenApp = New-Object System.Windows.Forms.Button
$btnOpenApp.Text = "Open"
$btnOpenApp.Width = 70
$btnOpenApp.Location = New-Object System.Drawing.Point(454, 122)
$btnOpenApp.FlatStyle = "Flat"
$btnOpenApp.BackColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
$btnOpenApp.ForeColor = [System.Drawing.Color]::White
$btnOpenApp.Add_Click({ Start-Process explorer.exe $AppRoot })
$form.Controls.Add($btnOpenApp)

$lblDl = New-Object System.Windows.Forms.Label
$lblDl.Text = "Download folder (videos / Rapidgator files go here)"
$lblDl.AutoSize = $true
$lblDl.Location = New-Object System.Drawing.Point(24, 168)
$form.Controls.Add($lblDl)

$txtDl = New-Object System.Windows.Forms.TextBox
$txtDl.Text = $defaultDl
$txtDl.Width = 420
$txtDl.Location = New-Object System.Drawing.Point(24, 192)
$txtDl.BackColor = [System.Drawing.Color]::FromArgb(30, 41, 59)
$txtDl.ForeColor = [System.Drawing.Color]::White
$txtDl.BorderStyle = "FixedSingle"
$form.Controls.Add($txtDl)

$btnBrowse = New-Object System.Windows.Forms.Button
$btnBrowse.Text = "Browse"
$btnBrowse.Width = 70
$btnBrowse.Location = New-Object System.Drawing.Point(454, 190)
$btnBrowse.FlatStyle = "Flat"
$btnBrowse.BackColor = [System.Drawing.Color]::FromArgb(225, 29, 72)
$btnBrowse.ForeColor = [System.Drawing.Color]::White
$btnBrowse.Add_Click({
  $d = New-Object System.Windows.Forms.FolderBrowserDialog
  $d.Description = "Choose download folder for All Downloader"
  $d.ShowNewFolderButton = $true
  if (Test-Path -LiteralPath $txtDl.Text) { $d.SelectedPath = $txtDl.Text }
  [AdSetupFg]::ForceFront($form.Handle)
  if ($d.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) {
    $txtDl.Text = $d.SelectedPath
  }
})
$form.Controls.Add($btnBrowse)

$chkSort = New-Object System.Windows.Forms.CheckBox
$chkSort.Text = "Auto-organize into Video / Music / Archives / Documents folders"
$chkSort.Checked = $true
$chkSort.AutoSize = $true
$chkSort.Location = New-Object System.Drawing.Point(24, 236)
$chkSort.ForeColor = [System.Drawing.Color]::White
$form.Controls.Add($chkSort)

$hint = New-Object System.Windows.Forms.Label
$hint.Text = "Tip: Recommended = your Downloads folder (easy to find in File Explorer)."
$hint.AutoSize = $false
$hint.Width = 500
$hint.Height = 36
$hint.Location = New-Object System.Drawing.Point(24, 268)
$hint.ForeColor = [System.Drawing.Color]::FromArgb(148, 163, 184)
$form.Controls.Add($hint)

$btnOk = New-Object System.Windows.Forms.Button
$btnOk.Text = "Save and Start"
$btnOk.Width = 160
$btnOk.Height = 40
$btnOk.Location = New-Object System.Drawing.Point(200, 320)
$btnOk.FlatStyle = "Flat"
$btnOk.BackColor = [System.Drawing.Color]::FromArgb(225, 29, 72)
$btnOk.ForeColor = [System.Drawing.Color]::White
$btnOk.Font = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)
$btnOk.DialogResult = [System.Windows.Forms.DialogResult]::None
$btnOk.Add_Click({
  $p = $txtDl.Text.Trim()
  if (-not $p) {
    [System.Windows.Forms.MessageBox]::Show("Please choose a download folder.", "All Downloader") | Out-Null
    return
  }
  try {
    New-Item -ItemType Directory -Force -Path $p | Out-Null
    if ($chkSort.Checked) {
      foreach ($c in @("Video","Music","Documents","Archives","Programs","Other")) {
        New-Item -ItemType Directory -Force -Path (Join-Path $p $c) | Out-Null
      }
    }
    $obj = [ordered]@{
      connections = 16
      downloadDir = $p
      autoSort = [bool]$chkSort.Checked
      setupDone = $true
      appRoot = $AppRoot
      categories = @{
        Video = $true
        Music = $true
        Documents = $true
        Archives = $true
        Programs = $true
        Other = $true
      }
    }
    $json = ($obj | ConvertTo-Json -Depth 5)
    Set-Content -LiteralPath $settingsFile -Value $json -Encoding UTF8
    # Also mirror into app\data if different (dev / portable)
    $appDataSettings = Join-Path $AppRoot "data\settings.json"
    if ($appDataSettings -ne $settingsFile) {
      New-Item -ItemType Directory -Force -Path (Split-Path $appDataSettings) | Out-Null
      Set-Content -LiteralPath $appDataSettings -Value $json -Encoding UTF8
    }
    $form.Tag = $p
    $form.DialogResult = [System.Windows.Forms.DialogResult]::OK
    $form.Close()
  } catch {
    [System.Windows.Forms.MessageBox]::Show("Could not save: $($_.Exception.Message)", "All Downloader") | Out-Null
  }
})
$form.Controls.Add($btnOk)
$form.AcceptButton = $btnOk

$form.Add_Shown({ [AdSetupFg]::ForceFront($form.Handle) })
$result = $form.ShowDialog()

if ($result -eq [System.Windows.Forms.DialogResult]::OK -and $form.Tag) {
  Write-Output $form.Tag
  exit 0
}
# User closed without save — still write defaults so app can start
if (-not (Test-Path -LiteralPath $settingsFile)) {
  New-Item -ItemType Directory -Force -Path $defaultDl | Out-Null
  $obj = [ordered]@{
    connections = 16
    downloadDir = $defaultDl
    autoSort = $true
    setupDone = $true
    appRoot = $AppRoot
  }
  Set-Content -LiteralPath $settingsFile -Value ($obj | ConvertTo-Json -Depth 5) -Encoding UTF8
  Write-Output $defaultDl
}
exit 0
