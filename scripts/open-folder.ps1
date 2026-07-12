# All Downloader — open folder in Explorer and bring it to FRONT
param(
  [Parameter(Mandatory = $true)]
  [string]$Path
)

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class AdOpenFg {
  public const int SW_RESTORE = 9;
  public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
  public static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);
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
    SetWindowPos(h, HWND_NOTOPMOST, 0,0,0,0, SWP_NOMOVE|SWP_NOSIZE|SWP_SHOWWINDOW);
    if (foreTid != curTid) AttachThreadInput(curTid, foreTid, false);
  }

  public static void FocusExplorer() {
    EnumWindows((h, lp) => {
      if (!IsWindowVisible(h)) return true;
      var cls = new StringBuilder(64);
      GetClassName(h, cls, 64);
      var c = cls.ToString();
      if (c != "CabinetWClass" && c != "ExploreWClass") return true;
      ForceFront(h);
      return true;
    }, IntPtr.Zero);
  }
}
"@

if (-not $Path) { exit 1 }
New-Item -ItemType Directory -Force -Path $Path | Out-Null
$resolved = (Resolve-Path -LiteralPath $Path).Path

# Open via explorer (quoted)
Start-Process -FilePath "explorer.exe" -ArgumentList $resolved

# Bring Explorer to front (retry a few times while window spawns)
for ($i = 0; $i -lt 8; $i++) {
  Start-Sleep -Milliseconds 200
  [AdOpenFg]::FocusExplorer()
}

Write-Output $resolved
