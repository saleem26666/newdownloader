(function () {
  // Re-injection (background executeScript) should refresh the bar, not bail forever
  if (window.__allDownloaderEnsure) {
    try {
      window.__allDownloaderEnsure();
    } catch {}
    return;
  }
  window.__allDownloader = true;

  const SITES =
    /youtube\.com\/watch|youtu\.be\/|vimeo\.com\/|dailymotion\.com\/(?:video|embed|playlist)|dai\.ly\/|tiktok\.com\//i;
  const IS_YT = /youtube\.com|youtu\.be/i;
  const IS_DM = /dailymotion\.com|dai\.ly/i;

  // Instant presets (no wait for yt-dlp) — same as server PRESETS
  const PRESETS = [
    { id: "best[height<=1080][ext=mp4]/bestvideo*[height<=1080]+bestaudio/best/best", label: "MP4 — 1080p", category: "video" },
    { id: "best[height<=720][ext=mp4]/bestvideo*[height<=720]+bestaudio/best/best", label: "MP4 — 720p", category: "video" },
    { id: "best[ext=mp4]/bestvideo*+bestaudio/best", label: "MP4 — Best", category: "video" },
    { id: "bestaudio/best", label: "MP3 — Best Audio", category: "audio", extractMp3: true },
    { id: "bestaudio[abr<=192]/bestaudio/best", label: "MP3 — 192 kbps", category: "audio", extractMp3: true },
  ];

  function pageUrl() {
    return location.href.replace(/&list=[^&]*/g, "").replace(/&start_radio=\d+/g, "");
  }

  function videoTitle() {
    try {
      const meta = document.querySelector('meta[name="title"], meta[property="og:title"]');
      if (meta && meta.content) return meta.content.replace(/\s*-\s*YouTube$/i, "").trim();
      const h = document.querySelector("h1.ytd-watch-metadata yt-formatted-string, h1.title, h1");
      if (h && h.textContent) return h.textContent.trim();
    } catch {}
    return (document.title || "Video").replace(/\s*-\s*YouTube$/i, "").trim();
  }

  function esc(s) {
    const d = document.createElement("div");
    d.textContent = s || "";
    return d.innerHTML;
  }

  function closePanel() {
    document.getElementById("ad-panel")?.remove();
  }

  function call(action, payload) {
    return new Promise((resolve, reject) => {
      try {
        if (!chrome || !chrome.runtime || !chrome.runtime.sendMessage) {
          return reject(
            new Error(
              "Extension is not loaded. Open chrome://extensions → Developer mode ON → Load unpacked → select the AllDownloader-Extension folder → then press F5."
            )
          );
        }
        chrome.runtime.sendMessage({ type: "api", action, ...payload }, (res) => {
          if (chrome.runtime.lastError) {
            return reject(
              new Error(
                chrome.runtime.lastError.message +
                  " — Reload the extension on chrome://extensions, start All Downloader, then press F5."
              )
            );
          }
          if (!res || res.ok === false) {
            return reject(new Error((res && res.error) || "All Downloader is offline. Start the app, then press F5."));
          }
          resolve(res.data);
        });
      } catch (e) {
        reject(new Error(e.message || "Extension connection failed. Reload extension and press F5."));
      }
    });
  }

  function showError(msg) {
    closePanel();
    const overlay = document.createElement("div");
    overlay.id = "ad-panel";
    Object.assign(overlay.style, {
      position: "fixed", inset: "0", zIndex: "2147483647", background: "rgba(0,0,0,.72)",
      display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Segoe UI,Arial,sans-serif",
    });
    const box = document.createElement("div");
    Object.assign(box.style, {
      width: "420px", maxWidth: "94vw", background: "#121826", color: "#fff", borderRadius: "16px",
      padding: "20px", border: "1px solid #e11", boxShadow: "0 12px 40px rgba(0,0,0,.55)",
    });
    box.innerHTML = `<div style="color:#f87171;font-weight:700;margin-bottom:10px">Error</div>
      <div style="color:#cbd5e1;font-size:13px;line-height:1.5">${esc(msg)}</div>
      <button id="ad-x" style="margin-top:14px;padding:10px 16px;background:#e11;border:none;border-radius:8px;color:#fff;cursor:pointer;font-weight:700">Close</button>`;
    box.querySelector("#ad-x").onclick = () => overlay.remove();
    overlay.appendChild(box);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
    document.documentElement.appendChild(overlay);
  }

  async function start(formatId, extractMp3, label) {
    try {
      await call("download", { url: pageUrl(), format: formatId, extractMp3 });
      closePanel();
      toast("Started: " + label);
    } catch (e) {
      showError(e.message || "Download failed");
    }
  }

  function toast(t) {
    let el = document.getElementById("ad-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "ad-toast";
      Object.assign(el.style, {
        position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)",
        zIndex: "2147483647", background: "#111", color: "#fff", padding: "12px 20px",
        borderRadius: "10px", border: "2px solid #e11", fontFamily: "Segoe UI,Arial,sans-serif",
      });
      document.documentElement.appendChild(el);
    }
    el.textContent = t;
    el.style.display = "block";
    setTimeout(() => (el.style.display = "none"), 2800);
  }

  function openPanel() {
    closePanel();
    const overlay = document.createElement("div");
    overlay.id = "ad-panel";
    Object.assign(overlay.style, {
      position: "fixed", inset: "0", zIndex: "2147483647", background: "rgba(0,0,0,.72)",
      display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Segoe UI,Arial,sans-serif",
    });
    const box = document.createElement("div");
    Object.assign(box.style, {
      width: "420px", maxWidth: "94vw", maxHeight: "80vh", overflow: "auto",
      background: "#121826", color: "#fff", borderRadius: "16px", padding: "20px",
      border: "1px solid #e11", boxShadow: "0 12px 40px rgba(0,0,0,.55)",
    });

    const head = document.createElement("div");
    head.style.cssText = "display:flex;justify-content:space-between;gap:12px;margin-bottom:12px";
    head.innerHTML = `<div><div style="font-weight:800;font-size:16px">All Downloader</div>
      <div style="color:#9aa;font-size:12px;margin-top:4px">${esc(videoTitle())}</div></div>`;
    const x = document.createElement("button");
    x.textContent = "✕";
    x.style.cssText = "background:#333;border:none;color:#fff;width:34px;height:34px;border-radius:8px;cursor:pointer";
    x.onclick = closePanel;
    head.appendChild(x);
    box.appendChild(head);

    PRESETS.forEach((p) => {
      const b = document.createElement("button");
      b.textContent = (p.category === "audio" ? "🎵 " : "🎬 ") + p.label;
      Object.assign(b.style, {
        display: "block", width: "100%", textAlign: "left", margin: "6px 0", padding: "12px 14px",
        background: "#1e293b", color: "#fff", border: "none", borderRadius: "10px", cursor: "pointer", fontSize: "14px",
      });
      b.onmouseenter = () => (b.style.background = "#b91c1c");
      b.onmouseleave = () => (b.style.background = "#1e293b");
      b.onclick = () => start(p.id, !!p.extractMp3, p.label);
      box.appendChild(b);
    });

    overlay.appendChild(box);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) closePanel(); });
    document.documentElement.appendChild(overlay);
  }

  function findYtAnchor() {
    return (
      document.querySelector("#above-the-fold") ||
      document.querySelector("#bottom-row") ||
      document.querySelector("ytd-watch-metadata") ||
      document.querySelector("#player-container-outer") ||
      document.querySelector("#player") ||
      document.querySelector("ytd-player")
    );
  }

  function findDmAnchor() {
    return (
      document.querySelector('[class*="VideoInfo"]') ||
      document.querySelector('[class*="video_info"]') ||
      document.querySelector('[data-testid="video-info"]') ||
      document.querySelector("main h1")?.closest("section, article, div") ||
      document.querySelector("#player-wrapper") ||
      document.querySelector('[class*="Player__container"]') ||
      document.querySelector('[class*="player_container"]') ||
      document.querySelector('div[class*="Player"]') ||
      document.querySelector("#video_container") ||
      document.querySelector("dailymotion-player") ||
      document.querySelector("main")
    );
  }

  function makeDownloadBar() {
    const bar = document.createElement("div");
    bar.id = "ad-bar";
    bar.innerHTML = `<button type="button" id="ad-bar-btn" style="
      border:0;cursor:pointer;width:100%;padding:10px 14px;font-weight:800;font-size:14px;
      font-family:Segoe UI,Arial,sans-serif;color:#fff;
      background:linear-gradient(90deg,#e11d48,#be123c);border-radius:10px;
      box-shadow:0 4px 14px rgba(225,29,72,.35);letter-spacing:.2px">
      ⬇ DOWNLOAD with All Downloader — choose format
    </button>`;
    bar.style.cssText = "display:block;width:100%;margin:8px 0 10px;z-index:2147483646;box-sizing:border-box";
    bar.querySelector("#ad-bar-btn").onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      openPanel();
    };
    return bar;
  }

  function placeBar(bar, anchor) {
    if (anchor) {
      bar.style.position = "";
      bar.style.top = "";
      bar.style.left = "";
      bar.style.transform = "";
      bar.style.width = "100%";
      if (bar.parentElement !== anchor.parentElement || bar.nextSibling !== anchor) {
        anchor.parentElement?.insertBefore(bar, anchor);
      }
      return;
    }
    if (!bar.isConnected) {
      Object.assign(bar.style, {
        position: "fixed",
        top: "72px",
        left: "50%",
        transform: "translateX(-50%)",
        width: "min(640px, 92vw)",
        zIndex: "2147483646",
      });
      document.documentElement.appendChild(bar);
    }
  }

  function ensureBar() {
    if (!SITES.test(location.href)) {
      document.getElementById("ad-bar")?.remove();
      document.getElementById("ad-btn")?.remove();
      return;
    }

    // YouTube: IDM-style bar under the player
    if (IS_YT.test(location.href)) {
      document.getElementById("ad-btn")?.remove();
      let bar = document.getElementById("ad-bar");
      if (!bar) bar = makeDownloadBar();
      placeBar(bar, findYtAnchor());
      return;
    }

    // Dailymotion: always fixed top bar (SPA rebuilds eat in-page nodes)
    if (IS_DM.test(location.href)) {
      document.getElementById("ad-btn")?.remove();
      let bar = document.getElementById("ad-bar");
      if (!bar) bar = makeDownloadBar();
      Object.assign(bar.style, {
        position: "fixed",
        top: "70px",
        left: "50%",
        transform: "translateX(-50%)",
        width: "min(640px, 92vw)",
        zIndex: "2147483646",
        margin: "0",
        display: "block",
      });
      if (!bar.isConnected || bar.parentElement !== document.documentElement) {
        document.documentElement.appendChild(bar);
      }
      return;
    }

    // Other sites: compact floating button
    document.getElementById("ad-bar")?.remove();
    let btn = document.getElementById("ad-btn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "ad-btn";
      btn.type = "button";
      btn.textContent = "⬇ DOWNLOAD";
      Object.assign(btn.style, {
        position: "fixed", top: "88px", right: "18px", zIndex: "2147483646",
        padding: "12px 18px", border: "3px solid #fff", borderRadius: "999px",
        background: "linear-gradient(135deg,#ef4444,#991b1b)", color: "#fff",
        fontWeight: "900", fontSize: "14px", cursor: "pointer",
        boxShadow: "0 8px 24px rgba(239,68,68,.55)", fontFamily: "Segoe UI,Arial,sans-serif",
      });
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPanel();
      };
      document.documentElement.appendChild(btn);
    }
  }

  window.__allDownloaderEnsure = ensureBar;
  ensureBar();
  setInterval(ensureBar, 400);
  new MutationObserver(ensureBar).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("yt-navigate-finish", ensureBar, true);
})();
