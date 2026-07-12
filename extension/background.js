const API = "http://127.0.0.1:9460";

function notify(title, message) {
  try {
    if (!chrome.notifications || !chrome.notifications.create) return;
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: title || "All Downloader",
      message: String(message || ""),
    });
  } catch {
    /* notifications optional until Allow */
  }
}

async function apiFetch(path, opts) {
  const res = await fetch(API + path, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "All Downloader not running. Start All Downloader first.");
  }
  return res.json();
}

function unwrapUrl(url) {
  if (!url) return url;
  try {
    const m = String(url).match(/anonymz\.com\/?\?(https?:\/\/.+)$/i);
    if (m) return decodeURIComponent(m[1]);
    const u = new URL(url);
    for (const key of ["url", "u", "target", "to", "link"]) {
      const v = u.searchParams.get(key);
      if (v && /^https?:\/\//i.test(v)) return v;
    }
    const q = u.search.replace(/^\?/, "");
    if (/^https?:\/\//i.test(q)) return q;
  } catch {
    /* ignore */
  }
  return url;
}

/** Read Chrome cookies for this URL + parent domains (s58.rapidgator.net → rapidgator.net) */
async function cookiesForUrl(url) {
  try {
    const u = new URL(unwrapUrl(url));
    const map = new Map();
    const add = (list) => {
      for (const c of list || []) {
        if (!c || !c.name) continue;
        map.set(c.name + "@" + c.domain, c);
      }
    };

    add(await chrome.cookies.getAll({ url: u.origin + "/" }));

    // Walk parent domains: s58.rapidgator.net → rapidgator.net → net (skip TLD-only)
    const parts = u.hostname.replace(/^www\./, "").split(".");
    for (let i = 0; i < parts.length - 1; i++) {
      const domain = parts.slice(i).join(".");
      if (domain.split(".").length < 2) continue;
      add(await chrome.cookies.getAll({ domain }));
      add(await chrome.cookies.getAll({ domain: "." + domain }));
    }

    // Explicit apex origins for common file hosts
    if (/rapidgator\.net$/i.test(u.hostname)) {
      add(await chrome.cookies.getAll({ url: "https://rapidgator.net/" }));
    }
    if (/nitroflare\.com$/i.test(u.hostname)) {
      add(await chrome.cookies.getAll({ url: "https://nitroflare.com/" }));
    }

    return [...map.values()].map((c) => ({
      name: c.name,
      value: c.value,
      domain: c.domain,
      path: c.path,
      secure: c.secure,
      expirationDate: c.expirationDate,
    }));
  } catch {
    return [];
  }
}

function isFileHostPageUrl(url) {
  try {
    const u = new URL(unwrapUrl(url));
    if (/rapidgator\.net$/i.test(u.hostname) && /\/file\//i.test(u.pathname)) return true;
    if (/nitroflare\.com$/i.test(u.hostname) && /\/view\//i.test(u.pathname)) return true;
    if (/(keep2share\.cc|k2s\.cc)$/i.test(u.hostname) && /\/file\//i.test(u.pathname)) return true;
    if (/turbobit\.net$/i.test(u.hostname) && !/\/download\//i.test(u.pathname)) return true;
  } catch {
    /* ignore */
  }
  return false;
}

function isCdnDownloadUrl(url) {
  try {
    const u = new URL(unwrapUrl(url));
    if (/\/download\//i.test(u.pathname)) return true;
    if (/^s\d+\./i.test(u.hostname) && /rapidgator\.net$/i.test(u.hostname)) return true;
  } catch {
    /* ignore */
  }
  return false;
}

/** Never steal login / account / homepage navigations as downloads */
function isSiteNavUrl(url) {
  try {
    const u = new URL(unwrapUrl(url));
    const p = (u.pathname || "/").toLowerCase();
    if (p === "/" || p === "") return true;
    if (
      /\/(auth|login|logout|registration|register|account|payment|premium|article|faq|news|upload|site|help|support|contact|about)/i.test(
        p
      )
    )
      return true;
    return false;
  } catch {
    return false;
  }
}

function looksLikeRealFileDownload(item, url) {
  if (!url || isSiteNavUrl(url)) return false;
  if (item.mime && /text\/html|text\/plain|application\/json/i.test(item.mime)) return false;
  let suggested = "";
  try {
    suggested = (item.filename || "").replace(/\\/g, "/").split("/").pop() || "";
  } catch {
    suggested = "";
  }
  if (/^(login|registration|index|auth)(\.|$)/i.test(suggested) && !/\.\w{2,5}$/i.test(suggested)) {
    return false;
  }
  // CDN /download/ always (Rapidgator premium)
  if (isCdnDownloadUrl(url)) return true;
  if (/\.(zip|rar|7z|exe|msi|iso|pdf|mp4|mkv|avi|webm|mp3|flac|apk|tar|gz|xz|7zip)(?:$|\?)/i.test(url)) return true;
  if (suggested && /\.(zip|rar|7z|exe|msi|iso|pdf|mp4|mkv|avi|webm|mp3|flac|apk|tar|gz)(?:$)/i.test(suggested))
    return true;
  // Chrome sometimes names CDN file just "download" — still steal if host looks like CDN
  try {
    const u = new URL(url);
    if (/rapidgator|nitroflare|keep2share|k2s\.cc/i.test(u.hostname) && /\/download\//i.test(u.pathname))
      return true;
  } catch {
    /* */
  }
  if ((item.fileSize || 0) > 200000 && item.mime && !/text\//i.test(item.mime)) return true;
  return false;
}

/** Open hoster file page; hoster.js will auto-click Download; catch steals CDN file */
async function openHosterPage(url) {
  url = unwrapUrl(url);
  const s = await chrome.storage.local.get({ tfAutoOpen: [] });
  const list = Array.isArray(s.tfAutoOpen) ? s.tfAutoOpen : [];
  list.push(url);
  // keep last 30
  await chrome.storage.local.set({ tfAutoOpen: list.slice(-30) });
  const tab = await chrome.tabs.create({ url, active: true });
  return { ok: true, tabId: tab.id, mode: "open" };
}

async function startDownload(url, extra = {}) {
  url = unwrapUrl(url);
  // ignore junk
  if (/sanet\.(st|cd|ws)/i.test(url) && !/\.(rar|zip|exe)(?:$|\?)/i.test(url)) {
    throw new Error("Skip sanet page links — use a Rapidgator button instead");
  }
  if (isSiteNavUrl(url) && !extra.forceDirect) {
    throw new Error("Skip site page (login/home) — open it in the browser normally");
  }
  if (/rapidgator\.net\/?$/i.test(url.replace(/\/$/, "") + "/".replace(/\/\/$/, "/"))) {
    try {
      const p = new URL(url).pathname;
      if (p === "/" || p === "") throw new Error("Rapidgator home skip");
    } catch (e) {
      if (/home skip/i.test(e.message)) throw e;
    }
  }

  // File page (/file/…) cannot be downloaded directly — open page + auto Download
  if (isFileHostPageUrl(url) && !isCdnDownloadUrl(url) && !extra.forceDirect) {
    return openHosterPage(url);
  }

  const cookies = await cookiesForUrl(url);
  // CDN direct links must use HTTP (IDM-style) — never yt-dlp → .unknown_video
  const isCdn = isCdnDownloadUrl(url) || !!extra.forceHttp;
  let filename = extra.filename ? String(extra.filename).replace(/\\/g, "/") : "";
  if (filename.includes("/")) filename = filename.split("/").pop();
  filename = filename.replace(/[<>:"|?*\x00-\x1f]/g, "_").trim();

  return apiFetch("/api/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url,
      format: extra.format || "best[height<=1080][ext=mp4]/bestvideo*[height<=1080]+bestaudio/best/best",
      extractMp3: !!extra.extractMp3,
      playlist: !!extra.playlist,
      cookies,
      filename: filename || undefined,
      forceHttp: isCdn || !!extra.forceHttp,
      source: "extension",
    }),
  });
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type !== "api") return;
  (async () => {
    try {
      if (msg.action === "ping") {
        reply({ ok: true, data: await apiFetch("/api/ping") });
        return;
      }
      if (msg.action === "formats") {
        const data = await apiFetch("/api/formats?url=" + encodeURIComponent(msg.url || ""));
        reply({ ok: true, data });
        return;
      }
      if (msg.action === "download") {
        const data = await startDownload(msg.url, msg);
        reply({ ok: true, data });
        return;
      }
      if (msg.action === "openHoster") {
        const data = await openHosterPage(msg.url);
        reply({ ok: true, data });
        return;
      }
      if (msg.action === "getCatch") {
        const s = await chrome.storage.local.get({ catchDownloads: true });
        reply({ ok: true, data: s });
        return;
      }
      if (msg.action === "setCatch") {
        await chrome.storage.local.set({ catchDownloads: !!msg.value });
        reply({ ok: true, data: { catchDownloads: !!msg.value } });
        return;
      }
      reply({ ok: false, error: "unknown" });
    } catch (e) {
      reply({ ok: false, error: e.message || "All Downloader offline" });
    }
  })();
  return true;
});

chrome.runtime.onInstalled.addListener((details) => {
  chrome.storage.local.set({ catchDownloads: true });
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "ad-link",
      title: "Download with All Downloader",
      contexts: ["link", "page", "video", "audio", "selection"],
    });
  });
  if (details.reason === "install" || details.reason === "update") {
    chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
  }
});

chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.get({ firstRunDone: false }, (s) => {
    if (!s.firstRunDone) chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
  });
});

chrome.storage.local.get({ firstRunDone: false, welcomeOpened: false }, (s) => {
  if (!s.firstRunDone && !s.welcomeOpened) {
    chrome.storage.local.set({ welcomeOpened: true });
    chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  let url = info.linkUrl || info.srcUrl || info.pageUrl || tab?.url;
  if (info.selectionText && /https?:\/\//i.test(info.selectionText)) {
    url = info.selectionText.trim().split(/\s+/)[0];
  }
  if (!url) return;
  try {
    await startDownload(url);
    notify("All Downloader", "Download started (with login cookies)");
  } catch (e) {
    notify("All Downloader", e.message);
  }
});

/** When Chrome starts real file download → steal for All Downloader (+ cookies) */
const recentCatch = new Set();
if (chrome.downloads && chrome.downloads.onCreated) {
  chrome.downloads.onCreated.addListener(async (item) => {
    try {
      const s = await chrome.storage.local.get({ catchDownloads: true });
      if (!s.catchDownloads) return;
      const url = unwrapUrl(item.finalUrl || item.url);
      if (!url || /^(blob:|data:|chrome:|edge:|about:)/i.test(url)) return;
      // Critical: do NOT steal Rapidgator Login / HTML pages
      if (!looksLikeRealFileDownload(item, url)) return;
      if (recentCatch.has(url)) return;
      recentCatch.add(url);
      setTimeout(() => recentCatch.delete(url), 10000);

      try {
        await chrome.downloads.cancel(item.id);
      } catch {
        /* */
      }
      try {
        await chrome.downloads.erase({ id: item.id });
      } catch {
        /* */
      }

      let suggested = "";
      try {
        suggested = (item.filename || "").replace(/\\/g, "/").split("/").pop() || "";
      } catch {
        suggested = "";
      }
      await startDownload(url, { filename: suggested, forceHttp: true });
      notify("All Downloader caught download", (suggested || item.filename || url).slice(-80));
    } catch (e) {
      notify("All Downloader", e.message || "Catch failed");
    }
  });
}

chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== "complete" || !tab.url) return;
  if (/youtube\.com|youtu\.be|vimeo|tiktok|dailymotion/i.test(tab.url)) {
    chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] }).catch(() => {});
  }
  // Do NOT auto-queue every rapidgator page — user clicks panel / catch instead
});
