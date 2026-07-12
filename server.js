const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { spawn, exec, execFile } = require("child_process");
const { v4: uuid } = require("uuid");
const { writeTrayState, notify } = require("./src/trayState");
const { multiHttpDownload } = require("./src/httpDownload");
const { pickEngine, parseUrlList, isVideoSite, isFileHost, isFileHostPage, isFileHostDirect } = require("./src/classify");
const { toCookieHeader, writeNetscapeCookies } = require("./src/cookies");
const settings = require("./src/settings");
const { organizeFile } = require("./src/organize");
const { fixDownloadName } = require("./src/fixName");

const ROOT = __dirname;
const PORT = 9460;
settings.init(ROOT);
let DOWNLOADS = settings.get().downloadDir;
let CONNECTIONS = settings.get().connections;
const BIN = path.join(ROOT, "bin");
const YTDLP = path.join(BIN, "yt-dlp.exe");
const FFMPEG = path.join(BIN, "ffmpeg.exe");

function applySettings(s) {
  DOWNLOADS = s.downloadDir;
  CONNECTIONS = s.connections;
  // Never keep downloads under Program Files or hidden AppData
  try {
    if (settings.isHiddenOrBadDownloadDir(DOWNLOADS)) {
      const fallback = settings.defaultDownloadDir();
      s = settings.save({ downloadDir: fallback, setupDone: s.setupDone });
      DOWNLOADS = s.downloadDir;
    }
  } catch {
    /* ignore */
  }
  fs.mkdirSync(DOWNLOADS, { recursive: true });
  if (s.autoSort) settings.ensureFolders(DOWNLOADS, s.categories);
}

applySettings(settings.get());
fs.mkdirSync(BIN, { recursive: true });
fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });

function finalizeDownloadPath(fp) {
  // Fix .unknown_video → .rar/.zip/… from file magic (IDM-like)
  fp = fixDownloadName(fp);
  const s = settings.get();
  if (!s.autoSort || !fp) return fp;
  return organizeFile(fp, DOWNLOADS, s.categories);
}

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.static(path.join(ROOT, "public")));

const active = new Map();
let history = [];
const HISTORY_FILE = path.join(ROOT, "data", "history.json");

function loadHistory() {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      history = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"));
      if (!Array.isArray(history)) history = [];
    }
  } catch {
    history = [];
  }
  // Also index existing files in downloads folder (+ subfolders)
  try {
    function walk(dir, depth) {
      if (depth > 3) return;
      let entries = [];
      try {
        entries = fs.readdirSync(dir);
      } catch {
        return;
      }
      for (const f of entries) {
        const fp = path.join(dir, f);
        let st;
        try {
          st = fs.statSync(fp);
        } catch {
          continue;
        }
        if (st.isDirectory()) {
          walk(fp, depth + 1);
          continue;
        }
        if (!st.isFile()) continue;
        if (!/\.(mp4|mkv|webm|mp3|m4a|zip|rar|7z|pdf|exe|iso|gz|tar|avi|mov|docx?|xlsx?|unknown_video)$/i.test(f)) continue;
        if (history.some((h) => h.filePath === fp || h.title === f)) continue;
        // Unique id per full path (old base64url slice collided for all D:\… files)
        const id = "file-" + crypto.createHash("sha1").update(fp).digest("hex").slice(0, 16);
        history.push({
          id,
          url: "",
          title: f,
          status: "completed",
          percent: 100,
          filePath: fp,
          connections: CONNECTIONS,
        });
      }
    }
    walk(DOWNLOADS, 0);
    history.sort((a, b) => {
      try {
        return fs.statSync(b.filePath).mtimeMs - fs.statSync(a.filePath).mtimeMs;
      } catch {
        return 0;
      }
    });
  } catch { /* */ }
}

function saveHistory() {
  try {
    fs.mkdirSync(path.dirname(HISTORY_FILE), { recursive: true });
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history.slice(0, 100), null, 0));
  } catch { /* */ }
}

loadHistory();

function syncTray(completeItem = null) {
  writeTrayState(active, completeItem);
}

function ytdlpOk() {
  return fs.existsSync(YTDLP);
}

function parseProgress(line, item) {
  // yt-dlp often updates with \r on one line; caller should split those first
  const text = String(line || "").trim();
  if (!text) return false;

  // [download]  45.2% of ~ 12.34MiB at  1.23MiB/s ETA 00:08
  // [download]  50.1% of  19.62MiB at  Unknown B/s ETA Unknown
  const m = text.match(
    /\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+~?\s*(\S+)\s+at\s+(.+?)\s+ETA\s+(\S+)/i
  );
  if (m) {
    item.percent = Math.min(99.9, parseFloat(m[1]));
    item.totalLabel = m[2];
    item.speed = String(m[3]).trim();
    item.eta = m[4];
    return true;
  }
  const m2 = text.match(/\[download\]\s+(\d+(?:\.\d+)?)%/i);
  if (m2) {
    item.percent = Math.min(99.9, parseFloat(m2[1]));
    return true;
  }
  // Fragments: [download] fragment not found / Downloading 15/100
  const frag = text.match(/Downloading\s+(\d+)\s*\/\s*(\d+)\s*fragments?/i) ||
    text.match(/fragment\s+(\d+)\s+of\s+(\d+)/i);
  if (frag) {
    const a = Number(frag[1]);
    const b = Number(frag[2]) || 1;
    item.percent = Math.min(99, Math.round((a / b) * 100));
    item.speed = item.speed || "fragments";
    return true;
  }
  const m3 = text.match(/(\d+(?:\.\d+)?)%/);
  if (m3 && /download|frag|merger|extract/i.test(text)) {
    item.percent = Math.min(99.9, parseFloat(m3[1]));
    return true;
  }
  return false;
}

function feedYtLines(chunk, onLine) {
  const t = String(chunk || "");
  // Progress uses \r without \n — must split on both
  t.split(/\r\n|\n|\r/).forEach((line) => {
    const s = line.trim();
    if (s && onLine) onLine(s);
  });
}


function detectBrowserForCookies() {
  const local = process.env.LOCALAPPDATA || "";
  const candidates = [
    { name: "chrome", path: path.join(local, "Google", "Chrome", "User Data") },
    { name: "edge", path: path.join(local, "Microsoft", "Edge", "User Data") },
    { name: "brave", path: path.join(local, "BraveSoftware", "Brave-Browser", "User Data") },
  ];
  for (const c of candidates) {
    if (fs.existsSync(c.path)) return c.name;
  }
  return "chrome";
}

const COOKIE_BROWSER = detectBrowserForCookies();

/** yt-dlp YouTube helpers — avoid broken android/ios-only clients */
function withYoutubeAuth(args, { useCookies = false, mobileClients = false } = {}) {
  const out = [...args];
  const urlHint = out.filter((a) => /^https?:\/\//i.test(String(a))).pop() || "";
  const isYt = /youtu\.?be|youtube\.com/i.test(urlHint);

  // Prefer Node as JS runtime so n-challenge / formats work (yt-dlp 2026+)
  if (isYt && !out.some((a) => String(a).includes("--js-runtimes") || String(a) === "node")) {
    try {
      const nodeExe = process.execPath;
      if (nodeExe && fs.existsSync(nodeExe)) {
        out.unshift("--js-runtimes", "node:" + nodeExe);
      }
    } catch {
      /* ignore */
    }
  }

  // Only force clients when retrying — default yt-dlp clients work better for SABR videos
  if (isYt && mobileClients && !out.some((a) => String(a).includes("youtube:player_client"))) {
    out.unshift("--extractor-args", "youtube:player_client=web,mweb,tv");
  }

  if (useCookies && !out.includes("--cookies-from-browser") && !out.includes("--cookies")) {
    out.unshift("--cookies-from-browser", COOKIE_BROWSER);
  }
  return out;
}

/** Strip playlist junk so single-video downloads don't break format selection */
function cleanDownloadUrl(url, playlistMode) {
  try {
    const u = new URL(url);
    if (/youtu\.be|youtube\.com/i.test(u.hostname) && !playlistMode) {
      u.searchParams.delete("list");
      u.searchParams.delete("index");
      u.searchParams.delete("start_radio");
      u.searchParams.delete("pp");
      // Keep only v= for watch URLs
      if (/\/watch/i.test(u.pathname) && u.searchParams.get("v")) {
        const v = u.searchParams.get("v");
        return `https://www.youtube.com/watch?v=${encodeURIComponent(v)}`;
      }
      return u.toString();
    }
  } catch {
    /* ignore */
  }
  return url;
}

function runYt(args, onLine, opts = {}) {
  return new Promise((resolve, reject) => {
    if (!ytdlpOk()) return reject(new Error("yt-dlp missing. Run setup.bat first."));
    let full = withYoutubeAuth([...args], opts);
    if (fs.existsSync(FFMPEG)) full.unshift("--ffmpeg-location", BIN);
    if (!full.includes("--concurrent-fragments") && !full.includes("-N")) {
      full.unshift("--concurrent-fragments", String(CONNECTIONS));
    }
    const p = spawn(YTDLP, full, { windowsHide: true });
    let err = "";
    p.stdout.on("data", (d) => {
      feedYtLines(d.toString(), onLine);
    });
    p.stderr.on("data", (d) => {
      const t = d.toString();
      err += t;
      feedYtLines(t, onLine);
    });
    p.on("close", (code) => {
      if (code === 0) return resolve();
      let msg = err.slice(-500) || "yt-dlp failed";
      if (/confirm you.re not a bot|Sign in to confirm/i.test(msg)) {
        msg =
          "YouTube bot-check. Close Chrome and try again, or sign in to YouTube in Chrome then close it.";
      }
      if (/Failed to decrypt with DPAPI|Could not copy cookie/i.test(msg)) {
        msg =
          "Could not read Chrome cookies. Close all Chrome windows, then start the download again.";
      }
      if (/format is not available|Requested format/i.test(msg)) {
        msg = "Requested format is not available";
      }
      const errObj = new Error(msg);
      errObj.raw = err;
      reject(errObj);
    });
  });
}

async function runYtWithFallback(args, onLine) {
  const tryBest = async (extraOpts) => {
    const a2 = [...args];
    const fi = a2.indexOf("-f");
    // Progressive-first then merge — survives SABR / missing adaptive streams
    const best =
      "best[height<=1080][ext=mp4]/best[ext=mp4]/bestvideo*[height<=1080]+bestaudio/best/best";
    if (fi >= 0 && fi + 1 < a2.length) a2[fi + 1] = best;
    else a2.push("-f", best);
    await runYt(a2, onLine, extraOpts);
  };

  try {
    await runYt(args, onLine, { useCookies: false, mobileClients: false });
  } catch (e1) {
    const msg = e1.message + (e1.raw || "");
    const bot = /bot-check|Sign in to confirm|not a bot/i.test(msg);
    const fmt = /format is not available|Requested format/i.test(msg);
    if (fmt) {
      try {
        await tryBest({ useCookies: false, mobileClients: false });
        return;
      } catch {
        /* continue */
      }
      try {
        await tryBest({ useCookies: false, mobileClients: true });
        return;
      } catch {
        /* continue */
      }
    }
    if (!bot && !fmt) throw e1;
    // Last resort: cookies (may need Chrome closed for DPAPI)
    try {
      await tryBest({ useCookies: true, mobileClients: false });
    } catch (e2) {
      if (/DPAPI|Could not copy cookie|Could not read Chrome/i.test(String(e2.message || e2))) {
        throw new Error(
          "YouTube needs a simpler format retry failed, and Chrome cookies are locked. Close Chrome completely, start All Downloader, then download again — or keep Chrome open and retry (cookies optional)."
        );
      }
      throw e2;
    }
  }
}

const PRESETS = [
  { id: "best[height<=1080][ext=mp4]/bestvideo*[height<=1080]+bestaudio/best/best", label: "MP4 — 1080p Full HD", category: "video" },
  { id: "best[height<=720][ext=mp4]/bestvideo*[height<=720]+bestaudio/best/best", label: "MP4 — 720p HD", category: "video" },
  { id: "best[height<=480][ext=mp4]/bestvideo*[height<=480]+bestaudio/best/best", label: "MP4 — 480p", category: "video" },
  { id: "best[ext=mp4]/bestvideo*+bestaudio/best", label: "MP4 — Best Quality", category: "video" },
  { id: "bestaudio/best", label: "MP3 — Best Audio", category: "audio", extractMp3: true },
  { id: "bestaudio[abr<=192]/bestaudio/best", label: "MP3 — 192 kbps", category: "audio", extractMp3: true },
];

function hasFfmpeg() {
  return fs.existsSync(FFMPEG);
}

/** Build a resilient yt-dlp -f string with fallbacks (avoids "Requested format is not available"). */
function resolveFormat(format, extractMp3) {
  if (extractMp3) {
    const f = format || "bestaudio/best";
    return /bestaudio|\/best/.test(f) ? (f.includes("/") ? f : f + "/best") : "bestaudio/best";
  }
  let f = (format || "").trim();
  // Progressive MP4 first (SABR-safe), then adaptive merge
  if (!f) f = "best[height<=1080][ext=mp4]/bestvideo*[height<=1080]+bestaudio/best/best";
  if (f === "bv*[height<=1080]+ba/b" || f === "bv*[height<=1080]+ba/b/best[height<=1080]/best")
    f = "best[height<=1080][ext=mp4]/bestvideo*[height<=1080]+bestaudio/best[height<=1080]/best";
  else if (f === "bv*[height<=720]+ba/b" || f === "bv*[height<=720]+ba/b/best[height<=720]/best")
    f = "best[height<=720][ext=mp4]/bestvideo*[height<=720]+bestaudio/best[height<=720]/best";
  else if (f === "bv*[height<=480]+ba/b" || f === "bv*[height<=480]+ba/b/best[height<=480]/best")
    f = "best[height<=480][ext=mp4]/bestvideo*[height<=480]+bestaudio/best[height<=480]/best";
  else if (f === "bv*+ba/b" || f === "bv*+ba/b/best")
    f = "best[ext=mp4]/bestvideo*+bestaudio/best";
  else if (f === "bestaudio") f = "bestaudio/best";
  else if (f === "bestaudio[abr<=192]") f = "bestaudio[abr<=192]/bestaudio/best";

  if (!hasFfmpeg()) {
    if (/height<=1080/.test(f)) return "best[height<=1080][ext=mp4]/best[height<=1080]/best[ext=mp4]/best";
    if (/height<=720/.test(f)) return "best[height<=720][ext=mp4]/best[height<=720]/best[ext=mp4]/best";
    if (/height<=480/.test(f)) return "best[height<=480][ext=mp4]/best[height<=480]/best[ext=mp4]/best";
    return "best[ext=mp4]/best";
  }
  if (!f.includes("/best") && !f.includes("bestvideo")) f = f + "/bestvideo*+bestaudio/best";
  return f;
}

/** True for /playlist?list=... or when client asks for full playlist */
function isPlaylistUrl(url, forcePlaylist) {
  if (forcePlaylist) return true;
  try {
    const u = new URL(url);
    if (/\/playlist\/?/i.test(u.pathname)) return true;
    const list = u.searchParams.get("list");
    const v = u.searchParams.get("v");
    // playlist page without a single-video id
    if (list && !v) return true;
  } catch {
    /* ignore */
  }
  return false;
}

app.get("/api/ping", (_req, res) =>
  res.json({
    ok: true,
    name: "All Downloader",
    version: "1.7.1",
    connections: CONNECTIONS,
    downloadDir: DOWNLOADS,
    autoSort: !!settings.get().autoSort,
    setupDone: !!settings.get().setupDone,
    appRoot: ROOT,
    needsSetup: settings.needsSetup(),
  })
);

app.get("/api/settings", (_req, res) => {
  const s = settings.get();
  res.json({
    ...s,
    appRoot: ROOT,
    needsSetup: settings.needsSetup(),
    defaultDownloadDir: settings.defaultDownloadDir(),
  });
});

app.post("/api/setup", (req, res) => {
  try {
    const body = req.body || {};
    let dir = String(body.downloadDir || "").trim() || settings.defaultDownloadDir();
    if (settings.isHiddenOrBadDownloadDir(dir)) {
      dir = settings.defaultDownloadDir();
    }
    const s = settings.save({
      downloadDir: dir,
      autoSort: body.autoSort !== false,
      setupDone: true,
      appRoot: ROOT,
      connections: body.connections != null ? body.connections : undefined,
    });
    applySettings(s);
    res.json({ ok: true, settings: s });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/settings", (req, res) => {
  try {
    const body = req.body || {};
    const patch = {};
    if (body.connections != null) patch.connections = body.connections;
    if (body.downloadDir != null) patch.downloadDir = String(body.downloadDir).trim();
    if (body.autoSort != null) patch.autoSort = !!body.autoSort;
    if (body.categories) patch.categories = body.categories;
    const s = settings.save(patch);
    applySettings(s);
    res.json({ ok: true, settings: s });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/pick-folder", async (_req, res) => {
  try {
    const script = path.join(ROOT, "scripts", "pick-folder.ps1");
    const start = DOWNLOADS || "";
    const out = await new Promise((resolve, reject) => {
      execFile(
        "powershell.exe",
        [
          "-NoProfile",
          "-STA",
          "-ExecutionPolicy",
          "Bypass",
          "-File",
          script,
          "-StartPath",
          start,
        ],
        { windowsHide: false, timeout: 300000 },
        (err, stdout, stderr) => {
          if (err && !stdout) return reject(new Error(stderr || err.message));
          resolve(String(stdout || "").trim().split(/\r?\n/).filter(Boolean).pop() || "");
        }
      );
    });
    if (!out) return res.json({ ok: false, cancelled: true });
    const s = settings.save({ downloadDir: out, setupDone: true, appRoot: ROOT });
    applySettings(s);
    res.json({ ok: true, path: out, settings: s });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/state", (_req, res) => {
  res.json({
    downloadDir: DOWNLOADS,
    connections: CONNECTIONS,
    autoSort: settings.get().autoSort,
    settings: settings.get(),
    active: [...active.values()],
    history: history.slice(0, 40),
  });
});

app.get("/api/formats", async (req, res) => {
  try {
    const url = (req.query.url || "").toString();
    if (!url) return res.status(400).json({ error: "url required" });
    // Return presets immediately (IDM-fast). Optional title probe with short timeout.
    let title = "Video";
    let uploader = "";
    let duration = 0;
    try {
      const out = await new Promise((resolve, reject) => {
        let args = withYoutubeAuth(["--no-playlist", "--no-warnings", "--skip-download", "--print", "%(title)s", url], {
          useCookies: false,
        });
        const p = spawn(YTDLP, args, { windowsHide: true });
        let buf = "";
        let err = "";
        const t = setTimeout(() => {
          try { p.kill(); } catch {}
          reject(new Error("timeout"));
        }, 900);
        p.stdout.on("data", (d) => (buf += d.toString()));
        p.stderr.on("data", (d) => (err += d.toString()));
        p.on("close", (c) => {
          clearTimeout(t);
          c === 0 ? resolve(buf.trim()) : reject(new Error(err.slice(-200) || "info failed"));
        });
      });
      if (out) title = out.split(/\r?\n/).filter(Boolean).pop() || title;
    } catch {
      /* presets still work instantly */
    }
    res.json({ title, uploader, duration, presets: PRESETS, formats: [] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/download", async (req, res) => {
  try {
    const urls = [
      ...parseUrlList(req.body.url || ""),
      ...parseUrlList(Array.isArray(req.body.urls) ? req.body.urls.join("\n") : req.body.urls || ""),
    ];
    const unique = [...new Set(urls)];
    if (!unique.length) return res.status(400).json({ error: "url required" });

    const format = resolveFormat(req.body.format, !!req.body.extractMp3);
    const extractMp3 = !!req.body.extractMp3;
    const forcePlaylist = !!req.body.playlist;
    const forceHttp = !!req.body.forceHttp;
    const forceYtdlp = !!req.body.forceYtdlp;
    const cookieList = Array.isArray(req.body.cookies) ? req.body.cookies : null;
    const cookieHeader = cookieList
      ? toCookieHeader(cookieList)
      : toCookieHeader(req.body.cookie || req.body.cookies || "");
    let suggestedName = String(req.body.filename || req.body.name || "").trim();
    if (suggestedName) {
      suggestedName = path.basename(suggestedName.replace(/\\/g, "/")).replace(/[<>:"|?*\x00-\x1f]/g, "_");
    }

    const items = unique.map((url) =>
      enqueueDownload(url, {
        format,
        extractMp3,
        forcePlaylist,
        forceHttp: forceHttp || isFileHostDirect(url),
        forceYtdlp,
        cookieHeader,
        cookieList,
        filename: suggestedName || undefined,
      })
    );

    res.json({ ok: true, count: items.length, items, item: items[0] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

function enqueueDownload(url, opts) {
  const playlistMode = isPlaylistUrl(url, opts.forcePlaylist);
  url = cleanDownloadUrl(url, playlistMode);
  // CDN /download links: always HTTP like IDM (never yt-dlp → .unknown_video)
  const forceHttp = !!opts.forceHttp || isFileHostDirect(url);
  const engine = pickEngine(url, {
    forceHttp,
    forceYtdlp: forceHttp ? false : opts.forceYtdlp || playlistMode,
    playlist: playlistMode,
  });
  const id = uuid();
  const item = {
    id,
    url,
    title: opts.filename
      ? opts.filename
      : playlistMode
        ? "Playlist download..."
        : url.slice(0, 80),
    status: "downloading",
    percent: 0,
    speed: "",
    eta: "",
    totalLabel: "",
    connections: CONNECTIONS,
    filePath: "",
    error: "",
    playlist: playlistMode,
    playlistIndex: 0,
    playlistTotal: 0,
    videosDone: 0,
    engine,
  };
  active.set(id, item);
  syncTray();
  notify(
    "Download Started",
    playlistMode
      ? "Playlist download started"
      : engine === "http"
        ? "File download started"
        : "Download started"
  );

  (async () => {
    try {
      // Skip junk URLs (sanet blog page, hoster homepage)
      try {
        const u = new URL(url);
        if (/sanet\.(st|cd|ws)$/i.test(u.hostname) && !looksLikeDirect(url)) {
          throw new Error("This is a sanet page link — use a Rapidgator/Nitroflare file link from the panel");
        }
        if (/rapidgator\.net$/i.test(u.hostname) && (u.pathname === "/" || u.pathname === "")) {
          throw new Error("Rapidgator homepage — file link (/file/...) chahiye");
        }
      } catch (e) {
        if (e.message && /sanet page|homepage/i.test(e.message)) throw e;
      }

      if (engine === "http") {
        try {
          await runHttpJob(item, opts);
        } catch (e) {
          const html = e.code === "HTML_PAGE" || /HTML_PAGE/i.test(e.message);
          const hasCookies = !!(opts.cookieHeader || (opts.cookieList && opts.cookieList.length));
          // Direct CDN: never yt-dlp (creates .unknown_video) — cookies/session must work via HTTP
          if (html && isFileHostDirect(item.url)) {
            throw new Error(
              hasCookies
                ? "Rapidgator returned a login page (link expired or session lost). Stay logged in, open the file page, click Download again so All Downloader catches a fresh CDN link."
                : "Rapidgator CDN needs login cookies. Load the extension, stay logged into Rapidgator in Chrome, then click Download so the catch can steal the file."
            );
          }
          if (html) {
            item.engine = "ytdlp";
            active.set(id, { ...item });
            await runYtdlpJob(item, opts);
            if (item.filePath) {
              item.filePath = finalizeDownloadPath(item.filePath);
              item.title = path.basename(item.filePath);
            }
          } else {
            throw e;
          }
        }
      } else {
        await runYtdlpJob(item, opts);
      }
    } catch (e) {
      let msg = e.message || "Error";
      if (/HTML_PAGE/i.test(msg)) {
        msg =
          "Got an HTML page (login/cookies missing). Stay logged into Rapidgator in Chrome, reload the extension, and keep browser download catch ON.";
      }
      if (/HTTP 404/i.test(msg)) {
        msg = "Link returned 404 — expired or invalid URL. Use a Rapidgator file link from the panel.";
      }
      item.status = "error";
      item.error = msg;
      active.delete(id);
      history.unshift({ ...item });
      saveHistory();
      syncTray();
      notify("Download Failed", msg.slice(0, 80));
    }
  })();

  return item;
}

function looksLikeDirect(url) {
  return /\.(zip|rar|7z|exe|msi|iso|pdf|mp4)(?:$|\?)/i.test(url);
}

async function runHttpJob(item, opts) {
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "*/*",
  };
  const cookieHeader = opts.cookieHeader || toCookieHeader(opts.cookieList);
  if (cookieHeader) headers.Cookie = cookieHeader;
  // File hosts often require a same-site Referer (IDM sends this too)
  try {
    const u = new URL(item.url);
    if (/rapidgator\.net$/i.test(u.hostname)) {
      headers.Referer = "https://rapidgator.net/";
      headers.Origin = "https://rapidgator.net";
    } else if (/nitroflare\.com$/i.test(u.hostname)) {
      headers.Referer = "https://nitroflare.com/";
    } else if (/(keep2share\.cc|k2s\.cc)$/i.test(u.hostname)) {
      headers.Referer = "https://keep2share.cc/";
    }
  } catch {
    /* ignore */
  }
  try {
    if (opts.filename) item.title = opts.filename.slice(0, 120);
    else {
      const nameHint = path.basename(new URL(item.url).pathname);
      if (nameHint && nameHint !== "/") item.title = nameHint.slice(0, 70);
    }
  } catch {
    /* ignore */
  }
  let result;
  try {
    result = await multiHttpDownload(item.url, DOWNLOADS, {
      connections: CONNECTIONS,
      headers,
      filename: opts.filename || undefined,
      onProgress: (p) => {
        item.percent = Math.round(p.percent || 0);
        item.speed = p.speed || "";
        item.totalLabel = p.totalLabel || "";
        item.connections = p.connections || CONNECTIONS;
        active.set(item.id, { ...item });
        syncTray();
      },
    });
  } catch (e) {
    // Some CDNs reject multi-range — force single connection once
    if (/Range HTTP|HTTP 403|HTTP 416|timeout/i.test(e.message || "") && CONNECTIONS > 1) {
      result = await multiHttpDownload(item.url, DOWNLOADS, {
        connections: 1,
        headers,
        filename: opts.filename || undefined,
        onProgress: (p) => {
          item.percent = Math.round(p.percent || 0);
          item.speed = p.speed || "";
          item.totalLabel = p.totalLabel || "";
          item.connections = 1;
          active.set(item.id, { ...item });
          syncTray();
        },
      });
    } else {
      throw e;
    }
  }
  item.status = "completed";
  item.percent = 100;
  item.speed = "";
  item.eta = "";
  item.filePath = finalizeDownloadPath(result.path);
  item.title = path.basename(item.filePath);
  active.delete(item.id);
  history.unshift({ ...item });
  saveHistory();
  syncTray(item);
  notify("Download Complete", item.title);
}

async function runYtdlpJob(item, opts) {
  const url = item.url;
  const playlistMode = item.playlist;
  const format = opts.format;
  const extractMp3 = opts.extractMp3;
  const fileHost = isFileHost(url) || isFileHostPage(url);
  const video = isVideoSite(url) || playlistMode;

  const outTplSafe = playlistMode
    ? path.join(DOWNLOADS, "%(playlist)s", "%(playlist_index)03d - %(title).160B.%(ext)s")
    : path.join(DOWNLOADS, "%(title).180B.%(ext)s");
  const args = [
    playlistMode ? "--yes-playlist" : "--no-playlist",
    "--newline",
    "--no-warnings",
    "--no-continue",
    "--windows-filenames",
    "-o",
    outTplSafe,
  ];

  // Video sites: multi-fragment + format. File hosts: plain file download.
  if (video) {
    args.push("--concurrent-fragments", String(CONNECTIONS));
    if (extractMp3) {
      args.push("-x", "--audio-format", "mp3", "-f", format || "bestaudio");
    } else if (hasFfmpeg()) {
      args.push("-f", format || "bv*+ba/b", "--merge-output-format", "mp4");
    } else if (format) {
      args.push("-f", format);
    }
  } else {
    // rapidgator etc. — do NOT pass YouTube format selectors
    args.push("--concurrent-fragments", "1");
  }

  // Premium host cookies (from Chrome extension) — required while Chrome is open
  let cookieFile = null;
  if (opts.cookieList && opts.cookieList.length) {
    cookieFile = path.join(ROOT, "data", "cookies-" + item.id + ".txt");
    writeNetscapeCookies(opts.cookieList, cookieFile);
    args.unshift("--cookies", cookieFile);
  } else if (opts.cookieHeader) {
    args.unshift("--add-header", "Cookie:" + opts.cookieHeader);
  } else if (fileHost) {
    // fallback: read from browser profile (Chrome often must be closed)
    args.unshift("--cookies-from-browser", COOKIE_BROWSER);
  }

  args.push(url);

  let lastFile = "";
  let lastSync = 0;
  const finishedFiles = [];

  function normalizeFile(fp) {
    fp = String(fp || "").trim().replace(/^"|"$/g, "");
    if (fp && !path.isAbsolute(fp)) fp = path.join(DOWNLOADS, fp);
    if (fp && !fs.existsSync(fp)) {
      const guess = path.join(DOWNLOADS, path.basename(fp));
      if (fs.existsSync(guess)) fp = guess;
    }
    return fp;
  }

  function archiveVideo(fp) {
    fp = normalizeFile(fp);
    if (!fp || !fs.existsSync(fp)) return;
    fp = finalizeDownloadPath(fp);
    if (!fp || finishedFiles.includes(fp)) return;
    finishedFiles.push(fp);
    const done = {
      id: uuid(),
      url,
      title: path.basename(fp),
      status: "completed",
      percent: 100,
      speed: "",
      eta: "",
      totalLabel: "",
      connections: CONNECTIONS,
      filePath: fp,
      error: "",
      playlist: false,
      engine: "ytdlp",
    };
    history.unshift(done);
    item.videosDone = finishedFiles.length;
    saveHistory();
  }

  try {
    const onLine = (line) => {
      const pl = line.match(/Downloading item\s+(\d+)\s+of\s+(\d+)/i);
      if (pl) {
        if (lastFile) {
          archiveVideo(lastFile);
          lastFile = "";
        }
        item.playlistIndex = Number(pl[1]);
        item.playlistTotal = Number(pl[2]);
        const done = Math.max(0, item.playlistIndex - 1);
        item.percent = item.playlistTotal
          ? Math.min(99, Math.round((done / item.playlistTotal) * 100))
          : item.percent;
        item.title = `Playlist ${item.playlistIndex}/${item.playlistTotal}`;
        item.speed = "";
      }
      parseProgress(line, item);
      const dest = line.match(/Destination:\s*(.+)/i);
      if (dest) {
        lastFile = dest[1].trim();
        const name = path.basename(lastFile);
        item.title = playlistMode
          ? `Playlist ${item.playlistIndex || "?"}/${item.playlistTotal || "?"}: ${name}`
          : name;
      }
      const merge = line.match(/Merging formats into "(.+)"/i);
      if (merge) {
        lastFile = merge[1];
        const name = path.basename(lastFile);
        item.title = playlistMode
          ? `Playlist ${item.playlistIndex || "?"}/${item.playlistTotal || "?"}: ${name}`
          : name;
        if (!playlistMode) {
          item.percent = Math.max(item.percent, 95);
          item.speed = "merging...";
        }
      }
      active.set(item.id, { ...item });
      const now = Date.now();
      if (now - lastSync > 300) {
        lastSync = now;
        syncTray();
      }
    };

    const runOnce = async () => {
      if (fileHost || opts.cookieList || opts.cookieHeader) {
        await runYt(args, onLine, { useCookies: false });
      } else {
        await runYtWithFallback(args, onLine);
      }
    };

    try {
      await runOnce();
    } catch (e) {
      const msg = String(e.message || e);
      // Retry with universal best if specific format missing (common on some YouTube videos)
      if (/format is not available|Requested format/i.test(msg) && video && !extractMp3) {
        const fi = args.indexOf("-f");
        if (fi >= 0 && fi + 1 < args.length) {
          args[fi + 1] = hasFfmpeg()
            ? "best[height<=1080][ext=mp4]/bestvideo*+bestaudio/best/best"
            : "best[ext=mp4]/best";
        } else if (hasFfmpeg()) {
          args.push("-f", "best[height<=1080][ext=mp4]/bestvideo*+bestaudio/best", "--merge-output-format", "mp4");
        } else {
          args.push("-f", "best[ext=mp4]/best");
        }
        item.error = "";
        item.status = "downloading";
        item.speed = "retrying best format...";
        syncTray(item);
        await runOnce();
      } else {
        throw e;
      }
    }
  } finally {
    if (cookieFile) {
      try {
        fs.unlinkSync(cookieFile);
      } catch {
        /* ignore */
      }
    }
  }

  if (lastFile) archiveVideo(lastFile);

  if (!playlistMode && !finishedFiles.length) {
    const files = fs
      .readdirSync(DOWNLOADS)
      .map((f) => {
        const fp = path.join(DOWNLOADS, f);
        try {
          return { fp, m: fs.statSync(fp).mtimeMs };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    files.sort((a, b) => b.m - a.m);
    if (files[0]) archiveVideo(files[0].fp);
  }

  item.status = "completed";
  item.percent = 100;
  item.speed = "";
  item.eta = "";
  item.filePath = finishedFiles[finishedFiles.length - 1] || "";
  item.title = playlistMode
    ? `Playlist complete (${finishedFiles.length} videos)`
    : path.basename(item.filePath || "download");
  active.delete(item.id);
  if (playlistMode || !finishedFiles.length) {
    history.unshift({ ...item });
    saveHistory();
  }
  syncTray(item);
  notify(
    "Download Complete",
    playlistMode ? `${finishedFiles.length} videos downloaded` : item.title
  );
}


function normalizeName(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\.(mp4|mkv|webm|mp3|m4a|unknown_video|unknown_audio)$/i, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function resolveExistingFile(fp, title) {
  let clean = String(fp || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\//g, path.sep);
  try {
    if (clean) clean = path.normalize(clean);
  } catch {
    /* ignore */
  }
  if (clean && fs.existsSync(clean)) return clean;

  // History may still say .unknown_video after rename to .rar/.zip/.exe
  if (clean) {
    const dir = path.dirname(clean);
    const stem = path.basename(clean, path.extname(clean));
    for (const ext of [".rar", ".zip", ".7z", ".exe", ".msi", ".mp4", ".mkv", ".pdf"]) {
      const alt = path.join(dir, stem + ext);
      if (fs.existsSync(alt)) return alt;
      for (const sub of ["", "Archives", "Programs", "Video", "Music", "Documents", "Other"]) {
        const p = path.join(DOWNLOADS, sub, stem + ext);
        if (fs.existsSync(p)) return p;
      }
    }
  }

  const candidates = [];
  if (clean) candidates.push(path.basename(clean));
  if (title) candidates.push(path.basename(String(title).replace(/\//g, path.sep)));

  let files = [];
  try {
    function walk(dir, depth) {
      if (depth > 4) return;
      for (const f of fs.readdirSync(dir)) {
        const full = path.join(dir, f);
        let st;
        try {
          st = fs.statSync(full);
        } catch {
          continue;
        }
        if (st.isDirectory()) walk(full, depth + 1);
        else files.push({ f, fp: full });
      }
    }
    walk(DOWNLOADS, 0);
  } catch {
    return null;
  }

  for (const c of candidates) {
    const direct = path.join(DOWNLOADS, c);
    if (fs.existsSync(direct)) return direct;
    for (const sub of ["Video", "Music", "Documents", "Archives", "Programs", "Other"]) {
      const p = path.join(DOWNLOADS, sub, c);
      if (fs.existsSync(p)) return p;
    }
    // stem match ignoring extension
    const stem = path.basename(c, path.extname(c)).toLowerCase();
    if (stem.length >= 8) {
      const hit = files.find((x) => path.basename(x.f, path.extname(x.f)).toLowerCase() === stem);
      if (hit) return hit.fp;
    }
  }

  for (const c of candidates) {
    const n = normalizeName(c);
    if (!n || n.length < 6) continue;
    for (const { f, fp: full } of files) {
      const nf = normalizeName(f);
      if (nf === n || (n.length >= 12 && (nf.includes(n.slice(0, 24)) || n.includes(nf.slice(0, 24))))) {
        return full;
      }
    }
  }

  if (title && files.length) {
    const n = normalizeName(title);
    if (n.length >= 8) {
      const scored = files.filter((x) => normalizeName(x.f).includes(n.slice(0, 16)));
      if (scored[0]) return scored[0].fp;
    }
  }
  return null;
}

/** Open file with default Windows app (reliable for spaces / unicode) */
function openFileWithDefaultApp(fp) {
  return new Promise((resolve, reject) => {
    const target = path.resolve(fp);
    // cmd start: empty title "" required when path has spaces
    const child = spawn("cmd.exe", ["/c", "start", "", target], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.on("error", reject);
    child.unref();
    setTimeout(resolve, 200);
  });
}

/** Reveal file in Explorer (select file) or open its folder */
function revealInExplorer(fp) {
  return new Promise((resolve) => {
    try {
      const target = path.resolve(String(fp || "").replace(/\//g, path.sep));
      let dir = DOWNLOADS;
      if (fs.existsSync(target)) {
        dir = path.dirname(target);
      } else if (fs.existsSync(path.dirname(target))) {
        dir = path.dirname(target);
      }
      fs.mkdirSync(dir, { recursive: true });

      if (fs.existsSync(target)) {
        // Node + Windows: two-arg form "/select," + path is the reliable one
        spawn("explorer.exe", ["/select,", target], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        }).unref();
      } else {
        spawn("explorer.exe", [dir], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        }).unref();
      }
    } catch {
      try {
        spawn("explorer.exe", [DOWNLOADS], { detached: true, stdio: "ignore", windowsHide: true }).unref();
      } catch {
        /* ignore */
      }
    }
    setTimeout(resolve, 250);
  });
}

app.post("/api/open-folder", async (req, res) => {
  try {
    let dir = String((req.body && req.body.path) || DOWNLOADS || "").trim();
    if (!dir) dir = path.join(ROOT, "downloads");
    dir = path.resolve(dir.replace(/\//g, path.sep));

    // Never open/save under Program Files or AppData for user downloads
    if (settings.isHiddenOrBadDownloadDir(dir)) {
      dir = settings.defaultDownloadDir();
      try {
        settings.save({ downloadDir: dir });
        DOWNLOADS = dir;
      } catch {
        /* ignore */
      }
    }

    fs.mkdirSync(dir, { recursive: true });
    const s = settings.get();
    if (s.autoSort !== false) {
      try {
        settings.ensureFolders(dir, s.categories);
      } catch {
        /* ignore */
      }
    }

    const script = path.join(ROOT, "scripts", "open-folder.ps1");
    await new Promise((resolve, reject) => {
      execFile(
        "powershell.exe",
        ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Path", dir],
        { windowsHide: false, timeout: 30000 },
        (err) => {
          if (err) {
            // Fallback: plain explorer
            try {
              spawn("explorer.exe", [dir], { detached: true, stdio: "ignore", windowsHide: true }).unref();
            } catch {
              /* */
            }
          }
          resolve();
        }
      );
    });

    res.json({ ok: true, path: dir });
  } catch (e) {
    res.status(500).json({ error: e.message || "Open folder failed" });
  }
});

app.post("/api/open-file", async (req, res) => {
  try {
    let fp = String(req.body.path || "").trim();
    let title = String(req.body.title || "").trim();
    const id = req.body.id;
    if (id) {
      const hit = history.find((h) => h.id === id && (!fp || h.filePath === fp)) ||
        history.find((h) => h.id === id) ||
        active.get(id);
      if (hit) {
        if (!fp && hit.filePath) fp = hit.filePath;
        if (!title) title = hit.title || "";
      }
    }
    // Prefer exact path from UI when present
    if (fp && fs.existsSync(path.normalize(fp.replace(/\//g, path.sep)))) {
      const exact = path.normalize(fp.replace(/\//g, path.sep));
      await openFileWithDefaultApp(exact);
      return res.json({ ok: true, path: exact });
    }
    const resolved = resolveExistingFile(fp, title);
    if (!resolved) {
      // Still open the folder so user is not stuck
      await revealInExplorer(fp || DOWNLOADS);
      return res.status(404).json({
        error: "File not found on disk — opened folder instead",
        folder: DOWNLOADS,
      });
    }
    if (id) {
      const hit = history.find((h) => h.id === id);
      if (hit) {
        hit.filePath = resolved;
        hit.title = path.basename(resolved);
        saveHistory();
      }
    }
    await openFileWithDefaultApp(resolved);
    res.json({ ok: true, path: resolved });
  } catch (e) {
    res.status(500).json({ error: e.message || "Open failed" });
  }
});

app.post("/api/open-location", async (req, res) => {
  try {
    let fp = String(req.body.path || "").trim();
    let title = String(req.body.title || "").trim();
    const id = req.body.id;
    if (id) {
      const hit =
        history.find((h) => h.id === id && (!fp || h.filePath === fp)) ||
        history.find((h) => h.id === id) ||
        active.get(id);
      if (hit) {
        if (!fp && hit.filePath) fp = hit.filePath;
        if (!title) title = hit.title || "";
      }
    }
    let resolved = null;
    if (fp && fs.existsSync(path.normalize(fp.replace(/\//g, path.sep)))) {
      resolved = path.normalize(fp.replace(/\//g, path.sep));
    } else {
      resolved = resolveExistingFile(fp, title);
    }
    if (resolved) {
      if (id) {
        const hit = history.find((h) => h.id === id);
        if (hit) {
          hit.filePath = resolved;
          saveHistory();
        }
      }
      await revealInExplorer(resolved);
      return res.json({ ok: true, path: resolved, folder: path.dirname(resolved) });
    }
    fs.mkdirSync(DOWNLOADS, { recursive: true });
    await revealInExplorer(DOWNLOADS);
    res.json({ ok: true, folder: DOWNLOADS, note: "File missing — opened downloads folder" });
  } catch (e) {
    try {
      await revealInExplorer(DOWNLOADS);
    } catch {
      /* ignore */
    }
    res.json({ ok: true, folder: DOWNLOADS, note: e.message || "Opened downloads folder" });
  }
});

app.post("/api/history/remove", (req, res) => {
  try {
    const id = req.body.id;
    if (!id) return res.status(400).json({ error: "id required" });
    if (active.has(id)) {
      active.delete(id);
      syncTray();
    }
    const before = history.length;
    history = history.filter((h) => h.id !== id);
    saveHistory();
    res.json({ ok: true, removed: before - history.length || 1 });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/history/retry", (req, res) => {
  try {
    const id = req.body.id;
    const hit = history.find((h) => h.id === id);
    if (!hit) return res.status(404).json({ error: "Record not found" });
    if (!hit.url) return res.status(400).json({ error: "No URL to retry" });
    history = history.filter((h) => h.id !== id);
    saveHistory();
    const item = enqueueDownload(hit.url, {
      format: resolveFormat(undefined, false),
      extractMp3: false,
      forcePlaylist: false,
      forceHttp: false,
      forceYtdlp: false,
      cookieHeader: "",
      cookieList: null,
    });
    res.json({ ok: true, item });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/history/clear-errors", (_req, res) => {
  try {
    const before = history.length;
    history = history.filter((h) => h.status !== "error");
    saveHistory();
    res.json({ ok: true, removed: before - history.length });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const server = http.createServer(app);
server.listen(PORT, "127.0.0.1", () => {
  console.log("========================================");
  console.log("  All Downloader v1.0");
  console.log(`  http://127.0.0.1:${PORT}`);
  console.log(`  Downloads: ${DOWNLOADS}`);
  console.log("========================================");
  syncTray();
  if (!process.argv.includes("--background")) {
    exec(`start "" "http://127.0.0.1:${PORT}"`, { windowsHide: true });
  }
});
