"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { WebSocketServer } = require("ws");
const { Room, loadDefinition } = require("./game-room.js");
const { AccountStore, assertOwnership } = require("./accounts.js");
const { createAccountHandler, createRateLimiter, sameOrigin, tokenFromRequest, json, publicOrigin } = require("./account-http.js");
const { createProxyPolicy } = require("./proxy.js");

const PORT = Number(process.env.PORT || 8001);
const RECONNECT_GRACE_MS = Number(process.env.RECONNECT_GRACE_MS || 60000);
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const definition = loadDefinition();
const rooms = new Map();
const proxy = { ...createProxyPolicy(), publicOrigin: publicOrigin() };
const store = new AccountStore(process.env.DATABASE_URL, definition);

function makeCode() {
  for (;;) {
    const bytes = randomBytes(5);
    const code = Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
    if (!rooms.has(code)) {
      return code;
    }
  }
}

function send(client, message) {
  if (client && client.ws.readyState === 1) {
    client.ws.send(JSON.stringify(message));
  }
}

function sendSnapshots(room) {
  room.seats.forEach((entry, seat) => {
    if (entry && entry.connected) {
      send(entry.client, { type: "state", state: room.snapshot(seat) });
    }
  });
}

function sendRoomStatus(room) {
  room.seats.forEach((entry, seat) => {
    if (!entry || !entry.connected) {
      return;
    }
    const other = room.seats[1 - seat];
    send(entry.client, {
      type: "room",
      code: room.code,
      seat,
      opponentPresent: Boolean(other),
      opponentReady: Boolean(other && other.ready),
      selfReady: Boolean(entry.ready),
      inMatch: Boolean(room.state && !room.state.gameOver)
    });
  });
}

function notifyOther(room, seat, message) {
  const other = room.seats[1 - seat];
  if (other && other.connected) {
    send(other.client, message);
  }
}

function leaveRoom(client, reason) {
  const room = client.room;
  if (!room) {
    return;
  }
  const seat = client.seat;
  const entry = room.seats[seat];
  if (entry && entry.graceTimer) {
    clearTimeout(entry.graceTimer);
  }
  const inMatch = Boolean(room.state && !room.state.gameOver);
  room.forfeit(seat);
  if (inMatch) {
    sendSnapshots(room);
  }
  room.removePlayer(seat);
  client.room = null;
  client.seat = null;
  notifyOther(room, seat, { type: "opponent-left", inMatch, reason });
  if (room.playerCount() === 0) {
    rooms.delete(room.code);
  } else {
    sendRoomStatus(room);
  }
}

function handleDisconnect(client) {
  const room = client.room;
  if (!room) {
    return;
  }
  const seat = client.seat;
  const entry = room.seats[seat];
  const inMatch = Boolean(room.state && !room.state.gameOver);
  if (!inMatch) {
    leaveRoom(client, "disconnected");
    return;
  }
  entry.connected = false;
  notifyOther(room, seat, { type: "opponent-disconnected", graceSeconds: Math.round(RECONNECT_GRACE_MS / 1000) });
  entry.graceTimer = setTimeout(() => {
    entry.graceTimer = null;
    room.forfeit(seat);
    sendSnapshots(room);
    notifyOther(room, seat, { type: "opponent-left", inMatch: true, reason: "timeout" });
    room.removePlayer(seat);
    if (room.playerCount() === 0) {
      rooms.delete(room.code);
    }
  }, RECONNECT_GRACE_MS);
}

function joinRoom(client, room) {
  const seat = room.addPlayer(client);
  if (seat < 0) {
    send(client, { type: "error", code: "room-full", message: "That room is full." });
    return;
  }
  client.room = room;
  client.seat = seat;
  send(client, { type: "joined", code: room.code, seat, token: client.token });
  notifyOther(room, seat, { type: "opponent-joined" });
  sendRoomStatus(room);
}

function handleMessage(client, message) {
  switch (message.type) {
    case "create": {
      if (client.room) {
        leaveRoom(client, "left");
      }
      const room = new Room(makeCode(), definition);
      rooms.set(room.code, room);
      joinRoom(client, room);
      break;
    }
    case "join": {
      const code = String(message.code || "").trim().toUpperCase();
      const room = rooms.get(code);
      if (!code || !room) {
        send(client, { type: "error", code: "invalid-code", message: `No room with code "${code}" was found.` });
        break;
      }
      if (client.room) {
        leaveRoom(client, "left");
      }
      joinRoom(client, room);
      break;
    }
    case "rejoin": {
      if (client.room) {
        send(client, { type: "error", code: "rejoin-failed", message: "Leave your current room first." });
        break;
      }
      const room = rooms.get(String(message.code || "").toUpperCase());
      const seat = room ? room.seats.findIndex((entry) =>
        entry && entry.token === message.token && entry.client.accountId === client.accountId) : -1;
      if (seat < 0) {
        send(client, { type: "error", code: "rejoin-failed", message: "That session has expired." });
        break;
      }
      const entry = room.seats[seat];
      if (entry.graceTimer) {
        clearTimeout(entry.graceTimer);
        entry.graceTimer = null;
      }
      if (entry.client !== client && entry.client.ws.readyState === 1) {
        entry.client.room = null;
        entry.client.ws.close();
      }
      entry.client = client;
      entry.connected = true;
      client.room = room;
      client.seat = seat;
      client.token = entry.token;
      send(client, { type: "joined", code: room.code, seat, token: entry.token, rejoined: true });
      notifyOther(room, seat, { type: "opponent-reconnected" });
      sendRoomStatus(room);
      if (room.state) {
        send(client, { type: "state", state: room.snapshot(seat) });
      }
      break;
    }
    case "setup": {
      if (!client.room) {
        send(client, { type: "error", message: "Join a room first." });
        break;
      }
      const room = client.room;
      const started = room.submitSetup(client.seat, message.setup);
      sendRoomStatus(room);
      if (started) {
        sendSnapshots(room);
      }
      break;
    }
    case "action": {
      if (!client.room) {
        send(client, { type: "error", message: "Join a room first." });
        break;
      }
      client.room.applyAction(client.seat, message.name, message.args);
      sendSnapshots(client.room);
      break;
    }
    case "leave":
      leaveRoom(client, "left");
      break;
    default:
      send(client, { type: "error", message: "Unknown message." });
  }
}

const ROOT = path.resolve(__dirname, "..");
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary",
  ".webm": "video/webm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav"
};
// Only these top-level entries are public; server code and tests are not served.
const PUBLIC_ENTRIES = new Set(["index.html", "app.js", "game-engine.js", "card-catalog.js", "scene-view.js",
  "styles.css", "cards.json", "art", "data", "assets", "node_modules"]);

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
const accountHandler = createAccountHandler(store, (token) => {
  if (!token) return;
  for (const ws of wss.clients) {
    if (ws.sessionToken === token) ws.close(1008, "Session ended.");
  }
}, proxy);
const httpServer = http.createServer(async (req, res) => {
  if (await accountHandler(req, res)) return;
  let urlPath;
  try {
    urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  } catch {
    json(res, 400, { error: "Invalid URL." });
    return;
  }
  if (urlPath === "/healthz") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }
  const relative = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const file = path.resolve(ROOT, relative);
  const top = path.relative(ROOT, file).split(path.sep)[0];
  if (!file.startsWith(ROOT + path.sep) || !PUBLIC_ENTRIES.has(top)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Content-Length": stat.size
    });
    fs.createReadStream(file).pipe(res);
  });
});

const allowUpgrade = createRateLimiter(120, 15 * 60 * 1000);
httpServer.on("upgrade", async (req, socket, head) => {
  const reject = (status, text) => {
    if (!socket.destroyed) socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  };
  if (!sameOrigin(req, proxy)) return reject(403, "Forbidden");
  if (!allowUpgrade(proxy.clientIp(req))) return reject(429, "Too Many Requests");
  const token = tokenFromRequest(req);
  try {
    const identity = await store.withAuthorizedSession(token, (account) => account);
    if (socket.destroyed) return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.sessionToken = token;
      wss.emit("connection", ws, req, identity);
    });
  } catch (error) {
    if (!error.status) console.error("WebSocket authentication failed:", error);
    reject(error.status || 500, error.status === 401 ? "Unauthorized" : error.status === 403 ? "Forbidden" : "Internal Server Error");
  }
});

wss.on("connection", (ws, req, identity) => {
  const client = { ws, room: null, seat: null, token: randomBytes(24).toString("hex"), accountId: identity.id };
  let queue = Promise.resolve();
  let pending = 0;
  const allowMessage = createRateLimiter(240, 60 * 1000);
  let expiryTimer;
  function scheduleExpiry() {
    const remaining = new Date(identity.expiresAt).getTime() - Date.now();
    if (remaining <= 0) return ws.close(1008, "Session expired.");
    expiryTimer = setTimeout(scheduleExpiry, Math.min(remaining, 2147483647));
  }
  scheduleExpiry();
  ws.on("message", (data) => {
    if (pending >= 32 || !allowMessage("socket")) {
      ws.close(1008, "Too many messages.");
      return;
    }
    pending += 1;
    queue = queue.then(async () => {
      if (ws.readyState !== 1) return;
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        send(client, { type: "error", message: "Malformed message." });
        return;
      }
      if (!message || typeof message !== "object" || Array.isArray(message)) return;
      try {
        await store.withAuthorizedSession(ws.sessionToken, (account) => {
          if (account.id !== client.accountId) throw new Error("Session changed.");
          try {
            if (message.type === "setup") assertOwnership(account.user, message.setup);
            handleMessage(client, message);
          } catch (error) {
            send(client, { type: "error", message: error.message });
          }
        });
      } catch (error) {
        if (error.status === 401 || error.status === 403 || error.message === "Session changed.") {
          ws.close(1008, "Session ended.");
        } else {
          console.error("WebSocket account check failed:", error);
          ws.close(1011, "Server error.");
        }
      }
    }).catch((error) => {
      console.error("WebSocket message failed:", error);
      ws.close(1011, "Server error.");
    }).finally(() => { pending -= 1; });
  });
  ws.on("close", () => {
    clearTimeout(expiryTimer);
    if (client.room && client.room.seats[client.seat] && client.room.seats[client.seat].client === client) {
      handleDisconnect(client);
    }
  });
});

store.init().then(() => {
  httpServer.listen(PORT, () => console.log(`Lil' Guys multiplayer server listening on port ${PORT}`));
}).catch(async (error) => {
  console.error("Account database initialization failed:", error.message);
  await store.close();
  process.exitCode = 1;
});
