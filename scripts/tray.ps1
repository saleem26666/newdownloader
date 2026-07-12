param(
  [string]$StatePath,
  [string]$AppUrl = "http://127.0.0.1:9460",
  [string]$Folder
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$mutex = New-Object System.Threading.Mutex($false, "Global\AllDownloaderTray")
if (-not $mutex.WaitOne(0, $false)) { exit 0 }

$script:lastBalloon = ""

function Open-UI { try { Start-Process $AppUrl } catch {} }

$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.SystemIcons]::Application
$n.Text = "All Downloader - Ready"
$n.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
[void]$menu.Items.Add("Open All Downloader", $null, { Open-UI })
[void]$menu.Items.Add("Open Downloads", $null, { if ($Folder) { Start-Process explorer $Folder } })
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
[void]$menu.Items.Add("Exit All Downloader", $null, {
  $n.Visible = $false
  $n.Dispose()
  [System.Windows.Forms.Application]::Exit()
})
$n.ContextMenuStrip = $menu
$n.Add_MouseClick({
  param($s, $e)
  if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) { Open-UI }
})

function Read-State {
  try {
    if (-not (Test-Path $StatePath)) { return $null }
    return (Get-Content $StatePath -Raw -ErrorAction Stop | ConvertFrom-Json)
  } catch { return $null }
}

function Update-Tray {
  $s = Read-State
  if (-not $s) { return }

  $count = [int]$s.activeCount
  if ($count -gt 0 -and $s.active -and $s.active.Count -gt 0) {
    $first = $s.active[0]
    $pct = [int]$first.percent
    $title = [string]$first.title
    if ($title.Length -gt 24) { $title = $title.Substring(0, 24) + "..." }
    $speed = [string]$first.speed
    $tip = "All Downloader $pct% $title"
    if ($speed) { $tip = "All Downloader $pct% ($speed)" }
    if ($tip.Length -gt 63) { $tip = $tip.Substring(0, 63) }
    $n.Text = $tip
  } else {
    $n.Text = "All Downloader - Ready (click to open)"
  }

  # Balloon only for new complete events
  if ($s.latestComplete -and $s.latestComplete.id) {
    $cid = [string]$s.latestComplete.id
    if ($cid -ne $script:lastBalloon) {
      $script:lastBalloon = $cid
      $t = [string]$s.latestComplete.title
      if ($t.Length -gt 40) { $t = $t.Substring(0, 40) + "..." }
      $n.BalloonTipTitle = "Download Complete"
      $n.BalloonTipText = $t
      $n.ShowBalloonTip(4000)
    }
  }
}

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 400
$timer.Add_Tick({ Update-Tray })
$timer.Start()
Update-Tray

[System.Windows.Forms.Application]::Run()
