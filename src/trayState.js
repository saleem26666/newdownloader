const fs = require("fs");
const path = require("path");
const { exec } = require("child_process");

const ROOT = path.join(__dirname, "..");
const DATA = path.join(ROOT, "data");
const STATE = path.join(DATA, "tray-state.json");

fs.mkdirSync(DATA, { recursive: true });

function writeTrayState(activeMap, latestComplete = null) {
  const active = [...activeMap.values()].map((i) => ({
    id: i.id,
    title: (i.title || "Download").slice(0, 80),
    percent: Math.round(i.percent || 0),
    speed: i.speed || "",
    status: i.status,
  }));
  let prevComplete = null;
  try {
    if (fs.existsSync(STATE) && !latestComplete) {
      prevComplete = JSON.parse(fs.readFileSync(STATE, "utf8")).latestComplete || null;
    }
  } catch {}
  const payload = {
    updatedAt: Date.now(),
    activeCount: active.length,
    active,
    latestComplete: latestComplete
      ? { id: latestComplete.id, title: latestComplete.title, at: Date.now() }
      : prevComplete,
  };
  try {
    fs.writeFileSync(STATE, JSON.stringify(payload));
  } catch { /* ignore */ }
}

function notify(title, message) {
  const t = String(title || "All Downloader").replace(/'/g, "''");
  const m = String(message || "").replace(/'/g, "''").slice(0, 100);
  const ps = `
Add-Type -AssemblyName System.Windows.Forms
$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.SystemIcons]::Information
$n.Visible = $true
$n.BalloonTipTitle = '${t}'
$n.BalloonTipText = '${m}'
$n.ShowBalloonTip(3500)
Start-Sleep -Milliseconds 3600
$n.Dispose()
`;
  const tmp = path.join(DATA, "notify.ps1");
  try {
    fs.writeFileSync(tmp, ps);
    exec(`powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "${tmp}"`, {
      windowsHide: true,
    });
  } catch { /* ignore */ }
}

module.exports = { writeTrayState, notify, STATE };
