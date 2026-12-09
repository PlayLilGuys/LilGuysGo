"use strict";

const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const CardGame = require("../game-engine.js");
const CardCatalog = require("../card-catalog.js");

const ROOT = join(__dirname, "..");
const readJson = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));

function loadDefinition() {
  return CardCatalog.mergeDefinition(
    readJson("cards.json"),
    [readJson("data/monster-cards-batch-001.json"), readJson("data/monster-cards-batch-002.json")],
    readJson("data/building-cards.json"),
    readJson("data/spell-cards.json")
  );
}

// Engine actions a client may request. Each takes the acting seat as its first argument.
const SEAT_ACTIONS = new Set(["playCard", "activateSmack", "useBuildingAction", "drawTurnCard"]);

function isPlainJson(value, depth) {
  if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
    return true;
  }
  if (depth > 4) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.length <= 40 && value.every((item) => isPlainJson(item, depth + 1));
  }
  if (typeof value === "object") {
    return Object.keys(value).length <= 40 &&
      Object.values(value).every((item) => isPlainJson(item, depth + 1));
  }
  return false;
}

// The view of the match one seat may see: the opponent's hand and both deck
// orders are never included, and the turn roll stays hidden until it is rolled.
function redactState(state, revealed, seat) {
  const players = state.players.map((player, index) => {
    const copy = JSON.parse(JSON.stringify(player));
    copy.hand = index === seat ? player.hand.slice() : player.hand.map(() => null);
    copy.deck = index === seat ? player.deck.slice().sort() : player.deck.map(() => null);
    if (index === state.currentPlayer && !revealed) {
      copy.roll = 0;
      copy.magic = 0;
    }
    return copy;
  });
  const log = revealed ? state.log : state.log.filter((line) => !/ rolls \d/.test(line));
  return {
    players,
    currentPlayer: state.currentPlayer,
    turnNumber: state.turnNumber,
    gameOver: state.gameOver,
    winner: state.winner,
    endReason: state.endReason,
    log,
    revealed: Boolean(revealed),
    seat
  };
}

class Room {
  constructor(code, definition) {
    this.code = code;
    this.definition = definition;
    this.seats = [null, null];
    this.state = null;
    this.revealed = false;
  }

  playerCount() {
    return this.seats.filter(Boolean).length;
  }

  addPlayer(client) {
    const seat = this.seats.findIndex((entry) => entry === null);
    if (seat < 0) {
      return -1;
    }
    this.seats[seat] = { client, token: client.token, ready: null, connected: true };
    return seat;
  }

  resetSetup() {
    this.state = null;
    this.revealed = false;
    this.seats.forEach((entry) => {
      if (entry) {
        entry.ready = null;
      }
    });
  }

  // Caller must forfeit an unfinished match first so the other seat sees the result.
  removePlayer(seat) {
    this.seats[seat] = null;
    this.resetSetup();
  }

  submitSetup(seat, setup) {
    if (this.state && !this.state.gameOver) {
      throw new Error("The match has already started.");
    }
    if (this.playerCount() < 2) {
      throw new Error("Wait for your opponent to join before building a deck.");
    }
    if (!setup || typeof setup.faction !== "string" || typeof setup.character !== "string" ||
        !Array.isArray(setup.deck) || !setup.deck.every((id) => typeof id === "string")) {
      throw new Error("Invalid deck submission.");
    }
    const errors = CardGame.validateDeckList(this.definition, setup.faction, setup.deck, setup.character);
    if (errors.length) {
      throw new Error(errors.join(" "));
    }
    if (this.state) {
      this.resetSetup();
    }
    this.seats[seat].ready = {
      faction: setup.faction,
      character: setup.character,
      deck: setup.deck.slice()
    };
    if (this.seats.every((entry) => entry && entry.ready)) {
      this.startMatch();
      return true;
    }
    return false;
  }

  startMatch() {
    const ready = this.seats.map((entry) => entry.ready);
    this.state = CardGame.createMatch(this.definition, {
      factions: ready.map((entry) => entry.faction),
      characters: ready.map((entry) => entry.character),
      decks: ready.map((entry) => entry.deck)
    });
    this.revealed = false;
  }

  applyAction(seat, name, args) {
    const state = this.state;
    if (!state) {
      throw new Error("No match is running.");
    }
    if (state.gameOver) {
      throw new Error("The match is over.");
    }
    if (state.currentPlayer !== seat) {
      throw new Error("It is not your turn.");
    }
    if (name === "roll") {
      if (this.revealed) {
        throw new Error("You already rolled this turn.");
      }
      this.revealed = true;
      return;
    }
    if (!this.revealed) {
      throw new Error("Roll the die first.");
    }
    if (name === "endTurn") {
      CardGame.endTurn(state);
      this.revealed = false;
      return;
    }
    if (!SEAT_ACTIONS.has(name)) {
      throw new Error("Unknown action.");
    }
    if (!Array.isArray(args) || !isPlainJson(args, 0) || args[0] !== seat) {
      throw new Error("Invalid action arguments.");
    }
    CardGame[name](state, ...args);
  }

  forfeit(seat) {
    const state = this.state;
    if (!state || state.gameOver) {
      return;
    }
    state.gameOver = true;
    state.winner = 1 - seat;
    state.endReason = `${state.players[seat].name} left the match.`;
    state.log.push(state.endReason);
  }

  snapshot(seat) {
    return this.state ? redactState(this.state, this.revealed, seat) : null;
  }
}

module.exports = { Room, loadDefinition, redactState };
