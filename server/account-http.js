"use strict";

const { COOKIE_NAME, SESSION_SECONDS, HttpError } = require("./accounts.js");
const { createProxyPolicy } = require("./proxy.js");

const directPolicy = createProxyPolicy({});

function publicOrigin(env = process.env) {
  const value = env.PUBLIC_ORIGIN || env.RENDER_EXTERNAL_URL;
  if (!value) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("PUBLIC_ORIGIN must be an HTTP(S) origin.");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) {
    throw new Error("PUBLIC_ORIGIN must be an HTTP(S) origin without a path.");
  }
  return url.origin;
}

function isHttps(req, proxy = directPolicy) {
  if (proxy.publicOrigin) return proxy.publicOrigin.startsWith("https:");
  if (req.socket.encrypted) return true;
  if (!proxy.trustedPeer(req)) return false;
  const forwarded = req.headers["x-forwarded-proto"];
  return typeof forwarded === "string" && forwarded.split(",").pop().trim() === "https";
}

function sameOrigin(req, proxy = directPolicy) {
  try {
    const origin = req.headers.origin;
    if (typeof origin !== "string" || !req.headers.host) return false;
    const expected = proxy.publicOrigin || `${isHttps(req, proxy) ? "https" : "http"}://${req.headers.host}`;
    return new URL(origin).origin === expected && origin === new URL(origin).origin;
  } catch {
    return false;
  }
}

function tokenFromRequest(req) {
  const cookies = String(req.headers.cookie || "").split(";");
  const matches = cookies.map((cookie) => cookie.trim()).filter((cookie) => cookie.startsWith(`${COOKIE_NAME}=`));
  return matches.length === 1 ? matches[0].slice(COOKIE_NAME.length + 1) : null;
}

function cookie(req, token, maxAge, proxy = directPolicy) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req, proxy) ? "; Secure" : ""}`;
}

function json(res, status, value, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(value));
}

async function bodyJson(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
    throw new HttpError(415, "Content-Type must be application/json.");
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw new HttpError(413, "Request body too large.");
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!value || Array.isArray(value) || typeof value !== "object") throw new Error();
    return value;
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
}

function createRateLimiter(limit, windowMs) {
  const entries = new Map();
  return (key) => {
    const now = Date.now();
    if (entries.size > 10000) {
      for (const [entryKey, entry] of entries) if (entry.reset <= now) entries.delete(entryKey);
      if (entries.size > 10000 && !entries.has(key)) return false;
    }
    let entry = entries.get(key);
    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      entries.set(key, entry);
    }
    entry.count += 1;
    return entry.count <= limit;
  };
}

function createAccountHandler(store, onLogout = () => {}, proxy = directPolicy) {
  const allowAuth = createRateLimiter(20, 15 * 60 * 1000);
  const allowMutation = createRateLimiter(120, 15 * 60 * 1000);
  return async (req, res) => {
    const pathname = (req.url || "").split("?")[0];
    if (!pathname.startsWith("/api/")) return false;
    try {
      if (req.method === "GET" && pathname === "/api/session") {
        json(res, 200, { user: await store.session(tokenFromRequest(req)) });
        return true;
      }
      if (req.method !== "POST" || !["/api/register", "/api/login", "/api/logout", "/api/starter"].includes(pathname)) {
        throw new HttpError(404, "Not found.");
      }
      if (!sameOrigin(req, proxy)) throw new HttpError(403, "Same-origin request required.");
      const ip = proxy.clientIp(req);
      if (!allowMutation(ip) || (["/api/login", "/api/register"].includes(pathname) && !allowAuth(ip))) {
        throw new HttpError(429, "Too many requests. Try again later.");
      }
      const token = tokenFromRequest(req);
      if (pathname === "/api/logout") {
        await store.logout(token);
        onLogout(token);
        json(res, 200, { user: null }, { "Set-Cookie": cookie(req, "", 0, proxy) });
      } else {
        const body = await bodyJson(req);
        if (pathname === "/api/starter") {
          json(res, 200, { user: await store.chooseStarter(token, body.faction) });
        } else {
          const result = pathname === "/api/register"
            ? await store.register(body.username, body.password)
            : await store.login(body.username, body.password);
          json(res, 200, { user: result.user }, { "Set-Cookie": cookie(req, result.token, SESSION_SECONDS, proxy) });
        }
      }
    } catch (error) {
      if (!error.status) console.error("Account request failed:", error);
      if (!res.headersSent) json(res, error.status || 500, { error: error.status ? error.message : "Server error." });
    }
    return true;
  };
}

module.exports = { createAccountHandler, createRateLimiter, sameOrigin, tokenFromRequest, cookie, json, publicOrigin };
