"use strict";

const net = require("node:net");

function normalizeIp(value) {
  if (typeof value !== "string" || net.isIP(value) === 0) return null;
  if (net.isIP(value) === 4) return value;
  let address;
  try {
    address = new URL(`http://[${value}]/`).hostname.slice(1, -1);
  } catch {
    return null;
  }
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(address);
  if (!mapped) return address;
  const high = parseInt(mapped[1], 16);
  const low = parseInt(mapped[2], 16);
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
}

function createProxyPolicy(env = process.env, warn = console.warn) {
  const ranges = env.TRUST_PROXY_CIDRS;
  const hopsValue = env.TRUST_PROXY_HOPS;
  if (ranges === undefined && hopsValue === undefined) {
    return { clientIp: (req) => normalizeIp(req.socket.remoteAddress) || "unknown", trustedPeer: () => false };
  }
  if (typeof ranges !== "string" || !ranges.trim() || !/^[1-9]\d*$/.test(hopsValue || "") ||
      Number(hopsValue) > 16) {
    throw new Error("Set TRUST_PROXY_CIDRS and TRUST_PROXY_HOPS (1-16) together, or leave both unset.");
  }
  const hops = Number(hopsValue);
  const blockList = new net.BlockList();
  let warned = false;
  function fallback(peer) {
    if (!warned) {
      warned = true;
      warn("Trusted proxy configuration did not match the request or forwarded chain; rate limiting by socket peer.");
    }
    return peer;
  }
  for (const range of ranges.split(",")) {
    const parts = range.trim().split("/");
    const ip = normalizeIp(parts[0]);
    const family = ip && net.isIP(ip);
    const max = family === 4 ? 32 : 128;
    if (!ip || parts.length > 2 || (parts.length === 2 && !/^\d+$/.test(parts[1]))) {
      throw new Error("Invalid TRUST_PROXY_CIDRS entry.");
    }
    const prefix = parts.length === 2 ? Number(parts[1]) : max;
    if (prefix < 1 || prefix > max) throw new Error("Invalid TRUST_PROXY_CIDRS prefix.");
    blockList.addSubnet(ip, prefix, family === 4 ? "ipv4" : "ipv6");
  }
  function trusted(ip) {
    const family = net.isIP(ip);
    return Boolean(family) && blockList.check(ip, family === 4 ? "ipv4" : "ipv6");
  }
  function trustedPeer(req) {
    return trusted(normalizeIp(req.socket.remoteAddress));
  }
  return {
    trustedPeer,
    clientIp(req) {
      const peer = normalizeIp(req.socket.remoteAddress) || "unknown";
      if (!trusted(peer)) return fallback(peer);
      const forwarded = req.headers["x-forwarded-for"];
      if (typeof forwarded !== "string") return fallback(peer);
      const chain = forwarded.split(",");
      if (chain.length < hops) return fallback(peer);
      for (let index = 1; index < hops; index += 1) {
        if (!trusted(normalizeIp(chain[chain.length - index].trim()))) return fallback(peer);
      }
      return normalizeIp(chain[chain.length - hops].trim()) || fallback(peer);
    }
  };
}

module.exports = { createProxyPolicy, normalizeIp };
