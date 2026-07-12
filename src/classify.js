/** Decide how to download a URL */

const VIDEO_HOST =
  /(?:^|\.)((?:youtube|youtu\.be|vimeo|dailymotion|tiktok|instagram|facebook|fb\.watch|twitter|x\.com|twitch|bilibili|reddit|soundcloud|bandcamp)\b)/i;

const FILE_HOST =
  /(?:rapidgator\.net|nitroflare\.com|turbobit\.net|keep2share\.cc|k2s\.cc|ddownload\.com|filejoker\.net|katfile\.com|1fichier\.com|mediafire\.com|mega\.nz|drive\.google\.com|docs\.google\.com|dropbox\.com|pixeldrain\.com|gofile\.io|workupload\.com|uploaded\.net|ul\.to)/i;

/** Premium file-host page (not CDN direct file) */
function isFileHostPage(url) {
  try {
    const u = new URL(url);
    if (/rapidgator\.net$/i.test(u.hostname) && /\/file\//i.test(u.pathname)) return true;
    if (/nitroflare\.com$/i.test(u.hostname) && /\/view\//i.test(u.pathname)) return true;
    if (/turbobit\.net$/i.test(u.hostname)) return true;
    if (/keep2share\.cc|k2s\.cc$/i.test(u.hostname) && /\/file\//i.test(u.pathname)) return true;
    if (/ddownload\.com|1fichier\.com|katfile\.com|filejoker\.net|uploaded\.net|ul\.to/i.test(u.hostname))
      return true;
  } catch {
    /* ignore */
  }
  return false;
}

const DIRECT_EXT =
  /\.(zip|rar|7z|gz|bz2|xz|tar|iso|img|exe|msi|dmg|pkg|deb|rpm|apk|pdf|epub|mobi|mp4|mkv|avi|mov|wmv|flv|webm|mp3|flac|wav|aac|m4a|jpg|jpeg|png|gif|webp|torrent)(?:$|\?)/i;

function hostOf(url) {
  try {
    return new URL(url).hostname || "";
  } catch {
    return "";
  }
}

function isVideoSite(url) {
  const h = hostOf(url);
  return VIDEO_HOST.test(h) || /youtu\.be/i.test(url);
}

function isFileHost(url) {
  return FILE_HOST.test(url);
}

function looksDirectFile(url) {
  return DIRECT_EXT.test(url);
}

/**
 * Already-resolved CDN /download URL (like IDM gets after "Download").
 * These send Content-Disposition with the real .rar / .zip name.
 */
function isFileHostDirect(url) {
  try {
    const u = new URL(url);
    const host = u.hostname;
    const p = u.pathname;
    if (/rapidgator\.net$/i.test(host) && /\/download\//i.test(p)) return true;
    if (/nitroflare\.com$/i.test(host) && /\/(download|getdownload|d)\b/i.test(p)) return true;
    if (/(keep2share\.cc|k2s\.cc)$/i.test(host) && /\/(file\/download|download)/i.test(p)) return true;
    // CDN-style subdomains: s56.rapidgator.net, dl.example.com, …
    if (FILE_HOST.test(host) && /^(s\d+|dl|down|download|cdn|fs\d*)\./i.test(host)) return true;
    if (FILE_HOST.test(host) && DIRECT_EXT.test(p)) return true;
  } catch {
    /* ignore */
  }
  return false;
}

/**
 * @returns {"ytdlp"|"http"}
 */
function pickEngine(url, { forceHttp = false, forceYtdlp = false, playlist = false } = {}) {
  if (forceHttp) return "http";
  if (forceYtdlp || playlist) return "ytdlp";
  if (isVideoSite(url)) return "ytdlp";
  // IDM-style: direct CDN file → HTTP (reads Content-Disposition → real .rar name)
  if (isFileHostDirect(url) || looksDirectFile(url)) return "http";
  // Host *page* (/file/…, /view/…) still needs yt-dlp / cookies to resolve
  if (isFileHostPage(url)) return "ytdlp";
  // Other file-host URLs: try HTTP first; HTML_PAGE falls back to yt-dlp in server.js
  if (isFileHost(url)) return "http";
  return "http";
}

function parseUrlList(text) {
  const raw = String(text || "");
  const found = raw.match(/https?:\/\/[^\s<>"'\\]+/gi) || [];
  const cleaned = found.map((u) => {
    let x = u.replace(/[),.;]+$/g, "");
    const m = x.match(/anonymz\.com\/?\?(https?:\/\/.+)$/i);
    if (m) x = decodeURIComponent(m[1]);
    return x;
  });
  return [...new Set(cleaned)];
}

module.exports = {
  isVideoSite,
  isFileHost,
  isFileHostPage,
  isFileHostDirect,
  looksDirectFile,
  pickEngine,
  parseUrlList,
};
