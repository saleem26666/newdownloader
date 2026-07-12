const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");
const { fixDownloadName } = require("./fixName");

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

function libFor(url) {
  return String(url).startsWith("http://") ? http : https;
}

function followRequest(url, opts = {}, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 12) return reject(new Error("Too many redirects"));
    let u;
    try {
      u = new URL(url);
    } catch {
      return reject(new Error("Invalid URL"));
    }
    const headers = {
      "User-Agent": UA,
      Accept: "*/*",
      Connection: "close",
      ...(opts.headers || {}),
    };
    const req = libFor(url).request(
      url,
      { method: opts.method || "GET", headers, timeout: opts.timeout || 60000 },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const next = new URL(res.headers.location, url).href;
          followRequest(next, opts, redirects + 1).then(resolve).catch(reject);
          return;
        }
        resolve({ res, finalUrl: url });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Request timeout"));
    });
    req.on("error", reject);
    req.end();
  });
}

function filenameFromHeaders(headers, fallbackUrl) {
  const cd = headers["content-disposition"] || "";
  const m =
    /filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;\s]+)/i.exec(cd);
  let name = decodeURIComponent((m && (m[1] || m[2] || m[3])) || "").replace(/["']/g, "");
  if (!name) {
    try {
      name = path.basename(new URL(fallbackUrl).pathname) || "download";
    } catch {
      name = "download";
    }
  }
  name = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim() || "download";
  // Strip path junk from disposition names
  name = path.basename(name.replace(/\\/g, "/"));
  if (!path.extname(name)) {
    const ct = (headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    const map = {
      "application/zip": ".zip",
      "application/x-zip-compressed": ".zip",
      "application/x-rar-compressed": ".rar",
      "application/vnd.rar": ".rar",
      "application/rar": ".rar",
      "application/x-rar": ".rar",
      "application/x-7z-compressed": ".7z",
      "application/pdf": ".pdf",
      "video/mp4": ".mp4",
      "video/webm": ".webm",
      "video/x-matroska": ".mkv",
      "audio/mpeg": ".mp3",
      "application/octet-stream": "",
    };
    if (map[ct]) name += map[ct];
  }
  return name;
}

function uniquePath(dir, name) {
  let dest = path.join(dir, name);
  if (!fs.existsSync(dest)) return dest;
  const ext = path.extname(name);
  const base = path.basename(name, ext);
  for (let i = 1; i < 9999; i++) {
    dest = path.join(dir, `${base} (${i})${ext}`);
    if (!fs.existsSync(dest)) return dest;
  }
  return path.join(dir, `${base}-${Date.now()}${ext}`);
}

function formatBytes(n) {
  if (!n || n < 0) return "";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return v.toFixed(i ? 2 : 0) + u[i];
}

/**
 * Probe URL: size, accept-ranges, content-type, suggested name
 */
async function probeUrl(url, headers = {}) {
  let { res, finalUrl } = await followRequest(url, { method: "HEAD", headers });
  // some hosts reject HEAD
  if (res.statusCode === 405 || res.statusCode === 501 || res.statusCode === 403) {
    res.resume();
    ({ res, finalUrl } = await followRequest(url, {
      method: "GET",
      headers: { ...headers, Range: "bytes=0-0" },
    }));
  }
  const status = res.statusCode || 0;
  const ct = (res.headers["content-type"] || "").toLowerCase();
  const isHtml = ct.includes("text/html");
  let size = Number(res.headers["content-length"]) || 0;
  if (res.headers["content-range"]) {
    const m = /\/(\d+)\s*$/.exec(res.headers["content-range"]);
    if (m) size = Number(m[1]);
  }
  const acceptRanges =
    /bytes/i.test(res.headers["accept-ranges"] || "") ||
    !!res.headers["content-range"] ||
    status === 206;
  const name = filenameFromHeaders(res.headers, finalUrl);
  // drain body if any
  res.resume();
  if (status >= 400) {
    const err = new Error("HTTP " + status);
    err.status = status;
    throw err;
  }
  return { size, acceptRanges, isHtml, name, finalUrl, contentType: ct };
}

function downloadRange(url, start, end, headers, destFd, offset) {
  return new Promise(async (resolve, reject) => {
    try {
      const { res } = await followRequest(url, {
        method: "GET",
        headers: { ...headers, Range: `bytes=${start}-${end}` },
      });
      if (res.statusCode !== 206 && res.statusCode !== 200) {
        res.resume();
        return reject(new Error("Range HTTP " + res.statusCode));
      }
      let pos = offset;
      const writeAsync = (chunk) =>
        new Promise((resWrite, rejWrite) => {
          fs.write(destFd, chunk, 0, chunk.length, pos, (err, written) => {
            if (err) return rejWrite(err);
            pos += written;
            resWrite();
          });
        });
      try {
        for await (const chunk of res) {
          await writeAsync(chunk);
        }
        resolve(pos - offset);
      } catch (e) {
        reject(e);
      }
    } catch (e) {
      reject(e);
    }
  });
}

function downloadSingle(url, headers, destPath, onProgress) {
  return new Promise(async (resolve, reject) => {
    try {
      const { res, finalUrl } = await followRequest(url, { method: "GET", headers });
      if (res.statusCode >= 400) {
        res.resume();
        return reject(new Error("HTTP " + res.statusCode));
      }
      const total = Number(res.headers["content-length"]) || 0;
      const ws = fs.createWriteStream(destPath);
      let got = 0;
      let last = Date.now();
      let lastGot = 0;
      res.on("data", (chunk) => {
        got += chunk.length;
        const now = Date.now();
        if (now - last > 250) {
          const speed = ((got - lastGot) / ((now - last) / 1000)) | 0;
          last = now;
          lastGot = got;
          onProgress &&
            onProgress({
              percent: total ? Math.min(99, (got / total) * 100) : 0,
              speed: formatBytes(speed) + "/s",
              totalLabel: total ? formatBytes(total) : formatBytes(got),
              got,
              total,
            });
        }
      });
      res.pipe(ws);
      ws.on("finish", () => resolve({ path: destPath, finalUrl, size: got }));
      ws.on("error", reject);
      res.on("error", reject);
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * IDM-style multi-connection download into downloadsDir
 */
async function multiHttpDownload(url, downloadsDir, opts = {}) {
  const connections = Math.max(1, Math.min(32, opts.connections || 16));
  const headers = opts.headers || {};
  const onProgress = opts.onProgress || (() => {});

  const probe = await probeUrl(url, headers);
  if (probe.isHtml) {
    const err = new Error("HTML_PAGE");
    err.code = "HTML_PAGE";
    throw err;
  }

  // Prefer real name: Chrome suggested name, else Content-Disposition
  let saveName = probe.name || "download";
  if (opts.filename) {
    const suggested = path.basename(String(opts.filename).replace(/\\/g, "/"));
    const sExt = path.extname(suggested);
    const pExt = path.extname(probe.name || "");
    if (sExt && !/\.unknown/i.test(sExt)) saveName = suggested;
    else if (pExt && !/\.unknown/i.test(pExt)) saveName = probe.name;
    else saveName = suggested || probe.name;
  }

  const dest = uniquePath(downloadsDir, saveName);
  const total = probe.size;

  if (!probe.acceptRanges || !total || total < 2 * 1024 * 1024 || connections === 1) {
    await downloadSingle(probe.finalUrl || url, headers, dest, onProgress);
    onProgress({ percent: 100, speed: "", totalLabel: formatBytes(total), got: total, total });
    const finalPath = fixDownloadName(dest);
    return { path: finalPath, size: total || fs.statSync(finalPath).size, name: path.basename(finalPath) };
  }

  // preallocate
  const fd = fs.openSync(dest, "w");
  try {
    fs.ftruncateSync(fd, total);
  } catch {
    /* ignore */
  }

  const n = connections;
  const part = Math.floor(total / n);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const start = i * part;
    const end = i === n - 1 ? total - 1 : start + part - 1;
    parts.push({ start, end, got: 0 });
  }

  let lastTick = Date.now();
  let lastSum = 0;
  const tick = () => {
    const sum = parts.reduce((a, p) => a + p.got, 0);
    const now = Date.now();
    const dt = (now - lastTick) / 1000;
    const speed = dt > 0 ? (sum - lastSum) / dt : 0;
    lastTick = now;
    lastSum = sum;
    onProgress({
      percent: Math.min(99, (sum / total) * 100),
      speed: formatBytes(speed) + "/s",
      totalLabel: formatBytes(total),
      got: sum,
      total,
      connections: n,
    });
  };
  const iv = setInterval(tick, 400);

  try {
    await Promise.all(
      parts.map(async (p) => {
        const { res } = await followRequest(probe.finalUrl || url, {
          method: "GET",
          headers: { ...headers, Range: `bytes=${p.start}-${p.end}` },
        });
        if (res.statusCode !== 206 && res.statusCode !== 200) {
          res.resume();
          throw new Error("Range HTTP " + res.statusCode);
        }
        let pos = p.start;
        await new Promise((resolve, reject) => {
          const queue = [];
          let writing = false;
          let ended = false;
          let failed = null;

          const pump = () => {
            if (writing || failed) return;
            if (!queue.length) {
              if (ended) resolve();
              return;
            }
            writing = true;
            const chunk = queue.shift();
            fs.write(fd, chunk, 0, chunk.length, pos, (err, written) => {
              writing = false;
              if (err) {
                failed = err;
                reject(err);
                return;
              }
              pos += written;
              p.got += written;
              pump();
            });
          };

          res.on("data", (chunk) => {
            queue.push(chunk);
            pump();
          });
          res.on("end", () => {
            ended = true;
            pump();
          });
          res.on("error", reject);
        });
      })
    );
  } catch (e) {
    clearInterval(iv);
    fs.closeSync(fd);
    try {
      fs.unlinkSync(dest);
    } catch {
      /* */
    }
    // fallback single stream
    return downloadSingle(probe.finalUrl || url, headers, dest, onProgress).then((r) => {
      const finalPath = fixDownloadName(r.path);
      return {
        path: finalPath,
        size: r.size,
        name: path.basename(finalPath),
      };
    });
  }

  clearInterval(iv);
  fs.closeSync(fd);
  onProgress({ percent: 100, speed: "", totalLabel: formatBytes(total), got: total, total });
  const finalPath = fixDownloadName(dest);
  return { path: finalPath, size: total, name: path.basename(finalPath) };
}

module.exports = {
  probeUrl,
  multiHttpDownload,
  filenameFromHeaders,
  formatBytes,
};
