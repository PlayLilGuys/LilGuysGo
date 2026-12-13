"use strict";

// WARNING: these intentionally seeded credentials are public and must never protect real data.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const WebSocket = require("ws");
const { AccountStore, verifyPassword } = require("../server/accounts.js");
const { loadDefinition } = require("../server/game-room.js");

const databaseUrl = process.env.TEST_DATABASE_URL;

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function messageQueue(ws) {
  const messages = [];
  const waiting = [];
  ws.on("message", (data) => {
    const message = JSON.parse(data.toString());
    if (waiting.length) waiting.shift()(message);
    else messages.push(message);
  });
  return async (type) => {
    for (;;) {
      const message = messages.length ? messages.shift() : await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${type}`)), 5000);
        waiting.push((value) => { clearTimeout(timer); resolve(value); });
      });
      if (message.type === type) return message;
    }
  };
}

async function connect(url, origin, sessionCookie) {
  const ws = new WebSocket(url, { headers: { Origin: origin, ...(sessionCookie ? { Cookie: sessionCookie } : {}) } });
  await once(ws, "open");
  return ws;
}

test("PostgreSQL accounts, concurrent starter choices and authenticated sockets", { skip: !databaseUrl, timeout: 60000 }, async (t) => {
  const store = new AccountStore(databaseUrl, loadDefinition());
  const suffix = crypto.randomBytes(5).toString("hex");
  const names = [`u${suffix}a`, `u${suffix}b`, `u${suffix}c`];
  const sockets = [];
  let child;
  t.after(async () => {
    for (const ws of sockets) ws.terminate();
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    await store.pool.query("DELETE FROM accounts WHERE username = ANY($1::text[])", [names]);
    await store.close();
  });

  await store.init();
  const seeds = (await store.pool.query("SELECT username, password_hash, is_dev FROM accounts WHERE username IN ('woah', 'isa') ORDER BY username")).rows;
  assert.equal(seeds.length, 2);
  for (const seed of seeds) {
    assert.equal(seed.is_dev, true);
    assert.equal(await verifyPassword("12345", seed.password_hash), true);
  }
  await store.init();
  const again = (await store.pool.query("SELECT username, password_hash FROM accounts WHERE username IN ('woah', 'isa') ORDER BY username")).rows;
  assert.deepEqual(again.map((row) => row.password_hash), seeds.map((row) => row.password_hash));

  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}`;
  child = spawn(process.execPath, [path.join("server", "server.js")], { env: { ...process.env, DATABASE_URL: databaseUrl, PORT: String(port) }, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  for (let attempts = 0; attempts < 100; attempts += 1) {
    if (child.exitCode !== null) throw new Error(`Server exited: ${output}`);
    try { if ((await fetch(origin + "/healthz")).ok) break; } catch {}
    if (attempts === 99) throw new Error(`Server did not start: ${output}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const post = (path, body, sessionCookie, requestOrigin = origin) => fetch(origin + path, {
    method: "POST", headers: { origin: requestOrigin, "content-type": "application/json", ...(sessionCookie ? { cookie: sessionCookie } : {}) },
    body: JSON.stringify(body)
  });
  async function register(name) {
    const response = await post("/api/register", { username: name, password: "password123" });
    assert.equal(response.status, 200);
    return { cookie: response.headers.get("set-cookie").split(";")[0], body: await response.json() };
  }
  for (const username of ["woah", "isa"]) {
    const login = await post("/api/login", { username, password: "12345" });
    assert.equal(login.status, 200);
    const devCookie = login.headers.get("set-cookie").split(";")[0];
    let dev = (await login.json()).user;
    assert.equal(dev.isDev, true);
    assert.equal(dev.collection.wizards.length, loadDefinition().characters.length);
    assert.equal(Object.keys(dev.collection.cards).length, loadDefinition().cards.length);
    if (!dev.starterCompleted) {
      const selected = await post("/api/starter", { faction: "aquatic" }, devCookie);
      assert.equal(selected.status, 200);
      dev = (await selected.json()).user;
    }
    assert.equal(dev.starterCompleted, true);
    assert.equal(dev.deck.cards.length, 25);
  }
  const [a, b, c] = await Promise.all(names.map(register));
  assert.deepEqual(a.body.user.collection.wizards, ["banana", "gourd"]);
  assert.equal((await post("/api/register", { username: names[0].toUpperCase(), password: "password123" })).status, 409);

  async function deniedUpgrade(sessionCookie, requestOrigin = origin) {
    const ws = new WebSocket(wsUrl, { headers: { Origin: requestOrigin, ...(sessionCookie ? { Cookie: sessionCookie } : {}) } });
    ws.on("error", () => {});
    const [, response] = await once(ws, "unexpected-response");
    response.resume();
    ws.terminate();
    return response.statusCode;
  }
  assert.equal(await deniedUpgrade(null), 401);
  assert.equal(await deniedUpgrade(c.cookie), 403);
  assert.equal(await deniedUpgrade(a.cookie, "https://evil.example"), 403);
  const cToken = c.cookie.slice(c.cookie.indexOf("=") + 1);
  await store.pool.query("UPDATE account_sessions SET expires_at = TIMESTAMPTZ '1900-01-01' WHERE token_hash = $1",
    [crypto.createHash("sha256").update(cToken).digest("hex")]);
  assert.deepEqual(await (await fetch(origin + "/api/session", { headers: { cookie: c.cookie } })).json(), { user: null });
  assert.equal(await deniedUpgrade(c.cookie), 401);
  assert.equal((await post("/api/login", { username: names[0], password: "password123" })).status, 200);
  const expired = await store.pool.query("SELECT 1 FROM account_sessions WHERE token_hash = $1",
    [crypto.createHash("sha256").update(cToken).digest("hex")]);
  assert.equal(expired.rowCount, 0);
  assert.equal((await (await fetch(origin + "/api/session", { headers: { cookie: a.cookie } })).json()).user.username, names[0]);

  const selections = await Promise.all(["aquatic", "forest"].map((faction) => post("/api/starter", { faction }, a.cookie)));
  assert.deepEqual(selections.map((response) => response.status).sort(), [200, 409]);
  const chosen = await selections.find((response) => response.status === 200).json();
  const cardCount = await store.pool.query("SELECT SUM(c.count)::integer AS total FROM account_cards c JOIN accounts a ON a.id = c.account_id WHERE a.username = $1", [names[0]]);
  assert.equal(cardCount.rows[0].total, 25);
  assert.equal(chosen.user.deck.cards.length, 25);
  assert.equal((await post("/api/starter", { faction: "spirit" }, b.cookie)).status, 200);
  const bUser = (await (await fetch(origin + "/api/session", { headers: { cookie: b.cookie } })).json()).user;
  assert.deepEqual((await (await fetch(origin + "/api/session", { headers: { cookie: a.cookie } })).json()).user.deck, chosen.user.deck);

  const wsA = await connect(wsUrl, origin, a.cookie);
  const wsB = await connect(wsUrl, origin, b.cookie);
  sockets.push(wsA, wsB);
  const nextA = messageQueue(wsA);
  const nextB = messageQueue(wsB);
  wsA.send(JSON.stringify({ type: "create" }));
  const joined = await nextA("joined");
  wsB.send(JSON.stringify({ type: "join", code: joined.code }));
  await nextB("joined");
  wsA.send(JSON.stringify({ type: "setup", setup: { faction: chosen.user.deck.faction, character: "worm", deck: chosen.user.deck.cards } }));
  assert.match((await nextA("error")).message, /Wizard not owned/);
  const badDeck = chosen.user.deck.cards.slice();
  badDeck[0] = badDeck[1];
  badDeck[1] = badDeck[2];
  wsA.send(JSON.stringify({ type: "setup", setup: { faction: chosen.user.deck.faction, character: "gourd", deck: badDeck } }));
  assert.match((await nextA("error")).message, /do not own/);
  wsA.send(JSON.stringify({ type: "setup", setup: { faction: chosen.user.deck.faction, character: "gourd", deck: chosen.user.deck.cards } }));
  wsB.send(JSON.stringify({ type: "setup", setup: { faction: bUser.deck.faction, character: "gourd", deck: bUser.deck.cards } }));
  await nextA("state");
  wsA.close();
  await once(wsA, "close");
  const attacker = await connect(wsUrl, origin, b.cookie);
  sockets.push(attacker);
  const nextAttacker = messageQueue(attacker);
  attacker.send(JSON.stringify({ type: "rejoin", code: joined.code, token: joined.token }));
  assert.equal((await nextAttacker("error")).code, "rejoin-failed");
  const reconnected = await connect(wsUrl, origin, a.cookie);
  sockets.push(reconnected);
  const nextReconnected = messageQueue(reconnected);
  reconnected.send(JSON.stringify({ type: "rejoin", code: joined.code, token: joined.token }));
  assert.equal((await nextReconnected("joined")).rejoined, true);
  const close = once(reconnected, "close");
  assert.equal((await post("/api/logout", {}, a.cookie)).status, 200);
  await close;
  assert.equal(await deniedUpgrade(a.cookie), 401);
});
