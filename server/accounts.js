"use strict";

const crypto = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");
const { Pool } = require("pg");
const CardGame = require("../game-engine.js");

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 30;
const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60;
const COOKIE_NAME = "lilguys_session";
const STARTER_MONSTERS = {
  aquatic: ["001", "005", "008", "011", "012", "014", "017", "031", "037", "043", "045", "050", "053", "056", "058", "062", "063"],
  forest: ["002", "003", "004", "007", "013", "020", "025", "028", "029", "030", "041", "047", "048", "051", "057", "065", "072"],
  spirit: ["006", "010", "015", "016", "027", "033", "036", "046", "054", "055", "064", "067", "068", "075", "079", "010", "067"]
};
const STARTER_NEUTRALS = ["building-castle", "building-headstone", "building-igloo", "building-box",
  "spell-archery", "spell-sprout", "spell-bruised", "spell-abduction"];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${key.toString("hex")}`;
}

async function verifyPassword(password, encoded) {
  const parts = encoded.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt" || !/^[a-f0-9]{32}$/.test(parts[1]) ||
      !/^[a-f0-9]{128}$/.test(parts[2])) return false;
  const actual = await scrypt(password, parts[1], 64);
  return crypto.timingSafeEqual(actual, Buffer.from(parts[2], "hex"));
}

function validateCredentials(username, password) {
  if (typeof username !== "string" || !/^[A-Za-z0-9_]{3,24}$/.test(username)) {
    throw new HttpError(400, "Username must be 3-24 letters, numbers, or underscores.");
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    throw new HttpError(400, "Password must be 8-128 characters.");
  }
}

function starterDeck(definition, factionId) {
  if (typeof factionId !== "string" || !Object.hasOwn(STARTER_MONSTERS, factionId) ||
      !definition.factions.some((item) => item.id === factionId)) {
    throw new HttpError(400, "Unknown starter faction.");
  }
  const cards = STARTER_MONSTERS[factionId].map((id) => `monster-cctv-${id}`).concat(STARTER_NEUTRALS);
  const errors = CardGame.validateDeckList(definition, factionId, cards, "gourd");
  if (cards.length !== 25 || errors.length) throw new Error("Invalid configured starter deck.");
  return cards;
}

function assertOwnership(user, setup) {
  if (!setup || !Array.isArray(setup.deck) || typeof setup.character !== "string") {
    throw new HttpError(400, "Invalid deck submission.");
  }
  if (!user.collection.wizards.includes(setup.character)) {
    throw new HttpError(403, "Wizard not owned.");
  }
  const counts = Object.create(null);
  for (const id of setup.deck) {
    if (typeof id !== "string") throw new HttpError(400, "Invalid deck submission.");
    counts[id] = (counts[id] || 0) + 1;
    const owned = Object.hasOwn(user.collection.cards, id) ? user.collection.cards[id] : 0;
    if (counts[id] > owned) {
      throw new HttpError(403, "Deck contains cards you do not own.");
    }
  }
}

class AccountStore {
  constructor(databaseUrl, definition) {
    if (!databaseUrl) throw new Error("DATABASE_URL is required; no ephemeral account storage is supported.");
    this.pool = new Pool({ connectionString: databaseUrl });
    this.definition = definition;
    this.rarities = new Map(definition.cards.map((card) => [card.id, card.rarity || null]));
    for (const file of ["monster-cards-batch-001.json", "monster-cards-batch-002.json", "building-cards.json", "spell-cards.json"]) {
      const batch = JSON.parse(readFileSync(path.join(__dirname, "..", "data", file), "utf8"));
      for (const card of batch.cards) this.rarities.set(card.catalogId || card.id, card.rarity || null);
    }
  }

  async init() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS accounts (
        id BIGSERIAL PRIMARY KEY, username VARCHAR(24) NOT NULL,
        password_hash TEXT NOT NULL, is_dev BOOLEAN NOT NULL DEFAULT FALSE,
        starter_completed BOOLEAN NOT NULL DEFAULT FALSE, starter_deck JSONB
      );
      CREATE UNIQUE INDEX IF NOT EXISTS accounts_username_ci ON accounts (lower(username));
      CREATE TABLE IF NOT EXISTS account_sessions (
        token_hash CHAR(64) PRIMARY KEY, account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        expires_at TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX IF NOT EXISTS account_sessions_expiry ON account_sessions (expires_at);
      CREATE TABLE IF NOT EXISTS account_cards (
        account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        card_id TEXT NOT NULL, rarity TEXT, count INTEGER NOT NULL CHECK (count > 0)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS account_cards_variant ON account_cards (account_id, card_id, COALESCE(rarity, ''));
      CREATE TABLE IF NOT EXISTS account_wizards (
        account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        wizard_id TEXT NOT NULL, PRIMARY KEY (account_id, wizard_id)
      );
    `);
    // These explicitly requested dev accounts have publicly known credentials.
    for (const username of ["woah", "isa"]) {
      const passwordHash = await hashPassword("12345");
      await this.pool.query(
        "INSERT INTO accounts (username, password_hash, is_dev) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING",
        [username, passwordHash]
      );
    }
  }

  async transaction(fn) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async createSession(db, id) {
    await db.query(`DELETE FROM account_sessions WHERE token_hash IN (
      SELECT token_hash FROM account_sessions WHERE expires_at <= NOW()
      ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
    )`);
    const token = crypto.randomBytes(32).toString("base64url");
    await db.query("INSERT INTO account_sessions (token_hash, account_id, expires_at) VALUES ($1, $2, NOW() + $3 * INTERVAL '1 second')",
      [hashToken(token), id, SESSION_SECONDS]);
    return token;
  }

  async register(username, password) {
    validateCredentials(username, password);
    const passwordHash = await hashPassword(password);
    return this.transaction(async (db) => {
      let account;
      try {
        account = (await db.query("INSERT INTO accounts (username, password_hash) VALUES ($1, $2) RETURNING *",
          [username, passwordHash])).rows[0];
      } catch (error) {
        if (error.code === "23505") throw new HttpError(409, "Username is already taken.");
        throw error;
      }
      await db.query("INSERT INTO account_wizards (account_id, wizard_id) VALUES ($1, 'banana'), ($1, 'gourd')", [account.id]);
      const token = await this.createSession(db, account.id);
      return { token, user: await this.userView(db, account) };
    });
  }

  async login(username, password) {
    if (typeof username !== "string" || !/^[A-Za-z0-9_]{3,24}$/.test(username) ||
        typeof password !== "string" || password.length > 128) {
      throw new HttpError(401, "Invalid username or password.");
    }
    return this.transaction(async (db) => {
      const account = (await db.query("SELECT * FROM accounts WHERE lower(username) = lower($1)", [username])).rows[0];
      if (!account || !await verifyPassword(password, account.password_hash)) {
        throw new HttpError(401, "Invalid username or password.");
      }
      const token = await this.createSession(db, account.id);
      return { token, user: await this.userView(db, account) };
    });
  }

  async accountForToken(db, token, lock = "") {
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const result = await db.query(`SELECT a.*, s.expires_at AS session_expires_at FROM account_sessions s JOIN accounts a ON a.id = s.account_id
      WHERE s.token_hash = $1 AND s.expires_at > NOW()${lock === "session" ? " FOR SHARE OF s" : lock ? " FOR SHARE OF s, a" : ""}`, [hashToken(token)]);
    return result.rows[0] || null;
  }

  async userView(db, account) {
    const cards = {};
    let wizards;
    let variants = [];
    if (account.is_dev) {
      for (const card of this.definition.cards) {
        cards[card.id] = this.definition.rules.deckSize;
        const rarity = this.rarities.get(card.id);
        if (rarity) variants.push({ id: card.id, rarity, count: cards[card.id] });
      }
      wizards = this.definition.characters.map((character) => character.id);
    } else {
      const cardRows = await db.query("SELECT card_id, rarity, count FROM account_cards WHERE account_id = $1", [account.id]);
      for (const row of cardRows.rows) {
        cards[row.card_id] = (cards[row.card_id] || 0) + row.count;
        if (row.rarity) variants.push({ id: row.card_id, rarity: row.rarity, count: row.count });
      }
      wizards = (await db.query("SELECT wizard_id FROM account_wizards WHERE account_id = $1 ORDER BY wizard_id", [account.id])).rows.map((row) => row.wizard_id);
    }
    const collection = { cards, wizards };
    if (variants.length) collection.variants = variants;
    return { username: account.username, isDev: account.is_dev, starterCompleted: account.starter_completed,
      collection, deck: account.starter_deck };
  }

  async session(token) {
    const account = await this.accountForToken(this.pool, token);
    return account ? this.userView(this.pool, account) : null;
  }

  async logout(token) {
    if (typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token)) {
      await this.pool.query("DELETE FROM account_sessions WHERE token_hash = $1", [hashToken(token)]);
    }
  }

  async chooseStarter(token, faction) {
    const cards = starterDeck(this.definition, faction);
    return this.transaction(async (db) => {
      const account = await this.accountForToken(db, token, "session");
      if (!account) throw new HttpError(401, "Authentication required.");
      // Serializes concurrent selections and leaves the first choice immutable.
      const current = (await db.query("SELECT * FROM accounts WHERE id = $1 FOR UPDATE", [account.id])).rows[0];
      if (current.starter_completed) throw new HttpError(409, "Starter already selected.");
      for (const id of cards) {
        await db.query(`INSERT INTO account_cards (account_id, card_id, rarity, count) VALUES ($1, $2, $3, 1)
          ON CONFLICT (account_id, card_id, (COALESCE(rarity, ''))) DO UPDATE SET count = account_cards.count + 1`,
        [current.id, id, this.rarities.get(id) || null]);
      }
      const deck = { faction, cards };
      const updated = (await db.query("UPDATE accounts SET starter_completed = TRUE, starter_deck = $2 WHERE id = $1 RETURNING *",
        [current.id, JSON.stringify(deck)])).rows[0];
      return this.userView(db, updated);
    });
  }

  async withAuthorizedSession(token, callback) {
    return this.transaction(async (db) => {
      const account = await this.accountForToken(db, token, true);
      if (!account) throw new HttpError(401, "Authentication required.");
      if (!account.starter_completed) throw new HttpError(403, "Choose a starter first.");
      const user = await this.userView(db, account);
      return callback({ id: account.id, user, expiresAt: account.session_expires_at });
    });
  }

  close() {
    return this.pool.end();
  }
}

module.exports = { AccountStore, HttpError, COOKIE_NAME, SESSION_SECONDS, hashPassword, verifyPassword,
  validateCredentials, starterDeck, assertOwnership };
