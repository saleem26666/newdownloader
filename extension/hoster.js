/** Rapidgator / Nitroflare file pages: catch Download clicks + optional auto-click */
(function () {
  if (window.__allDownloaderHoster) return;
  window.__allDownloaderHoster = true;

  const PAGE =
    /rapidgator\.net\/file\//i.test(location.href) ||
    /nitroflare\.com\/view\//i.test(location.href) ||
    /keep2share\.cc\/file\//i.test(location.href) ||
    /k2s\.cc\/file\//i.test(location.href);

  if (!PAGE) return;

  function toast(msg, ok) {
    let el = document.getElementById("tf-hoster-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "tf-hoster-toast";
      Object.assign(el.style, {
        position: "fixed",
        bottom: "20px",
        left: "20px",
        zIndex: "2147483647",
        background: "#0f172a",
        color: "#fff",
        padding: "12px 16px",
        borderRadius: "12px",
        border: "2px solid #4ade80",
        fontFamily: "Segoe UI,Arial,sans-serif",
        fontSize: "13px",
        maxWidth: "380px",
        boxShadow: "0 8px 30px rgba(0,0,0,.45)",
      });
      document.documentElement.appendChild(el);
    }
    el.style.borderColor = ok === false ? "#f87171" : "#4ade80";
    el.textContent = msg;
    clearTimeout(el._t);
    el._t = setTimeout(() => {
      try {
        el.remove();
      } catch {
        /* */
      }
    }, 4000);
  }

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function sendToApp(url, filename) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(
          {
            type: "api",
            action: "download",
            url,
            filename: filename || undefined,
            forceHttp: true,
            forceDirect: true,
          },
          (res) => {
            if (chrome.runtime.lastError || !res || res.ok === false) {
              resolve({
                ok: false,
                error: (res && res.error) || chrome.runtime.lastError?.message || "offline",
              });
              return;
            }
            resolve({ ok: true });
          }
        );
      } catch (e) {
        resolve({ ok: false, error: e.message });
      }
    });
  }

  function isDownloadHref(href) {
    if (!href) return false;
    try {
      const u = new URL(href, location.href);
      if (/\/download\//i.test(u.pathname)) return true;
      if (/^s\d+\./i.test(u.hostname) && /rapidgator|nitroflare|keep2share|k2s/i.test(u.hostname))
        return true;
      return false;
    } catch {
      return /\/download\//i.test(href);
    }
  }

  function findDownloadHref() {
    const selectors = [
      'a[href*="/download/"]',
      "#button_download",
      ".btn-download",
      "a.btn-download",
      "#download",
      ".download-button",
      'a[id*="download" i]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.href && isDownloadHref(el.href)) return el.href;
      if (el && el.getAttribute && el.getAttribute("href") && isDownloadHref(el.getAttribute("href"))) {
        try {
          return new URL(el.getAttribute("href"), location.href).href;
        } catch {
          /* */
        }
      }
    }
    for (const el of document.querySelectorAll("a[href]")) {
      if (!visible(el)) continue;
      if (isDownloadHref(el.href)) return el.href;
      const t = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (/download/i.test(t) && t.length < 40 && el.href && !/auth|login/i.test(el.href)) {
        return el.href;
      }
    }
    return "";
  }

  async function queueCdn(url) {
    if (!url) return false;
    toast("All Downloader: sending file…");
    const r = await sendToApp(url);
    if (r.ok) {
      toast("Queued in All Downloader", true);
      return true;
    }
    toast("FAIL: " + r.error, false);
    return false;
  }

  function clickDownload() {
    const href = findDownloadHref();
    if (href && isDownloadHref(href)) {
      queueCdn(href);
      return true;
    }
    const selectors = [
      'a[href*="/download/"]',
      "#button_download",
      ".btn-download",
      "a.btn-download",
      "#download",
      ".download-button",
      'input[type="submit"][value*="Download" i]',
      'button[id*="download" i]',
      'a[id*="download" i]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && visible(el)) {
        el.click();
        return true;
      }
    }
    for (const el of document.querySelectorAll("a, button, input[type=button], input[type=submit]")) {
      if (!visible(el)) continue;
      const t = ((el.value || el.textContent || "") + "").replace(/\s+/g, " ").trim();
      if (/^(download|premium\s*download|high\s*speed|download\s*now)$/i.test(t)) {
        el.click();
        return true;
      }
      if (/download/i.test(t) && t.length < 40 && !/slow|free|wait/i.test(t)) {
        el.click();
        return true;
      }
    }
    return false;
  }

  // Intercept Download / Open-in-browser CDN links → All Downloader (with cookies)
  document.addEventListener(
    "click",
    async (e) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey) return;
      const a = e.target && e.target.closest && e.target.closest("a[href]");
      if (!a) return;
      const href = a.href || "";
      if (!isDownloadHref(href)) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      await queueCdn(href);
    },
    true
  );

  // Floating button so user can always send file without relying on Chrome download catch
  function ensureBar() {
    if (document.getElementById("ad-hoster-bar")) return;
    const bar = document.createElement("div");
    bar.id = "ad-hoster-bar";
    Object.assign(bar.style, {
      position: "fixed",
      top: "12px",
      right: "12px",
      zIndex: "2147483646",
      display: "flex",
      gap: "8px",
      fontFamily: "Segoe UI,Arial,sans-serif",
    });
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "⬇ All Downloader";
    Object.assign(btn.style, {
      padding: "10px 14px",
      border: "0",
      borderRadius: "10px",
      background: "linear-gradient(135deg,#e11d48,#9f1239)",
      color: "#fff",
      fontWeight: "800",
      cursor: "pointer",
      boxShadow: "0 6px 20px rgba(0,0,0,.35)",
    });
    btn.onclick = async () => {
      const href = findDownloadHref();
      if (href) {
        await queueCdn(href);
        return;
      }
      toast("Click the site Download button — All Downloader will catch it");
      clickDownload();
    };
    bar.appendChild(btn);
    document.documentElement.appendChild(bar);
  }

  async function shouldAuto() {
    try {
      const s = await chrome.storage.local.get({ tfAutoOpen: [] });
      const list = Array.isArray(s.tfAutoOpen) ? s.tfAutoOpen : [];
      const href = location.href.split("#")[0];
      const hit = list.find(
        (u) =>
          href.startsWith(String(u).split("#")[0].replace(/\/$/, "")) ||
          String(u).startsWith(href.replace(/\/$/, ""))
      );
      if (!hit) {
        const id = (
          location.pathname.match(/\/file\/([a-z0-9]+)/i) ||
          location.pathname.match(/\/view\/([a-z0-9]+)/i) ||
          []
        )[1];
        if (id && list.some((u) => String(u).includes(id))) return true;
        return false;
      }
      const next = list.filter((u) => u !== hit);
      await chrome.storage.local.set({ tfAutoOpen: next });
      return true;
    } catch {
      return false;
    }
  }

  ensureBar();

  (async () => {
    const auto = await shouldAuto();
    if (!auto) return;
    toast("All Downloader: starting download…");
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      if (clickDownload() || tries > 25) {
        clearInterval(iv);
        if (tries > 25) toast("Click Download or the red All Downloader button", false);
      }
    }, 400);
  })();
})();
