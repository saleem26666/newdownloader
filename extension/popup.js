chrome.runtime.sendMessage({ type: "api", action: "ping" }, (res) => {
  const el = document.getElementById("st");
  if (chrome.runtime.lastError || !res?.ok) {
    el.className = "bad";
    el.textContent = "Offline — run START.bat";
  } else {
    el.className = "ok";
    el.textContent = "Online ✓";
  }
});

chrome.storage.local.get({ catchDownloads: true }, (s) => {
  const c = document.getElementById("catch");
  if (c) c.checked = !!s.catchDownloads;
});

document.getElementById("catch")?.addEventListener("change", (e) => {
  chrome.runtime.sendMessage({ type: "api", action: "setCatch", value: e.target.checked });
});
