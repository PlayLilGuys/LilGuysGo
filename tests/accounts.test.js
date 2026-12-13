"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const http = require("node:http");
const crypto = require("node:crypto");
const { loadDefinition } = require("../server/game-room.js");
const { AccountStore, validateCredentials, hashPassword, verifyPassword, starterDeck, assertOwnership } = require("../server/accounts.js");
const { createAccountHandler, sameOrigin, tokenFromRequest, cookie, publicOrigin } = require("../server/account-http.js");
const { createProxyPolicy } = require("../server/proxy.js");
const CardGame = require("../game-engine.js");
const definition = loadDefinition();

test("password validation and salted scrypt hashes", async () => {
  for (const username of ["ab", "bad-name", "x".repeat(25), "ééé"]) {
    assert.throws(() => validateCredentials(username, "password123"), /Username/);
  }
  assert.throws(() => validateCredentials("valid", "12345"), /Password/);
  assert.throws(() => validateCredentials("valid", "x".repeat(129)), /Password/);
  validateCredentials("User_123", "password");
  const first = await hashPassword("password123");
  const second = await hashPassword("password123");
  assert.notEqual(first, second);
  assert.equal(await verifyPassword("password123", first), true);
  assert.equal(await verifyPassword("incorrect", first), false);
  assert.equal(await verifyPassword("password123", "invalid"), false);
});

test("balanced starter decks are legal, 25 cards, and avoid known outliers", () => {
  const excluded = new Set(["monster-cctv-018", "monster-cctv-039", "monster-cctv-023", "monster-cctv-022", "spell-double"]);
  for (const faction of definition.factions) {
    const deck = starterDeck(definition, faction.id);
    assert.equal(deck.length, 25);
    assert.deepEqual(CardGame.validateDeckList(definition, faction.id, deck, "gourd"), []);
    assert.ok(deck.every((id) => !excluded.has(id)));
    assert.ok(deck.every((id) => !definition.cards.find((card) => card.id === id).evo));
  }
  assert.throws(() => starterDeck(definition, "__proto__"), /Unknown/);
});

test("ownership counts and wizard IDs are enforced, including inherited keys", () => {
  const user = { collection: { cards: { first: 2, second: 1 }, wizards: ["gourd"] } };
  assert.doesNotThrow(() => assertOwnership(user, { character: "gourd", deck: ["first", "first", "second"] }));
  assert.throws(() => assertOwnership(user, { character: "gourd", deck: ["first", "first", "first"] }), /do not own/);
  assert.throws(() => assertOwnership(user, { character: "gourd", deck: ["constructor"] }), /do not own/);
  assert.throws(() => assertOwnership(user, { character: "worm", deck: [] }), /Wizard not owned/);
});

test("origins and secure cookies use the externally visible scheme", () => {
  const proxy = createProxyPolicy({ TRUST_PROXY_CIDRS: "10.0.0.0/8", TRUST_PROXY_HOPS: "1" });
  const req = { socket: { remoteAddress: "10.1.1.1" }, headers: { host: "game.example", origin: "https://game.example", "x-forwarded-proto": "http, https" } };
  assert.equal(sameOrigin(req), false);
  assert.equal(sameOrigin(req, proxy), true);
  assert.match(cookie(req, "token", 10, proxy), /HttpOnly; SameSite=Lax; Max-Age=10; Secure/);
  req.socket.remoteAddress = "192.0.2.1";
  assert.equal(sameOrigin(req, proxy), false);
  assert.doesNotMatch(cookie(req, "token", 10, proxy), /Secure/);
  req.socket.remoteAddress = "10.1.1.1";
  req.headers.origin = "https://evil.example";
  assert.equal(sameOrigin(req, proxy), false);
  delete req.headers.origin;
  assert.equal(sameOrigin(req, proxy), false);
  req.headers.cookie = "lilguys_session=a; lilguys_session=b";
  assert.equal(tokenFromRequest(req), null);
});

test("configured public origin supports HTTPS termination without trusting forwarded headers", () => {
  const proxy = { publicOrigin: publicOrigin({ RENDER_EXTERNAL_URL: "https://game.onrender.com" }) };
  const req = { socket: {}, headers: { host: "internal:8001", origin: "https://game.onrender.com" } };
  assert.equal(sameOrigin(req, proxy), true);
  assert.match(cookie(req, "token", 10, proxy), /; Secure$/);
  req.headers.origin = "https://other.example";
  assert.equal(sameOrigin(req, proxy), false);
  assert.equal(publicOrigin({ PUBLIC_ORIGIN: "https://custom.example/", RENDER_EXTERNAL_URL: "https://game.onrender.com" }), "https://custom.example");
  assert.throws(() => publicOrigin({ PUBLIC_ORIGIN: "https://game.example/path" }), /origin/);
});

test("proxy client IP resolution trusts only configured verified hops", () => {
  const warnings = [];
  const direct = createProxyPolicy({});
  const single = createProxyPolicy({ TRUST_PROXY_CIDRS: "10.0.0.0/8,2001:db8:1::/48", TRUST_PROXY_HOPS: "1" }, (warning) => warnings.push(warning));
  const double = createProxyPolicy({ TRUST_PROXY_CIDRS: "10.0.0.0/8", TRUST_PROXY_HOPS: "2" }, (warning) => warnings.push(warning));
  const req = { socket: { remoteAddress: "::ffff:10.1.2.3" }, headers: { "x-forwarded-for": "1.1.1.1, 203.0.113.5" } };
  assert.equal(direct.clientIp(req), "10.1.2.3");
  assert.equal(single.clientIp(req), "203.0.113.5");
  assert.equal(double.clientIp(req), "10.1.2.3");
  req.headers["x-forwarded-for"] = "1.1.1.1, 203.0.113.5, 10.2.3.4";
  assert.equal(double.clientIp(req), "203.0.113.5");
  req.headers["x-forwarded-for"] = "1.1.1.1, invalid";
  assert.equal(single.clientIp(req), "10.1.2.3");
  delete req.headers["x-forwarded-for"];
  assert.equal(single.clientIp(req), "10.1.2.3");
  req.socket.remoteAddress = "192.0.2.5";
  req.headers["x-forwarded-for"] = "203.0.113.5";
  assert.equal(single.clientIp(req), "192.0.2.5");
  req.socket.remoteAddress = "2001:db8:1::1";
  req.headers["x-forwarded-for"] = "2001:0db8:0002:0:0:0:0:1";
  assert.equal(single.clientIp(req), "2001:db8:2::1");
  assert.equal(warnings.length, 2);
  for (const env of [
    { TRUST_PROXY_HOPS: "1" }, { TRUST_PROXY_CIDRS: "10.0.0.0/8" },
    { TRUST_PROXY_CIDRS: "0.0.0.0/0", TRUST_PROXY_HOPS: "1" },
    { TRUST_PROXY_CIDRS: "invalid", TRUST_PROXY_HOPS: "1" },
    { TRUST_PROXY_CIDRS: "10.0.0.0/8", TRUST_PROXY_HOPS: "0" }
  ]) assert.throws(() => createProxyPolicy(env), /TRUST_PROXY/);
});

test("HTTP rate limits separate proxy clients and ignore forged XFF prefixes", async (t) => {
  const proxy = createProxyPolicy({ TRUST_PROXY_CIDRS: "127.0.0.1/32", TRUST_PROXY_HOPS: "1" });
  const store = { login: async () => ({ token: "token", user: { username: "test" } }) };
  const server = http.createServer(createAccountHandler(store, () => {}, proxy));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = (xff) => fetch(origin + "/api/login", {
    method: "POST", headers: { origin, "content-type": "application/json", "x-forwarded-for": xff }, body: "{}"
  });
  for (let i = 0; i < 20; i += 1) {
    assert.equal((await post(`${i}.1.1.1, 203.0.113.1`)).status, 200);
  }
  assert.equal((await post("99.1.1.1, 203.0.113.1")).status, 429);
  assert.equal((await post("203.0.113.2")).status, 200);
});

test("HTTP API checks origin, content type, sessions, and logout", async (t) => {
  let token = null;
  const store = {
    session: async (value) => value === token && token ? { username: "test" } : null,
    register: async () => ({ token: token = "newtoken", user: { username: "test" } }),
    logout: async () => { token = null; }
  };
  const server = http.createServer(createAccountHandler(store));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = (path, headers = {}, body = "{}") => fetch(origin + path, { method: "POST", headers, body });
  assert.deepEqual(await (await fetch(origin + "/api/session")).json(), { user: null });
  assert.equal((await post("/api/register", { origin: "https://evil.example", "content-type": "application/json" })).status, 403);
  assert.equal((await post("/api/register", { origin })).status, 415);
  const registered = await post("/api/register", { origin, "content-type": "application/json" });
  assert.equal(registered.status, 200);
  const sessionCookie = registered.headers.get("set-cookie").split(";")[0];
  assert.match(registered.headers.get("set-cookie"), /HttpOnly; SameSite=Lax/);
  assert.equal((await (await fetch(origin + "/api/session", { headers: { cookie: sessionCookie } })).json()).user.username, "test");
  const logout = await post("/api/logout", { origin, cookie: sessionCookie });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
  assert.deepEqual(await (await fetch(origin + "/api/session", { headers: { cookie: sessionCookie } })).json(), { user: null });
});

test("database configuration never silently falls back", () => {
  assert.throws(() => new AccountStore("", definition), /DATABASE_URL is required/);
});

test("socket authorization requires a valid, onboarded session", async () => {
  const store = Object.create(AccountStore.prototype);
  const token = crypto.randomBytes(32).toString("base64url");
  let account = null;
  const db = { query: async (sql, params) => {
    assert.match(sql, /expires_at > NOW\(\)/);
    assert.equal(params[0], crypto.createHash("sha256").update(token).digest("hex"));
    return { rows: account ? [account] : [] };
  } };
  store.transaction = (fn) => fn(db);
  store.userView = async () => ({ collection: { cards: {}, wizards: [] } });
  await assert.rejects(store.withAuthorizedSession("invalid", () => {}), { status: 401 });
  await assert.rejects(store.withAuthorizedSession(token, () => {}), { status: 401 });
  account = { id: "42", starter_completed: false };
  await assert.rejects(store.withAuthorizedSession(token, () => {}), { status: 403 });
  account.starter_completed = true;
  assert.equal(await store.withAuthorizedSession(token, (identity) => identity.id), "42");
});
