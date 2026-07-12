const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");
const { execSync } = require("child_process");

const BIN = path.join(__dirname, "..", "bin");
fs.mkdirSync(BIN, { recursive: true });

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const lib = url.startsWith("http://") ? http : https;
    lib.get(url, { headers: { "User-Agent": "All Downloader/1.0" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        try { fs.unlinkSync(dest); } catch {}
        return download(res.headers.location, dest).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        reject(new Error("HTTP " + res.statusCode + " " + url));
        return;
      }
      res.pipe(file);
      file.on("finish", () => file.close(() => resolve()));
    }).on("error", reject);
  });
}

(async () => {
  const yt = path.join(BIN, "yt-dlp.exe");
  if (!fs.existsSync(yt)) {
    console.log("Downloading yt-dlp...");
    await download("https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe", yt);
    console.log("yt-dlp OK");
  } else console.log("yt-dlp exists");

  const ffmpeg = path.join(BIN, "ffmpeg.exe");
  if (!fs.existsSync(ffmpeg)) {
    console.log("Downloading ffmpeg (for merging video+audio into 1 MP4)...");
    const zip = path.join(BIN, "ffmpeg.zip");
    // Official essentials build
    await download("https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip", zip);
    console.log("Extracting ffmpeg...");
    const ps = `
$ErrorActionPreference='Stop'
$bin='${BIN.replace(/\\/g, "\\\\")}'
$zip=Join-Path $bin 'ffmpeg.zip'
Expand-Archive -Path $zip -DestinationPath (Join-Path $bin 'ffmpeg-tmp') -Force
$exe=Get-ChildItem -Path (Join-Path $bin 'ffmpeg-tmp') -Recurse -Filter ffmpeg.exe | Select-Object -First 1
if (-not $exe) { throw 'ffmpeg.exe not found in zip' }
Copy-Item -Force $exe.FullName (Join-Path $bin 'ffmpeg.exe')
Remove-Item -Recurse -Force (Join-Path $bin 'ffmpeg-tmp') -ErrorAction SilentlyContinue
Remove-Item -Force $zip -ErrorAction SilentlyContinue
Write-Host 'ffmpeg OK'
`;
    const psFile = path.join(BIN, "extract-ffmpeg.ps1");
    fs.writeFileSync(psFile, ps);
    execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${psFile}"`, { stdio: "inherit" });
  } else console.log("ffmpeg exists");

  // Icons
  const icons = path.join(__dirname, "..", "extension", "icons");
  fs.mkdirSync(icons, { recursive: true });
  try {
    execSync(`node "${path.join(__dirname, "make-icons.js")}"`, { stdio: "inherit" });
  } catch {
    console.log("icons skipped");
  }

  console.log("Setup done.");
  console.log("ffmpeg:", fs.existsSync(ffmpeg) ? "YES (single MP4 merge OK)" : "NO");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
