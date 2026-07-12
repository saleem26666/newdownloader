/** Sanet.st / warez blogs: find hoster URLs even when links are obfuscated */
(function () {
  if (window.__allDownloaderCatch) return;
  window.__allDownloaderCatch = true;

  const HOST_RE =
    /(?:https?:\/\/)?(?:www\.)?(?:rapidgator\.net|nitroflare\.com|turbobit\.net|keep2share\.cc|k2s\.cc|ddownload\.com|1fichier\.com|mediafire\.com|katfile\.com|filejoker\.net|uploaded\.net|ul\.to)\/[^\s"'<>\\]+/gi;
  const ANON_RE = /https?:\/\/(?:www\.)?anonymz\.com\/\?(https?:\/\/[^\s"'<>\\]+)/gi;
  const FILE_RE =
    /\.(zip|rar|7z|exe|msi|iso|pdf|mp4|mkv|apk)(?:$|\?)/i;
  const ON_SANET = /sanet\.(st|cd|ws)/i.test(location.hostname);
  // Never hijack clicks on the hoster site itself (Login / Registration must work)
  const ON_HOSTER =
    /(?:^|\.)(rapidgator\.net|nitroflare\.com|turbobit\.net|keep2share\.cc|k2s\.cc|ddownload\.com|1fichier\.com|mediafire\.com|katfile\.com|filejoker\.net)$/i.test(
      location.hostname
    );

  function unwrap(url) {
    if (!url) return "";
    try {
      let u = String(url).trim().replace(/[),.;]+$/g, "");
      const m = u.match(/anonymz\.com\/?\?(https?:\/\/.+)$/i);
      if (m) return decodeURIComponent(m[1]);
      const parsed = new URL(u, location.href);
      for (const key of ["url", "u", "target", "to", "link"]) {
        const v = parsed.searchParams.get(key);
        if (v && /^https?:\/\//i.test(v)) return v;
      }
      const q = parsed.search.replace(/^\?/, "");
      if (/^https?:\/\//i.test(q)) return q;
      return parsed.href;
    } catch {
      return String(url);
    }
  }

  function normalizeHostUrl(u) {
    u = unwrap(u);
    if (!/^https?:\/\//i.test(u)) u = "https://" + u.replace(/^\/\//, "");
    try {
      return new URL(u).href;
    } catch {
      return u;
    }
  }

  function extractUrlsFromHtml() {
    const html = document.documentElement.innerHTML || "";
    const set = new Set();
    let m;
    const anon = new RegExp(ANON_RE.source, "gi");
    while ((m = anon.exec(html))) {
      set.add(normalizeHostUrl(m[1] || m[0]));
    }
    const host = new RegExp(HOST_RE.source, "gi");
    while ((m = host.exec(html))) {
      set.add(normalizeHostUrl(m[0]));
    }
    document.querySelectorAll("a[href], area[href]").forEach((a) => {
      const h = unwrap(a.href);
      if (/rapidgator|nitroflare|turbobit|keep2share|ddownload|1fichier|mediafire|katfile|anonymz/i.test(h)) {
        set.add(normalizeHostUrl(h));
      }
    });
    // data attributes
    document.querySelectorAll("[data-url],[data-href],[data-link],[data-clipboard-text]").forEach((el) => {
      for (const attr of ["data-url", "data-href", "data-link", "data-clipboard-text"]) {
        const v = el.getAttribute(attr);
        if (v && /https?:\/\//i.test(v)) set.add(normalizeHostUrl(v));
      }
    });
    return [...set].filter((u) =>
      /rapidgator\.net\/file\/|nitroflare\.com\/view\/|turbobit\.net|keep2share|k2s\.cc\/file|ddownload\.com|1fichier\.com|katfile\.com/i.test(
        u
      )
    );
  }

  function toast(t, ok) {
    let el = document.getElementById("tf-catch-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "tf-catch-toast";
      Object.assign(el.style, {
        position: "fixed",
        bottom: "20px",
        left: "20px",
        zIndex: "2147483647",
        background: "#0f172a",
        color: "#fff",
        padding: "12px 16px",
        borderRadius: "12px",
        border: "2px solid #e11d48",
        fontFamily: "Segoe UI,Arial,sans-serif",
        fontSize: "13px",
        maxWidth: "360px",
        boxShadow: "0 8px 30px rgba(0,0,0,.45)",
      });
      document.documentElement.appendChild(el);
    }
    el.style.borderColor = ok === false ? "#f87171" : "#4ade80";
    el.textContent = t;
    clearTimeout(el._t);
    el._t = setTimeout(() => el.remove(), 3500);
  }

  function isFileHostPage(url) {
    try {
      const u = new URL(normalizeHostUrl(url));
      if (/rapidgator\.net$/i.test(u.hostname) && /\/file\//i.test(u.pathname)) return true;
      if (/nitroflare\.com$/i.test(u.hostname) && /\/view\//i.test(u.pathname)) return true;
      if (/(keep2share\.cc|k2s\.cc)$/i.test(u.hostname) && /\/file\//i.test(u.pathname)) return true;
    } catch {
      /* ignore */
    }
    return false;
  }

  function isCdnUrl(url) {
    try {
      const u = new URL(normalizeHostUrl(url));
      return /\/download\//i.test(u.pathname) || /^s\d+\./i.test(u.hostname);
    } catch {
      return false;
    }
  }

  /** Site pages (login, home, articles) must NEVER be captured as downloads */
  function isSiteNavUrl(url) {
    try {
      const u = new URL(normalizeHostUrl(url));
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
      return true;
    }
  }

  function isCatchableHostUrl(url) {
    if (isSiteNavUrl(url)) return false;
    return isFileHostPage(url) || isCdnUrl(url) || FILE_RE.test(url);
  }

  function sendDownload(url) {
    url = normalizeHostUrl(url);
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: "api", action: "download", url }, (res) => {
          if (chrome.runtime.lastError || !res || res.ok === false) {
            resolve({
              ok: false,
              error:
                (res && res.error) ||
                chrome.runtime.lastError?.message ||
                "All Downloader offline",
            });
            return;
          }
          resolve({ ok: true, data: res.data });
        });
      } catch (e) {
        resolve({ ok: false, error: e.message });
      }
    });
  }

  async function capture(url) {
    url = normalizeHostUrl(url);
    if (!isCatchableHostUrl(url)) {
      toast("Skipped (not a file link)", false);
      return false;
    }
    // File page → open Rapidgator tab (auto Download). CDN → queue HTTP download.
    if (isFileHostPage(url) && !isCdnUrl(url)) {
      toast("Opening hoster pageâ€¦");
      const r = await sendDownload(url);
      if (!r.ok) {
        toast("FAIL: " + r.error + " â€” start All Downloader / reload extension", false);
        return false;
      }
      toast("Hoster opened â€” Download auto / catch ON âœ“", true);
      return true;
    }
    toast("All Downloaderâ€¦");
    const r = await sendDownload(url);
    if (!r.ok) {
      toast("FAIL: " + r.error + " â€” start All Downloader first", false);
      return false;
    }
    toast("All Downloader queue âœ“ " + url.slice(0, 50), true);
    return true;
  }

  function hostLabel(u) {
    try {
      const h = new URL(u).hostname.replace(/^www\./, "");
      if (/rapidgator/i.test(h)) return "Rapidgator";
      if (/nitroflare/i.test(h)) return "Nitroflare";
      return h;
    } catch {
      return "Link";
    }
  }

  function ensurePanel() {
    let panel = document.getElementById("tf-sanet-panel");
    if (panel) return panel;
    panel = document.createElement("div");
    panel.id = "tf-sanet-panel";
    Object.assign(panel.style, {
      position: "fixed",
      top: "80px",
      right: "12px",
      zIndex: "2147483646",
      width: "300px",
      maxHeight: "70vh",
      overflow: "auto",
      background: "#0b1220",
      color: "#e8eef8",
      border: "2px solid #e11d48",
      borderRadius: "14px",
      padding: "12px",
      fontFamily: "Segoe UI,Arial,sans-serif",
      fontSize: "12px",
      boxShadow: "0 12px 40px rgba(0,0,0,.5)",
    });
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <b style="color:#fda4af;font-size:14px">All Downloader</b>
        <button id="tf-close" type="button" style="background:#1e293b;border:0;color:#fff;border-radius:6px;padding:2px 8px;cursor:pointer">Ã—</button>
      </div>
      <div id="tf-status" style="color:#94a3b8;margin-bottom:8px">Links scanâ€¦</div>
      <div id="tf-list"></div>
      <button id="tf-all" type="button" style="width:100%;margin-top:8px;padding:10px;border:0;border-radius:10px;background:linear-gradient(135deg,#e11d48,#9f1239);color:#fff;font-weight:800;cursor:pointer">Download ALL with All Downloader</button>
      <button id="tf-rescan" type="button" style="width:100%;margin-top:6px;padding:8px;border:0;border-radius:10px;background:#1e293b;color:#fff;cursor:pointer">Rescan page</button>
    `;
    document.documentElement.appendChild(panel);
    panel.querySelector("#tf-close").onclick = () => panel.remove();
    panel.querySelector("#tf-rescan").onclick = () => refreshPanel();
    panel.querySelector("#tf-all").onclick = async () => {
      const urls = extractUrlsFromHtml();
      if (!urls.length) {
        toast("No hoster links found on this page", false);
        return;
      }
      toast("Opening " + urls.length + " hoster page(s)â€¦");
      // Open with small delay so Chrome doesn't block tabs
      for (let i = 0; i < urls.length; i++) {
        await capture(urls[i]);
        if (i < urls.length - 1) await new Promise((r) => setTimeout(r, 800));
      }
    };
    return panel;
  }

  function refreshPanel() {
    const panel = ensurePanel();
    const list = panel.querySelector("#tf-list");
    const status = panel.querySelector("#tf-status");
    const urls = extractUrlsFromHtml();
    status.textContent = urls.length
      ? urls.length + " hoster link(s) found â€” click below"
      : "No links yet â€” wait for the page to load, then Rescan";
    list.innerHTML = "";
    urls.forEach((u) => {
      const row = document.createElement("button");
      row.type = "button";
      row.textContent = "â¬‡ " + hostLabel(u);
      row.title = u;
      Object.assign(row.style, {
        display: "block",
        width: "100%",
        textAlign: "left",
        marginBottom: "6px",
        padding: "8px 10px",
        border: "1px solid #243047",
        borderRadius: "8px",
        background: "#121a2b",
        color: "#fff",
        cursor: "pointer",
        fontWeight: "700",
      });
      row.onclick = () => capture(u);
      list.appendChild(row);
    });
  }

  // Click intercept only on blogs/warez pages — NEVER on Rapidgator itself
  // (otherwise Login / Registration links get stolen as "downloads")
  if (!ON_HOSTER) {
    document.addEventListener(
      "click",
      async (e) => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey) return;
        const t = e.target;
        if (t.closest && t.closest("#tf-sanet-panel,#tf-badge")) return;

        // After copy-icon click, clipboard often has the real file URL
        setTimeout(async () => {
          try {
            const text = await navigator.clipboard.readText();
            if (text && /rapidgator|nitroflare|turbobit|keep2share|ddownload|1fichier/i.test(text)) {
              const url = normalizeHostUrl(text.trim().split(/\s+/)[0]);
              if (isCatchableHostUrl(url)) await capture(url);
            }
          } catch {
            /* no clipboard permission / empty */
          }
        }, 150);

        const a = t.closest && t.closest("a[href]");
        if (a && a.href) {
          const real = unwrap(a.href);
          if (
            /rapidgator|nitroflare|turbobit|anonymz|keep2share|ddownload|1fichier|mediafire/i.test(real) &&
            isCatchableHostUrl(real)
          ) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            await capture(real);
            return;
          }
        }

        // Clicked on text/icon labeled Rapidgator without proper href (sanet blogs)
        const block = t.closest && t.closest("a, button, span, div, li, td");
        const label = ((block && (block.innerText || block.textContent)) || "").slice(0, 80);
        if (/rapidgator|nitroflare|turbobit/i.test(label)) {
          const urls = extractUrlsFromHtml().filter((u) => {
            if (/rapidgator/i.test(label)) return /rapidgator/i.test(u);
            if (/nitroflare/i.test(label)) return /nitroflare/i.test(u);
            return true;
          });
          if (urls[0]) {
            e.preventDefault();
            e.stopPropagation();
            await capture(urls[0]);
          }
        }
      },
      true
    );
  }

  // Panel on sanet only — do not inject badge on Rapidgator (breaks site UX)
  if (ON_SANET) {
    refreshPanel();
    setTimeout(refreshPanel, 1500);
    setTimeout(refreshPanel, 4000);
    const mo = new MutationObserver(() => {
      clearTimeout(window.__tfPanelT);
      window.__tfPanelT = setTimeout(refreshPanel, 500);
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
