const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const iconsDir = path.join(__dirname, "..", "extension", "icons");
fs.mkdirSync(iconsDir, { recursive: true });

// Minimal valid 1x1 red PNG, then scale with PowerShell if possible
const png1x1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const ps = `
Add-Type -AssemblyName System.Drawing
function Save-Icon([int]$size, [string]$path) {
  $bmp = New-Object Drawing.Bitmap $size, $size
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([Drawing.Color]::FromArgb(225,29,72))
  $brush = New-Object Drawing.SolidBrush ([Drawing.Color]::White)
  $fontSize = [Math]::Max(8, [int]($size * 0.45))
  $font = New-Object Drawing.Font 'Arial', $fontSize, ([Drawing.FontStyle]::Bold)
  $sf = New-Object Drawing.StringFormat
  $sf.Alignment = 'Center'
  $sf.LineAlignment = 'Center'
  $rect = New-Object Drawing.RectangleF 0, 0, $size, $size
  $g.DrawString('T', $font, $brush, $rect, $sf)
  $bmp.Save($path, [Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $font.Dispose(); $brush.Dispose()
}
$dir = '${iconsDir.replace(/\\/g, "\\\\")}'
Save-Icon 16 (Join-Path $dir 'icon16.png')
Save-Icon 48 (Join-Path $dir 'icon48.png')
Save-Icon 128 (Join-Path $dir 'icon128.png')
Write-Host 'ICONS_OK'
`;

const psPath = path.join(__dirname, "mkicons.ps1");
fs.writeFileSync(psPath, ps, "utf8");

try {
  const out = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", psPath],
    { encoding: "utf8" }
  );
  console.log(out.trim());
} catch (e) {
  console.log("PowerShell icon gen failed, writing fallback PNGs");
  for (const name of ["icon16.png", "icon48.png", "icon128.png"]) {
    fs.writeFileSync(path.join(iconsDir, name), png1x1);
  }
}

for (const name of ["icon16.png", "icon48.png", "icon128.png"]) {
  const p = path.join(iconsDir, name);
  console.log(name, fs.existsSync(p) ? fs.statSync(p).size + " bytes" : "MISSING");
}

// List extension root
const ext = path.join(__dirname, "..", "extension");
console.log("Extension files:");
for (const f of fs.readdirSync(ext)) console.log(" -", f);
