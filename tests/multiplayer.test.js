"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { Room, loadDefinition } = require("../server/game-room.js");
const CardGame = require("../game-engine.js");

const definition = loadDefinition();

function startedRoom() {
  const room = new Room("TEST1", definition);
  room.addPlayer({ token: "a" });
  room.addPlayer({ token: "b" });
  definition.factions.slice(0, 2).forEach((faction, seat) => {
    const deck = faction.deck.flatMap((entry) => Array(entry.count).fill(entry.card));
    room.submitSetup(seat, { faction: faction.id, character: definition.characters[seat].id, deck });
  });
  return room;
}

test("a third player cannot take a seat in a full room", () => {
  const room = new Room("FULL1", definition);
  assert.equal(room.addPlayer({ token: "a" }), 0);
  assert.equal(room.addPlayer({ token: "b" }), 1);
  assert.equal(room.addPlayer({ token: "c" }), -1);
});

test("deck building is refused until both players are in the room", () => {
  const room = new Room("LONE1", definition);
  room.addPlayer({ token: "a" });
  assert.throws(() => room.submitSetup(0, { faction: "x", character: "y", deck: [] }), /opponent to join/);
});

test("snapshots hide the opponent's hand and the deck order", () => {
  const room = startedRoom();
  const view = room.snapshot(0);
  assert.ok(view.players[0].hand.every(Boolean));
  assert.ok(view.players[1].hand.every((card) => card === null));
  assert.ok(view.players[1].deck.every((card) => card === null));
  assert.equal(view.players[1].hand.length, room.state.players[1].hand.length);
  assert.deepEqual(view.players[0].deck, room.state.players[0].deck.slice().sort());
  assert.equal(view.definition, undefined);
});

test("the turn roll stays hidden until the active player rolls", () => {
  const room = startedRoom();
  const seat = room.state.currentPlayer;
  const hidden = room.snapshot(1 - seat);
  assert.equal(hidden.players[seat].roll, 0);
  assert.equal(hidden.players[seat].magic, 0);
  assert.ok(!hidden.log.some((line) => / rolls \d/.test(line)));
  room.applyAction(seat, "roll");
  const shown = room.snapshot(1 - seat);
  assert.equal(shown.players[seat].roll, room.state.players[seat].roll);
});

test("clients can only act on their own turn and seat", () => {
  const room = startedRoom();
  const seat = room.state.currentPlayer;
  assert.throws(() => room.applyAction(1 - seat, "roll"), /not your turn/);
  assert.throws(() => room.applyAction(seat, "endTurn"), /Roll the die first/);
  room.applyAction(seat, "roll");
  assert.throws(() => room.applyAction(seat, "playCard", [1 - seat, 0, 0]), /Invalid action/);
  assert.throws(() => room.applyAction(seat, "createMatch", [seat]), /Unknown action/);
});

test("ending the turn passes play and re-hides the next roll", () => {
  const room = startedRoom();
  const seat = room.state.currentPlayer;
  room.applyAction(seat, "roll");
  room.applyAction(seat, "endTurn");
  assert.equal(room.state.currentPlayer, 1 - seat);
  assert.equal(room.revealed, false);
  assert.equal(CardGame.canDrawTurnCard(room.state, 1 - seat), true);
});

test("leaving mid-match forfeits to the opponent", () => {
  const room = startedRoom();
  room.forfeit(0);
  assert.equal(room.state.gameOver, true);
  assert.equal(room.state.winner, 1);
});
