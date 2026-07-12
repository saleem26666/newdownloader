# All Downloader — folder picker that stays ON TOP of Chrome
param(
  [string]$StartPath = ""
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class AdFg {
  public const int SW_RESTORE = 9;
  public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
  public const uint SWP_NOSIZE = 0x0001;
  public const uint SWP_NOMOVE = 0x0002;
  public const uint SWP_SHOWWINDOW = 0x0040;
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lp);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lp);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);

  public static void ForceFront(IntPtr h) {
    if (h == IntPtr.Zero) return;
    uint pid;
    IntPtr fore = GetForegroundWindow();
    uint foreTid = GetWindowThreadProcessId(fore, out pid);
    uint curTid = GetCurrentThreadId();
    if (foreTid != curTid) AttachThreadInput(curTid, foreTid, true);
    ShowWindow(h, SW_RESTORE);
    SetWindowPos(h, HWND_TOPMOST, 0,0,0,0, SWP_NOMOVE|SWP_NOSIZE|SWP_SHOWWINDOW);
    BringWindowToTop(h);
    SetForegroundWindow(h);
    if (foreTid != curTid) AttachThreadInput(curTid, foreTid, false);
  }

  public static void FocusBrowseDialogs() {
    EnumWindows((h, lp) => {
      if (!IsWindowVisible(h)) return true;
      var cls = new StringBuilder(64);
      GetClassName(h, cls, 64);
      if (cls.ToString() != "#32770") return true;
      var title = new StringBuilder(256);
      GetWindowText(h, title, 256);
      var t = title.ToString();
      if (t.IndexOf("Browse", StringComparison.OrdinalIgnoreCase) >= 0 ||
          t.IndexOf("Folder", StringComparison.OrdinalIgnoreCase) >= 0 ||
          t.IndexOf("All Downloader", StringComparison.OrdinalIgnoreCase) >= 0) {
        ForceFront(h);
      }
      return true;
    }, IntPtr.Zero);
  }
}
"@

$owner = New-Object System.Windows.Forms.Form
$owner.Text = "All Downloader - Choose Folder"
$owner.TopMost = $true
$owner.ShowInTaskbar = $true
$owner.FormBorderStyle = "FixedDialog"
$owner.StartPosition = "CenterScreen"
$owner.Width = 480
$owner.Height = 160
$owner.MaximizeBox = $false
$owner.MinimizeBox = $false
$owner.ControlBox = $true
$owner.BackColor = [System.Drawing.Color]::FromArgb(18, 24, 38)
$owner.ForeColor = [System.Drawing.Color]::White

$lbl = New-Object System.Windows.Forms.Label
$lbl.Text = "Folder picker is opening on TOP..." + [Environment]::NewLine + "If you still do not see it, check the taskbar for 'Browse For Folder'."
$lbl.Dock = "Fill"
$lbl.TextAlign = "MiddleCenter"
$lbl.Font = New-Object System.Drawing.Font("Segoe UI", 11)
$owner.Controls.Add($lbl)

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 250
$timer.Add_Tick({ [AdFg]::FocusBrowseDialogs() })

[void]$owner.Show()
$owner.Activate()
[AdFg]::ForceFront($owner.Handle)
$timer.Start()

$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = "All Downloader - choose download folder"
$dlg.ShowNewFolderButton = $true
if ($StartPath -and (Test-Path -LiteralPath $StartPath)) {
  $dlg.SelectedPath = $StartPath
}

# Keep pumping focus while dialog is open
$path = ""
$r = $dlg.ShowDialog($owner)
$timer.Stop()
$timer.Dispose()

if ($r -eq [System.Windows.Forms.DialogResult]::OK) {
  $path = $dlg.SelectedPath
}

$owner.Close()
$owner.Dispose()

if ($path) { Write-Output $path }
