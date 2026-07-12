const $ = (id) => document.getElementById(id);

function escHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function api(path, opts) {
  const r = await fetch(path, opts);
  const text = await r.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  if (!r.ok) {
    throw new Error(data.error || `API error (${r.status}) — restart All Downloader`);
  }
  return data;
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("on"));
    btn.classList.add("on");
    const tab = btn.dataset.tab;
    $("view-home").classList.toggle("hidden", tab !== "home");
    $("view-settings").classList.toggle("hidden", tab !== "settings");
    if (tab === "settings") loadSettingsForm();
  };
});

if (location.hash === "#settings") {
  document.querySelector('.tab[data-tab="settings"]')?.click();
}

$("go").onclick = async () => {
  const url = $("url").value.trim();
  const sel = $("fmt");
  const format = sel.value;
  const extractMp3 = sel.selectedOptions[0].dataset.mp3 === "1";
  const playlist = !!$("playlist")?.checked;
  if (!url) {
    $("msg").className = "err";
    $("msg").textContent = "Paste a URL or links first";
    return;
  }
  try {
    const r = await api("/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, format, extractMp3, playlist }),
    });
    const n = r.count || 1;
    $("msg").className = "ok";
    $("msg").textContent =
      n > 1
        ? `${n} downloads started — see progress below`
        : playlist || /playlist\?list=/i.test(url)
          ? "Playlist download started"
          : "Download started — see progress below";
    $("url").value = "";
    refresh();
  } catch (e) {
    $("msg").className = "err";
    $("msg").textContent = e.message;
  }
};

$("url")?.addEventListener("input", () => {
  const u = $("url").value.trim();
  if (/\/playlist\?|youtube\.com\/playlist/i.test(u) && $("playlist")) {
    $("playlist").checked = true;
  }
});

$("folder").onclick = async () => {
  try {
    $("msg").className = "ok";
    $("msg").textContent = "Opening Explorer in front…";
    const r = await api("/api/open-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    $("msg").className = "ok";
    $("msg").textContent = "Opened: " + (r.path || "folder");
  } catch (e) {
    $("msg").className = "err";
    $("msg").textContent = e.message;
  }
};

$("set-conn")?.addEventListener("input", () => {
  $("set-conn-val").textContent = $("set-conn").value;
});

async function loadSettingsForm() {
  try {
    const s = await api("/api/settings");
    $("set-conn").value = s.connections || 16;
    $("set-conn-val").textContent = String(s.connections || 16);
    $("set-dir").value = s.downloadDir || "";
    if ($("set-app")) $("set-app").value = s.appRoot || "";
    $("set-sort").checked = s.autoSort !== false;
    document.querySelectorAll("#cat-grid [data-cat]").forEach((el) => {
      const k = el.dataset.cat;
      el.checked = !s.categories || s.categories[k] !== false;
    });
    if ($("conn")) $("conn").textContent = s.connections || 16;
  } catch (e) {
    $("set-msg").className = "err";
    $("set-msg").textContent = e.message;
  }
}

$("set-open-app")?.addEventListener("click", async () => {
  const dir = ($("set-app")?.value || "").trim();
  if (!dir) return;
  try {
    await api("/api/open-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: dir }),
    });
  } catch (e) {
    $("set-msg").className = "err";
    $("set-msg").textContent = e.message;
  }
});

async function showSetupGateIfNeeded() {
  try {
    const s = await api("/api/settings");
    if (!s.needsSetup) return;
    const gate = $("setup-gate");
    if (!gate) return;
    gate.classList.remove("hidden");
    $("setup-app").value = s.appRoot || "";
    $("setup-dir").value = s.defaultDownloadDir || s.downloadDir || "";
    if ($("setup-default")) $("setup-default").textContent = s.defaultDownloadDir || "Downloads\\AllDownloader";
    $("setup-sort").checked = s.autoSort !== false;
  } catch {
    /* ignore */
  }
}

$("setup-browse")?.addEventListener("click", async () => {
  $("setup-msg").className = "ok";
  $("setup-msg").textContent = "Folder window opening in front…";
  try {
    const r = await api("/api/pick-folder", { method: "POST" });
    if (r.cancelled) {
      $("setup-msg").textContent = "Cancelled";
      return;
    }
    $("setup-dir").value = r.path || "";
    $("setup-msg").textContent = "Selected: " + r.path;
  } catch (e) {
    $("setup-msg").className = "err";
    $("setup-msg").textContent = e.message;
  }
});

$("setup-open-app")?.addEventListener("click", async () => {
  const dir = ($("setup-app")?.value || "").trim();
  if (!dir) return;
  try {
    await api("/api/open-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: dir }),
    });
  } catch (e) {
    $("setup-msg").className = "err";
    $("setup-msg").textContent = e.message;
  }
});

$("setup-save")?.addEventListener("click", async () => {
  const downloadDir = ($("setup-dir")?.value || "").trim();
  if (!downloadDir) {
    $("setup-msg").className = "err";
    $("setup-msg").textContent = "Choose a download folder first";
    return;
  }
  try {
    await api("/api/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        downloadDir,
        autoSort: !!$("setup-sort")?.checked,
      }),
    });
    $("setup-gate")?.classList.add("hidden");
    refresh();
    loadSettingsForm();
  } catch (e) {
    $("setup-msg").className = "err";
    $("setup-msg").textContent = e.message;
  }
});

showSetupGateIfNeeded();

$("set-browse")?.addEventListener("click", async () => {
  $("set-msg").className = "ok";
  $("set-msg").textContent = "Folder window opening in FRONT — look for 'All Downloader - Choose Folder' / taskbar…";
  try {
    const r = await api("/api/pick-folder", { method: "POST" });
    if (r.cancelled) {
      $("set-msg").textContent = "Cancelled";
      return;
    }
    $("set-dir").value = r.path || "";
    $("set-msg").className = "ok";
    $("set-msg").textContent = "Folder set: " + r.path;
    refresh();
  } catch (e) {
    $("set-msg").className = "err";
    $("set-msg").textContent = e.message;
  }
});

$("set-save")?.addEventListener("click", async () => {
  const categories = {};
  document.querySelectorAll("#cat-grid [data-cat]").forEach((el) => {
    categories[el.dataset.cat] = !!el.checked;
  });
  try {
    const r = await api("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        connections: Number($("set-conn").value),
        downloadDir: $("set-dir").value.trim(),
        autoSort: !!$("set-sort").checked,
        setupDone: true,
        categories,
      }),
    });
    $("set-msg").className = "ok";
    $("set-msg").textContent = "Settings saved";
    if ($("conn")) $("conn").textContent = r.settings.connections;
    refresh();
  } catch (e) {
    $("set-msg").className = "err";
    $("set-msg").textContent = e.message;
  }
});

$("set-open")?.addEventListener("click", async () => {
  const dir = ($("set-dir").value || "").trim();
  $("set-msg").className = "ok";
  $("set-msg").textContent = "Opening folder…";
  try {
    if (dir) {
      await api("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ downloadDir: dir }),
      });
    }
    const r = await api("/api/open-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: dir || undefined }),
    });
    $("set-msg").className = "ok";
    $("set-msg").textContent = "Folder opened: " + (r.path || dir);
    refresh();
  } catch (e) {
    $("set-msg").className = "err";
    $("set-msg").textContent = e.message;
  }
});

function renderList(el, items, empty) {
  if (!items?.length) {
    el.innerHTML = `<div class="empty">${empty}</div>`;
    return;
  }
  el.innerHTML = items
    .map((i) => {
      const pct = Math.round(Number(i.percent) || 0);
      const meta = [
        i.status === "downloading" ? `Progress ${pct}%` : i.status,
        i.speed || "",
        i.eta && i.eta !== "Unknown" ? `ETA ${i.eta}` : "",
        i.totalLabel || "",
        i.engine ? i.engine : "",
        i.connections ? `${i.connections} links` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const pathHtml = i.filePath
        ? `<div class="path" title="${String(i.filePath).replace(/"/g, "&quot;")}">${String(i.filePath)}</div>`
        : "";
      const pathAttr = i.filePath
        ? ` data-path="${encodeURIComponent(i.filePath)}" data-title="${encodeURIComponent(i.title || "")}"`
        : "";
      const buttons =
        i.status === "completed"
          ? `<div class="actions">
              <button class="ghost" data-open-id="${i.id}"${pathAttr}>Open</button>
              <button class="ghost" data-loc-id="${i.id}"${pathAttr}>Show in folder</button>
            </div>`
          : i.status === "error"
            ? `<div class="actions">
              ${i.url ? `<button class="ghost" data-retry-id="${i.id}">Retry</button>` : ""}
              <button class="ghost" data-remove-id="${i.id}">Remove</button>
            </div>`
            : i.status === "downloading"
              ? `<div class="actions">
              <button class="ghost" data-remove-id="${i.id}">Cancel</button>
            </div>`
              : "";
      return `<div class="item">
        <div class="title">${(i.title || i.url || "").slice(0, 70)}</div>
        <div class="pct">${i.status === "downloading" ? pct + "%" : i.status}</div>
        <div class="bar"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>
        <div class="meta">${meta}</div>
        ${pathHtml}
        ${i.error ? `<div class="err">${i.error}</div>` : ""}
        ${buttons}
      </div>`;
    })
    .join("");

  el.querySelectorAll("button[data-open-id]").forEach((b) => {
    b.onclick = async () => {
      try {
        const filePath = b.dataset.path ? decodeURIComponent(b.dataset.path) : "";
        const title = b.dataset.title ? decodeURIComponent(b.dataset.title) : "";
        const r = await api("/api/open-file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: b.dataset.openId, path: filePath, title }),
        });
        if ($("msg")) {
          $("msg").className = "ok";
          $("msg").textContent = "Opened: " + (r.path || filePath || "file");
        }
      } catch (e) {
        $("msg").className = "err";
        $("msg").textContent = e.message + " — try Show in folder";
      }
    };
  });
  el.querySelectorAll("button[data-loc-id]").forEach((b) => {
    b.onclick = async () => {
      try {
        const filePath = b.dataset.path ? decodeURIComponent(b.dataset.path) : "";
        const title = b.dataset.title ? decodeURIComponent(b.dataset.title) : "";
        const r = await api("/api/open-location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: b.dataset.locId, path: filePath, title }),
        });
        if ($("msg")) {
          $("msg").className = "ok";
          $("msg").textContent = r.note || "Folder: " + (r.folder || r.path || "downloads");
        }
      } catch (e) {
        if ($("msg")) {
          $("msg").className = "err";
          $("msg").textContent = e.message;
        }
      }
    };
  });
  el.querySelectorAll("button[data-retry-id]").forEach((b) => {
    b.onclick = async () => {
      try {
        await api("/api/history/retry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: b.dataset.retryId }),
        });
        $("msg").className = "ok";
        $("msg").textContent = "Retry started";
        refresh();
      } catch (e) {
        $("msg").className = "err";
        $("msg").textContent = e.message;
      }
    };
  });
  el.querySelectorAll("button[data-remove-id]").forEach((b) => {
    b.onclick = async () => {
      try {
        // Cancel active download if present
        const id = b.dataset.removeId;
        await api("/api/history/remove", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        });
        $("msg").className = "ok";
        $("msg").textContent = "Removed";
        refresh();
      } catch (e) {
        $("msg").className = "err";
        $("msg").textContent = e.message;
      }
    };
  });
}

let refreshing = false;
let stateFailCount = 0;

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const s = await api("/api/state");
    stateFailCount = 0;
    if ($("dlpath")) $("dlpath").textContent = s.downloadDir || "(unknown)";
    if ($("conn") && s.connections) $("conn").textContent = s.connections;
    const n = (s.active || []).length;
    const top = (s.active || [])[0];
    const pct = top ? Math.round(Number(top.percent) || 0) : 0;
    document.title = n ? `All Downloader ${pct}%` : "All Downloader";
    if ($("active-count")) $("active-count").textContent = n ? String(n) : "";
    const banner = $("live-banner");
    if (banner) {
      if (n && top) {
        banner.classList.remove("hidden");
        banner.innerHTML = `<span class="big">${pct}%</span> ${escHtml(
          (top.title || "Downloading…").slice(0, 60)
        )} ${top.speed ? "· " + escHtml(top.speed) : ""} ${
          top.eta && top.eta !== "Unknown" ? "· ETA " + escHtml(top.eta) : ""
        }`;
      } else {
        banner.classList.add("hidden");
        banner.innerHTML = "";
      }
    }
    renderList($("active"), s.active, "No active downloads — start one from YouTube or paste a link above");
    renderList($("history"), s.history, "No history yet");
  } catch {
    stateFailCount++;
    // Don't flash "offline" on every busy poll while downloads are writing to disk
    if (stateFailCount >= 4) {
      document.title = "All Downloader (offline)";
      $("active").innerHTML = `<div class="err">Server offline — run START.bat / RESTART.bat</div>`;
    }
  } finally {
    refreshing = false;
  }
}

refresh();
setInterval(refresh, 500);
loadSettingsForm();

$("clear-errors")?.addEventListener("click", async () => {
  try {
    const r = await api("/api/history/clear-errors", { method: "POST" });
    $("msg").className = "ok";
    $("msg").textContent = `Removed ${r.removed || 0} error(s)`;
    refresh();
  } catch (e) {
    $("msg").className = "err";
    $("msg").textContent = e.message;
  }
});
