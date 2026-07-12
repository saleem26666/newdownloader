const fs = require("fs");
const path = require("path");
const os = require("os");

const DEFAULTS = {
  connections: 16,
  downloadDir: "",
  autoSort: true,
  setupDone: false,
  categories: {
    Video: true,
    Music: true,
    Documents: true,
    Archives: true,
    Programs: true,
    Other: true,
  },
};

let ROOT = "";
let SETTINGS_FILE = "";
let cache = null;

/** Visible, normal place — like Chrome / IDM (NOT hidden AppData) */
function defaultDownloadDir() {
  const home = process.env.USERPROFILE || os.homedir();
  return path.join(home, "Downloads", "AllDownloader");
}

function isHiddenOrBadDownloadDir(dir) {
  const d = String(dir || "");
  return /Program Files/i.test(d) || /[\\/]AppData[\\/]/i.test(d);
}

function resolveSettingsFile(root) {
  // Program Files install → writable LocalAppData for settings
  if (/Program Files/i.test(root) && process.env.LOCALAPPDATA) {
    return path.join(process.env.LOCALAPPDATA, "AllDownloader", "settings.json");
  }
  return path.join(root, "data", "settings.json");
}

function init(root) {
  ROOT = root;
  SETTINGS_FILE = resolveSettingsFile(root);
  cache = null;
  return get();
}

function load() {
  const preferredDir = defaultDownloadDir();
  const base = {
    ...DEFAULTS,
    downloadDir: preferredDir,
    categories: { ...DEFAULTS.categories },
  };

  // Prefer LocalAppData settings if present (installer / Program Files)
  const candidates = [SETTINGS_FILE];
  if (process.env.LOCALAPPDATA) {
    candidates.push(path.join(process.env.LOCALAPPDATA, "AllDownloader", "settings.json"));
  }
  candidates.push(path.join(ROOT, "data", "settings.json"));

  for (const file of [...new Set(candidates)]) {
    try {
      if (!fs.existsSync(file)) continue;
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      let downloadDir = String(raw.downloadDir || preferredDir).trim() || preferredDir;
      // Migrate away from hidden AppData / Program Files download folders
      if (isHiddenOrBadDownloadDir(downloadDir)) {
        downloadDir = preferredDir;
      }
      SETTINGS_FILE = file;
      return {
        ...base,
        ...raw,
        connections: Math.min(32, Math.max(1, Number(raw.connections) || 16)),
        downloadDir,
        autoSort: raw.autoSort !== false,
        setupDone: !!raw.setupDone && !isHiddenOrBadDownloadDir(String(raw.downloadDir || "")),
        categories: { ...base.categories, ...(raw.categories || {}) },
        appRoot: raw.appRoot || ROOT,
      };
    } catch {
      /* try next */
    }
  }
  return base;
}

function get() {
  if (!cache) cache = load();
  return cache;
}

function save(partial) {
  const cur = get();
  const next = {
    ...cur,
    ...partial,
    categories: { ...cur.categories, ...(partial.categories || {}) },
  };
  next.connections = Math.min(32, Math.max(1, Number(next.connections) || 16));
  let dir = String(next.downloadDir || "").trim() || defaultDownloadDir();
  if (isHiddenOrBadDownloadDir(dir)) dir = defaultDownloadDir();
  next.downloadDir = dir;
  next.autoSort = next.autoSort !== false;
  next.appRoot = next.appRoot || ROOT;
  try {
    fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
    fs.mkdirSync(next.downloadDir, { recursive: true });
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf8");
    // Mirror into app\data when possible (portable / uninstall cleanup)
    try {
      const mirror = path.join(ROOT, "data", "settings.json");
      if (path.resolve(mirror) !== path.resolve(SETTINGS_FILE)) {
        fs.mkdirSync(path.dirname(mirror), { recursive: true });
        fs.writeFileSync(mirror, JSON.stringify(next, null, 2), "utf8");
      }
    } catch {
      /* Program Files may block mirror — OK */
    }
  } catch (e) {
    throw new Error("Settings save failed: " + e.message);
  }
  cache = next;
  return next;
}

function needsSetup() {
  const s = get();
  if (!s.setupDone) return true;
  if (isHiddenOrBadDownloadDir(s.downloadDir)) return true;
  return false;
}

function ensureFolders(dir, categories) {
  fs.mkdirSync(dir, { recursive: true });
  const cats = categories || get().categories;
  for (const name of Object.keys(cats)) {
    if (cats[name]) fs.mkdirSync(path.join(dir, name), { recursive: true });
  }
}

module.exports = {
  init,
  get,
  save,
  load,
  ensureFolders,
  DEFAULTS,
  defaultDownloadDir,
  needsSetup,
  isHiddenOrBadDownloadDir,
};
