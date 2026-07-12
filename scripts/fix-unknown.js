/**
 * One-shot: rename existing *.unknown_video files using magic bytes (.rar/.zip/…).
 * Usage: node scripts/fix-unknown.js
 */
const fs = require("fs");
const path = require("path");
const { fixDownloadName } = require("../src/fixName");
const { organizeFile } = require("../src/organize");
const settings = require("../src/settings");

const ROOT = path.join(__dirname, "..");
settings.init(ROOT);
const root = settings.get().downloadDir || path.join(ROOT, "downloads");
const cats = settings.get().categories;

function walk(dir, depth = 0) {
  if (depth > 4 || !fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name);
    let st;
    try {
      st = fs.statSync(fp);
    } catch {
      continue;
    }
    if (st.isDirectory()) out.push(...walk(fp, depth + 1));
    else if (/\.unknown_video$/i.test(name) && !/\.part$/i.test(name)) out.push(fp);
  }
  return out;
}

const files = walk(root);
if (!files.length) {
  console.log("No .unknown_video files found in", root);
  process.exit(0);
}

for (const fp of files) {
  let next = fixDownloadName(fp);
  next = organizeFile(next, root, cats);
  console.log(path.basename(fp), "→", next);
}
console.log("Done:", files.length, "file(s)");
