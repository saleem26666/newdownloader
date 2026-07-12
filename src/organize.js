const fs = require("fs");
const path = require("path");

function categoryForName(name) {
  const n = String(name || "");
  if (/\.(mp4|mkv|avi|mov|webm|wmv|flv|m4v|ts|mpeg|mpg)$/i.test(n)) return "Video";
  if (/\.(mp3|m4a|flac|wav|aac|ogg|wma|opus|aiff)$/i.test(n)) return "Music";
  if (/\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|rtf|epub|mobi|csv)$/i.test(n)) return "Documents";
  if (/\.(zip|rar|7z|gz|bz2|xz|tar|iso|cab)$/i.test(n)) return "Archives";
  if (/\.(exe|msi|apk|dmg|pkg|deb|rpm|msix)$/i.test(n)) return "Programs";
  return "Other";
}

function uniqueDest(dir, baseName) {
  let dest = path.join(dir, baseName);
  if (!fs.existsSync(dest)) return dest;
  const ext = path.extname(baseName);
  const stem = path.basename(baseName, ext);
  for (let i = 1; i < 9999; i++) {
    dest = path.join(dir, `${stem} (${i})${ext}`);
    if (!fs.existsSync(dest)) return dest;
  }
  return path.join(dir, `${stem}-${Date.now()}${ext}`);
}

/**
 * Move completed file into category subfolder under downloadRoot
 */
function organizeFile(filePath, downloadRoot, categories) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return filePath;
    const st = fs.statSync(filePath);
    if (!st.isFile()) return filePath;

    const name = path.basename(filePath);
    const cat = categoryForName(name);
    if (categories && categories[cat] === false) return filePath;

    const folder = path.join(downloadRoot, cat);
    fs.mkdirSync(folder, { recursive: true });

    // already in correct folder?
    if (path.dirname(filePath).toLowerCase() === folder.toLowerCase()) return filePath;

    const dest = uniqueDest(folder, name);
    fs.renameSync(filePath, dest);
    return dest;
  } catch {
    return filePath;
  }
}

module.exports = { categoryForName, organizeFile };
