const st = document.getElementById("st");

document.getElementById("allow").onclick = async () => {
  st.className = "ok";
  st.textContent = "Extension is ready. Keep Developer mode ON. You can close this tab.";
  await chrome.storage.local.set({ firstRunDone: true, catchDownloads: true });
};

document.getElementById("ext").onclick = () => {
  chrome.tabs.create({ url: "chrome://extensions" });
};

document.getElementById("app").onclick = () => {
  chrome.tabs.create({ url: "http://127.0.0.1:9460/" });
};

chrome.storage.local.set({ firstRunDone: true, catchDownloads: true });
st.className = "ok";
st.textContent = "All Downloader extension loaded. Keep Developer mode ON so it stays after Chrome restart.";
