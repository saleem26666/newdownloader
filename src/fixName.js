const fs = require("fs");
const path = require("path");

const BAD_EXT =
  /^\.(unknown_video|unknown_audio|unknown|bin|file|dat|tmp|part)?$/i;

function sniffExt(buf) {
  if (!buf || buf.length < 4) return "";
  // RAR (including multi-volume parts)
  if (buf[0] === 0x52 && buf[1] === 0x61 && buf[2] === 0x72 && buf[3] === 0x21) return ".rar";
  // ZIP
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07))
    return ".zip";
  // 7z
  if (buf[0] === 0x37 && buf[1] === 0x7a && buf[2] === 0xbc && buf[3] === 0xaf) return ".7z";
  // PDF
  if (buf.slice(0, 4).toString("ascii") === "%PDF") return ".pdf";
  // MP4 / many ISO-BMFF
  if (buf.length >= 8 && buf.slice(4, 8).toString("ascii") === "ftyp") return ".mp4";
  // MKV / WebM (EBML)
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return ".mkv";
  // gzip
  if (buf[0] === 0x1f && buf[1] === 0x8b) return ".gz";
  // EXE / DLL
  if (buf[0] === 0x4d && buf[1] === 0x5a) return ".exe";
  // RIFF (AVI/WAV)
  if (buf.slice(0, 4).toString("ascii") === "RIFF") {
    const form = buf.length >= 12 ? buf.slice(8, 12).toString("ascii") : "";
    if (form === "AVI ") return ".avi";
    if (form === "WAVE") return ".wav";
  }
  return "";
}

function uniquePath(dir, name) {
  let dest = path.join(dir, name);
  if (!fs.existsSync(dest)) return dest;
  const ext = path.extname(name);
  const base = path.basename(name, ext);
  for (let i = 1; i < 9999; i++) {
    dest = path.join(dir, `${base} (${i})${ext}`);
    if (!fs.existsSync(dest)) return dest;
  }
  return path.join(dir, `${base}-${Date.now()}${ext}`);
}

/**
 * If yt-dlp/HTTP saved as .unknown_video (or no ext), rename from file magic bytes.
 * IDM-style: real type from content, not from a bad URL path.
 */
function fixDownloadName(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return filePath;
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size < 4) return filePath;

    const ext = path.extname(filePath);
    const needsFix = !ext || BAD_EXT.test(ext);
    if (!needsFix) return filePath;

    const fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);

    const newExt = sniffExt(buf);
    if (!newExt || newExt.toLowerCase() === ext.toLowerCase()) return filePath;

    const dir = path.dirname(filePath);
    const stem = path.basename(filePath, ext);
    const dest = uniquePath(dir, stem + newExt);
    fs.renameSync(filePath, dest);
    return dest;
  } catch {
    return filePath;
  }
}

module.exports = { fixDownloadName, sniffExt };
