const fs = require("fs");
const path = require("path");

/** Build Cookie request header from chrome.cookies list or raw string */
function toCookieHeader(cookieOrList) {
  if (!cookieOrList) return "";
  if (typeof cookieOrList === "string") return cookieOrList.trim();
  if (!Array.isArray(cookieOrList)) return "";
  return cookieOrList
    .filter((c) => c && c.name)
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
}

/**
 * Write Netscape cookies.txt for yt-dlp --cookies
 * @returns {string|null} file path
 */
function writeNetscapeCookies(cookieList, destFile) {
  if (!Array.isArray(cookieList) || !cookieList.length) return null;
  const lines = ["# Netscape HTTP Cookie File", "# All Downloader"];
  for (const c of cookieList) {
    if (!c || !c.name) continue;
    let domain = c.domain || "";
    if (!domain) continue;
    const includeSub = domain.startsWith(".") ? "TRUE" : "FALSE";
    if (!domain.startsWith(".") && domain.split(".").length >= 2) {
      // chrome sometimes returns without leading dot
    }
    const pth = c.path || "/";
    const secure = c.secure ? "TRUE" : "FALSE";
    const expires = c.expirationDate ? Math.floor(c.expirationDate) : 0;
    // domain \t flag \t path \t secure \t expiration \t name \t value
    lines.push(
      [domain, includeSub, pth, secure, String(expires), c.name, c.value == null ? "" : c.value].join("\t")
    );
  }
  if (lines.length <= 2) return null;
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  fs.writeFileSync(destFile, lines.join("\n"), "utf8");
  return destFile;
}

module.exports = { toCookieHeader, writeNetscapeCookies };
