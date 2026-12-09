"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const CardGame = require("../game-engine.js");
const CardCatalog = require("../card-catalog.js");

const baseDefinition = JSON.parse(readFileSync(join(__dirname, "..", "cards.json"), "utf8"));
const productionDefinition = CardCatalog.mergeDefinition(baseDefinition, [
  JSON.parse(readFileSync(join(__dirname, "..", "data", "monster-cards-batch-001.json"), "utf8")),
  JSON.parse(readFileSync(join(__dirname, "..", "data", "monster-cards-batch-002.json"), "utf8"))
], JSON.parse(readFileSync(join(__dirname, "..", "data", "building-cards.json"), "utf8")),
  JSON.parse(readFileSync(join(__dirname, "..", "data", "spell-cards.json"), "utf8"))
);
const testOnlyCards = [
  {
    id: "cw_coalrunner",
    name: "Fixture monster",
    faction: "spirit",
    type: "monster",
    cost: 1,
    attack: 2,
    health: 3,
    luck: 0,
    description: "Test-only temporary attack Smack.",
    smack: { cost: 1, effect: { type: "buffSelfAttack", amount: 2, duration: "turn" } }
  },
  {
    id: "cw_ashguard",
    name: "Fixture monster",
    faction: "spirit",
    type: "monster",
    cost: 2,
    attack: 2,
    health: 6,
    luck: 0,
    description: "Test-only healing Smack.",
    smack: { cost: 2, effect: { type: "healSelf", amount: 3 } }
  },
  {
    id: "cw_slagbrute",
    name: "Fixture monster",
    faction: "spirit",
    type: "monster",
    cost: 3,
    attack: 3,
    health: 5,
    luck: 0,
    description: "Test-only entry effect.",
    onPlay: { type: "buffSelfAttack", amount: 2 }
  },
  {
    id: "cw_hearthhall",
    name: "Fixture building",
    faction: "spirit",
    type: "building",
    cost: 3,
    description: "Test-only health aura.",
    aura: { attack: 0, health: 2 },
    smack: { cost: 2, effect: { type: "healLane", amount: 3 } }
  },
  {
    id: "mv_mossling",
    name: "Fixture monster",
    faction: "forest",
    type: "monster",
    cost: 1,
    attack: 1,
    health: 5,
    luck: 0,
    description: "Test-only healing Smack.",
    smack: { cost: 1, effect: { type: "healSelf", amount: 2 } }
  },
  {
    id: "mv_thornwarden",
    name: "Fixture monster",
    faction: "forest",
    type: "monster",
    cost: 2,
    attack: 3,
    health: 4,
    luck: 0,
    description: "Test-only monster.",
    smack: null
  },
  {
    id: "mv_mosslight",
    name: "Fixture building",
    faction: "forest",
    type: "building",
    cost: 2,
    description: "Test-only health aura.",
    aura: { attack: 0, health: 2 },
    smack: { cost: 1, effect: { type: "healLane", amount: 3 } }
  },
  {
    id: "bb_shoalrunner",
    name: "Fixture monster",
    faction: "aquatic",
    type: "monster",
    cost: 1,
    attack: 2,
    health: 3,
    luck: 0,
    description: "Test-only attack Smack.",
    smack: { cost: 1, effect: { type: "buffSelfAttack", amount: 1, duration: "turn" } }
  }
];
const testOnlyCharacters = [
  {
    id: "mara",
    name: "Test wizard",
    passive: { type: "bonusMagicOnRoll", amount: 1 },
    description: "Test-only magic passive."
  },
  {
    id: "ivo",
    name: "Test wizard",
    passive: { type: "startHeal", amount: 1 },
    description: "Test-only healing passive."
  },
  {
    id: "neri",
    name: "Test wizard",
    passive: { type: "firstSmackDiscount", amount: 1 },
    description: "Test-only Smack discount."
  },
  {
    id: "test-neutral",
    name: "Test wizard",
    passive: { type: "none" },
    description: "Test-only neutral passive."
  }
];
const definition = {
  ...productionDefinition,
  characters: [...productionDefinition.characters, ...testOnlyCharacters],
  cards: [...productionDefinition.cards, ...testOnlyCards]
};
const fixedRandom = () => 0.5;

function createTestMatch(factions, options) {
  return CardGame.createMatch(definition, {
    factions: factions || ["spirit", "forest"],
    characters: ["mara", "mara"],
    random: fixedRandom,
    roll: 4,
    ...options
  });
}

function makeMonster(cardId, attack, health) {
  return {
    cardId,
    name: cardId,
    attack,
    temporaryAttack: 0,
    health,
    luck: 0,
    luckBonus: 0,
    dynamicAttack: 0,
    smack: null,
    smackUsed: false
  };
}

function putBuilding(state, playerIndex, laneIndex, cardId) {
  const definitionCard = definition.cards.find((card) => card.id === cardId);
  state.players[playerIndex].board[laneIndex].building = {
    cardId,
    name: definitionCard.name,
    aura: { attack: 0, health: 0 },
    effects: definitionCard.effects,
    usedThisTurn: false
  };
}

function castSpell(state, cardId, target) {
  const playerIndex = state.currentPlayer;
  const player = state.players[playerIndex];
  player.hand.push(cardId);
  player.magic = Math.max(player.magic, 20);
  return CardGame.playCard(state, playerIndex, player.hand.length - 1, null, target || {});
}

function makeDeck(factionId) {
  const pool = productionDefinition.cards.filter((card) =>
    card.faction === factionId || card.faction === "any"
  );
  const cards = [];
  const copyLimit = pool.length < definition.rules.deckSize
    ? definition.rules.deckSize
    : definition.rules.maxCopies;
  for (const card of pool) {
    for (let count = 0; count < copyLimit && cards.length < definition.rules.deckSize; count += 1) {
      cards.push(card.id);
    }
    if (cards.length === definition.rules.deckSize) {
      break;
    }
  }
  return cards;
}

test("production wizard choices contain only the supplied wizard cards", () => {
  assert.deepEqual(
    productionDefinition.characters.map((character) => character.id),
    ["gourd", "worm", "wizard", "banana", "dunce", "duck", "trucker"]
  );
});

test("the three supplied factions have legal decks from real card catalogs", () => {
  assert.deepEqual(baseDefinition.cards, []);
  const factions = definition.factions.filter((faction) => faction.deck.length > 0);
  assert.equal(factions.length, 3);
  assert.deepEqual(factions.map((faction) => faction.name), ["Aquatic", "Forest", "Spirit"]);
  for (const faction of factions) {
    assert.deepEqual(CardGame.validateDeck(definition, faction.id), []);
    assert.equal(
      faction.deck.reduce((total, entry) => total + entry.count, 0),
      25
    );
    assert.ok(faction.deck.every((entry) => {
      const card = definition.cards.find((item) => item.id === entry.card);
      return card && (card.faction === faction.id || card.faction === "any") && entry.count <= 4;
    }));
    assert.ok(faction.deck.some((entry) => entry.card.startsWith("monster-cctv-")));
    assert.ok(faction.deck.some((entry) => entry.card.startsWith("building-")));
    assert.ok(faction.deck.some((entry) => entry.card.startsWith("spell-")));
  }
  for (const factionId of ["aquatic", "forest", "spirit"]) {
    assert.ok(definition.cards.some((card) => card.faction === factionId));
    assert.equal(
      definition.factions.find((faction) => faction.id === factionId).deck
        .reduce((total, entry) => total + entry.count, 0),
      25
    );
  }
  assert.equal(definition.cards.filter((card) => card.id.startsWith("monster-cctv-")).length, 84);
  assert.deepEqual(
    new Set(definition.cards.map((card) => card.type)),
    new Set(["monster", "building", "spell"])
  );
});

test("custom decks include universal cards and limit duplicates based on faction-pool size", () => {
  const spirit = definition.factions.find((faction) => faction.id === "spirit");
  const validDeck = spirit.deck.flatMap((entry) => Array(entry.count).fill(entry.card));
  assert.deepEqual(CardGame.validateDeckList(definition, "spirit", validDeck), []);

  const mixedFactionDeck = validDeck.slice();
  mixedFactionDeck[0] = "mv_mossling";
  assert.ok(CardGame.validateDeckList(definition, "spirit", mixedFactionDeck)
    .some((error) => error.includes("different faction")));

  const overLimitDeck = Array(definition.rules.deckSize).fill("cw_coalrunner");
  assert.ok(CardGame.validateDeckList(definition, "spirit", overLimitDeck)
    .some((error) => error.includes("copy limit")));

  const smallPoolDefinition = {
    ...definition,
    cards: [definition.cards.find((card) => card.id === "cw_coalrunner")]
  };
  assert.deepEqual(CardGame.validateDeckList(
    smallPoolDefinition,
    "spirit",
    Array(definition.rules.deckSize).fill("cw_coalrunner")
  ), []);

  const state = CardGame.createMatch(definition, {
    factions: ["spirit", "forest"],
    decks: [validDeck, definition.factions[1].deck.flatMap((entry) => Array(entry.count).fill(entry.card))],
    random: fixedRandom,
    roll: 4
  });
  assert.equal(state.players[0].deck.length + state.players[0].hand.length, 25);
  assert.throws(() => CardGame.createMatch(definition, {
    factions: ["spirit", "forest"],
    decks: [validDeck.slice(1), validDeck],
    random: fixedRandom,
    roll: 4
  }), /must have 25/);
});

test("Tackle Shop unlocks other-faction monsters in its lane and deck", () => {
  const deck = makeDeck("spirit");
  deck[0] = "building-tackle-shop";
  deck[1] = "mv_mossling";
  assert.deepEqual(CardGame.validateDeckList(definition, "spirit", deck), []);
  const state = CardGame.createMatch(definition, {
    factions: ["spirit", "forest"],
    decks: [deck, makeDeck("forest")],
    random: fixedRandom,
    roll: 6
  });
  const player = state.players[0];
  player.hand = ["building-tackle-shop", "mv_mossling"];
  player.magic = 6;
  assert.equal(CardGame.canPlayCard(state, 0, 1, 0), false);
  CardGame.playCard(state, 0, 0, 0);
  assert.equal(CardGame.canPlayCard(state, 0, 0, 0), true);
  CardGame.playCard(state, 0, 0, 0);
  assert.equal(player.board[0].monster.cardId, "mv_mossling");
});

test("the separate building catalog has every supplied building and marks luck effects deferred", () => {
  const buildingCards = definition.cards.filter((card) =>
    card.type === "building" && card.id.startsWith("building-")
  );
  assert.equal(buildingCards.length, 34);
  assert.ok(buildingCards.every((card) =>
    card.faction === "any" && card.art === `art/buildings/${card.id}.png`
  ));
  assert.equal(buildingCards.find((card) => card.id === "building-castle").cost, 1);
  assert.equal(buildingCards.find((card) => card.id === "building-toji").cost, 2);
  for (const card of buildingCards) {
    for (const effect of card.effects) {
      if (effect.type.toLowerCase().includes("luck") ||
          effect.type === "whiteTreeLuckTrigger" ||
          effect.type === "ignoreOpposingLaneLuck") {
        assert.equal(effect.implementationStatus, "deferred");
      }
    }
  }
});

test("the imported catalog preserves staggered image names and keeps Luck Smacks disabled", () => {
  const staggered = definition.cards.find((card) => card.printedId === "062");
  const luckCard = definition.cards.find((card) => card.printedId === "085");
  assert.match(staggered.art, /cctv%20\(63\)\.png$/);
  assert.equal(luckCard.faction, "any");
  assert.equal(luckCard.smack.effect, null);
  assert.equal(luckCard.luck, 2);
});

test("the separate spell catalog has all supplied universal spells and linked artwork", () => {
  const spells = definition.cards.filter((card) =>
    card.type === "spell" && card.id.startsWith("spell-")
  );
  assert.equal(spells.length, 36);
  assert.equal(new Set(spells.map((card) => card.id)).size, 36);
  assert.ok(spells.every((card) =>
    card.faction === "any" && card.art === `art/spells/${card.id}.png` &&
    Number.isInteger(card.cost) && card.effect
  ));
  assert.equal(spells.find((card) => card.id === "spell-coin-flip").cost, 0);
  assert.equal(spells.find((card) => card.id === "spell-double").cost, 5);
  assert.equal(CardGame.getCardTier(
    definition.cards.find((card) => card.id === "monster-cctv-018")
  ), 2);
});

test("wizard, building, and spell artwork paths resolve to PNG assets", () => {
  const imageCards = [
    ...baseDefinition.characters.filter((character) => character.art),
    ...definition.cards.filter((card) =>
      card.id.startsWith("building-") || card.id.startsWith("spell-")
    )
  ];
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  assert.equal(imageCards.length, 77);
  for (const card of imageCards) {
    const image = readFileSync(join(__dirname, "..", card.art));
    assert.deepEqual(image.subarray(0, pngSignature.length), pngSignature, card.art);
  }
});

test("Sprout, Bruised, Avatar, and Enhanced Limb update their intended monsters", () => {
  const state = createTestMatch();
  const player = state.players[0];
  player.board[0].monster = makeMonster("cw_coalrunner", 2, 3);
  player.board[1].monster = makeMonster("cw_ashguard", 2, 6);
  player.health = 14;

  castSpell(state, "spell-sprout");
  assert.equal(player.board[0].monster.health, 8);
  assert.equal(player.board[1].monster.health, 11);

  castSpell(state, "spell-bruised");
  assert.equal(player.board[0].monster.attack, 7);
  assert.equal(player.board[0].monster.health, 13);

  castSpell(state, "spell-avatar", { playerIndex: 0, laneIndex: 1 });
  castSpell(state, "spell-enhanced-limb", { playerIndex: 0, laneIndex: 0 });
  assert.equal(player.board[1].monster.attack, 12);
  assert.equal(player.board[1].monster.health, 21);
  assert.equal(player.board[0].monster.attack, 12);
});

test("Split halves an enemy monster's current stats, while Iron Maiden blocks lethal damage", () => {
  const state = createTestMatch();
  const attacker = state.players[0];
  const defender = state.players[1];
  attacker.board[0].monster = makeMonster("cw_coalrunner", 3, 5);
  defender.board[0].monster = makeMonster("mv_mossling", 5, 7);

  castSpell(state, "spell-split", { playerIndex: 1, laneIndex: 0 });
  assert.equal(defender.board[0].monster.attack, 2);
  assert.equal(defender.board[0].monster.health, 3);

  state.currentPlayer = 1;
  castSpell(state, "spell-iron-maiden", { playerIndex: 1, laneIndex: 0 });
  defender.board[0].monster.health = 2;
  attacker.board[0].monster.attack = 5;
  state.currentPlayer = 0;
  attacker.hasDrawnThisTurn = true;
  state.turnNumber = 2;
  CardGame.endTurn(state);
  assert.equal(defender.board[0].monster.health, 1);
});

test("Trapped bypasses Iron Maiden and returns a defeated monster through normal death hooks", () => {
  const state = createTestMatch();
  const player = state.players[0];
  const enemy = state.players[1];
  enemy.board[1].monster = makeMonster("mv_mossling", 1, 8);
  enemy.board[1].monster.cannotBeKilled = true;

  castSpell(state, "spell-trapped", { playerIndex: 1, laneIndex: 1 });

  assert.equal(enemy.board[1].monster, null);
  assert.ok(enemy.discard.includes("mv_mossling"));
  assert.equal(player.discard.at(-1), "spell-trapped");
});

test("Jailed skips the next attack and Double grants an extra turn when eligible", () => {
  const state = createTestMatch(undefined, { random: () => 0.25 });
  const enemy = state.players[1];
  enemy.board[0].monster = makeMonster("mv_mossling", 4, 5);

  castSpell(state, "spell-jailed");
  assert.equal(enemy.board[0].monster.skipAttackNextTurn, true);

  enemy.hasDrawnThisTurn = true;
  state.currentPlayer = 1;
  state.turnNumber = 2;
  const playerHealth = state.players[0].health;
  CardGame.endTurn(state);
  assert.equal(state.players[0].health, playerHealth);
  assert.equal(enemy.board[0].monster.skipAttackNextTurn, false);

  state.currentPlayer = 0;
  state.players[0].magic = 10;
  castSpell(state, "spell-double");
  state.players[0].hasDrawnThisTurn = true;
  CardGame.endTurn(state);
  assert.equal(state.currentPlayer, 0);
  assert.equal(state.players[0].extraTurnsPending, 0);
});

test("Coin Flip and Crystal Ball block the opponent's next spell", () => {
  const state = createTestMatch(undefined, { random: () => 0.25 });
  const first = state.players[0];
  const second = state.players[1];
  first.health = 20;

  castSpell(state, "spell-coin-flip");
  assert.deepEqual(first.spellBlock, { willBlock: true });

  state.currentPlayer = 1;
  second.magic = 10;
  castSpell(state, "spell-sardines");
  assert.equal(first.health, 20);
  assert.equal(first.spellBlock, null);

  state.currentPlayer = 0;
  castSpell(state, "spell-crystal-ball");
  state.currentPlayer = 1;
  second.magic = 10;
  castSpell(state, "spell-sardines");
  assert.equal(first.health, 20);
});

test("Sardines scales with the remaining hand and Fluoride Stare reduces next-turn magic", () => {
  const state = createTestMatch(undefined, {
    characters: ["test-neutral", "test-neutral"]
  });
  const player = state.players[0];
  const enemy = state.players[1];
  player.hand = ["cw_coalrunner", "cw_ashguard", "cw_slagbrute"];
  enemy.health = 20;

  castSpell(state, "spell-sardines");
  assert.equal(enemy.health, 17);
  castSpell(state, "spell-fluoride-stare");
  CardGame.beginTurn(state, 1, 4);
  assert.equal(enemy.magic, 2);
});

test("spell search, discard recovery, and Card? resolve chosen cards", () => {
  const state = createTestMatch();
  const player = state.players[0];
  const selectedTierTwoCard = definition.cards.find((card) =>
    card.type === "monster" && CardGame.getCardTier(card) >= 2
  );
  const selectedTierTwo = selectedTierTwoCard.id;
  player.deck = [selectedTierTwo, ...player.deck];
  const deckLength = player.deck.length;
  player.discard.push("cw_coalrunner");

  castSpell(state, "spell-tiered", { cardId: selectedTierTwo });
  assert.ok(player.hand.includes(selectedTierTwo));
  assert.equal(player.deck.length, deckLength - 1);

  const deckLengthBeforeRecovery = player.deck.length;
  castSpell(state, "spell-frog-eggs", { cardId: "cw_coalrunner" });
  assert.equal(player.deck.length, deckLengthBeforeRecovery + 1);
  assert.ok(!player.discard.includes("cw_coalrunner"));
  assert.ok(player.deck.includes("cw_coalrunner"));

  const handCards = player.hand.slice(0, 2);
  const health = player.health;
  castSpell(state, "spell-card-question", { discardCardIds: handCards });
  assert.equal(player.health, health + 10);
  assert.ok(handCards.every((id) => player.discard.includes(id)));
});

test("Sleep Paralysis, Disguise, and Spider Web alter opponent and character rules", () => {
  const state = createTestMatch();
  const player = state.players[0];
  const enemy = state.players[1];
  enemy.character = definition.characters.find((character) => character.id === "ivo");

  castSpell(state, "spell-disguise");
  CardGame.beginTurn(state, 0, 4);
  assert.equal(player.health, definition.rules.startingHealth + 1);

  castSpell(state, "spell-sleep-paralysis");
  const enemyHealth = enemy.health;
  CardGame.beginTurn(state, 1, 4);
  assert.equal(enemy.health, enemyHealth);
  state.currentPlayer = 0;
  castSpell(state, "spell-spider-web");
  const tierTwo = definition.cards.find((card) =>
    card.type === "monster" && CardGame.getCardTier(card) >= 2 &&
    card.faction === enemy.faction
  );
  if (tierTwo) {
    enemy.hand = [tierTwo.id];
    enemy.magic = 20;
    state.currentPlayer = 1;
    assert.equal(CardGame.canPlayCard(state, 1, 0, 0), false);
  }
});

test("Volcano, Snatched, and Two Guys in a Trench Coat apply their board effects", () => {
  const state = createTestMatch();
  const player = state.players[0];
  const enemy = state.players[1];
  player.board[0].monster = makeMonster("cw_coalrunner", 2, 3);
  player.board[1].monster = makeMonster("cw_ashguard", 1, 6);
  enemy.board[0].monster = makeMonster("mv_mossling", 2, 5);
  enemy.board[1].monster = makeMonster("mv_thornwarden", 4, 4);
  putBuilding(state, 1, 0, "building-castle");

  castSpell(state, "spell-snatched", {
    playerIndex: 1, laneIndex: 0, secondPlayerIndex: 1, secondLaneIndex: 1
  });
  assert.equal(enemy.board[0].monster.cardId, "mv_thornwarden");
  assert.equal(enemy.board[1].monster.cardId, "mv_mossling");

  castSpell(state, "spell-two-guys-in-a-trench-coat", {
    playerIndex: 0, laneIndex: 0, secondPlayerIndex: 0, secondLaneIndex: 1
  });
  assert.equal(player.board[0].monster, null);
  assert.equal(player.board[1].monster.attack, 3);
  assert.equal(player.board[1].monster.health, 9);

  castSpell(state, "spell-volcano");
  assert.equal(enemy.board[0].building, null);
  assert.ok(enemy.discard.includes("building-castle"));
});

test("Gravitational Pull occupies a lane, prevents stat buffs, and can be damaged", () => {
  const state = createTestMatch();
  const player = state.players[0];

  castSpell(state, "spell-gravitational-pull", { playerIndex: 0, laneIndex: 2 });
  const blocker = player.board[2].monster;
  assert.equal(blocker.occupiesLane, true);
  assert.equal(blocker.attack, 0);
  assert.equal(blocker.health, 10);
  assert.throws(() =>
    castSpell(state, "spell-enhanced-limb", { playerIndex: 0, laneIndex: 2 }),
  /valid target/);
});

test("Abduction swaps a friendly monster into an empty or occupied lane", () => {
  const state = createTestMatch();
  const player = state.players[0];
  player.board[0].monster = makeMonster("cw_coalrunner", 2, 3);
  player.board[2].monster = makeMonster("cw_ashguard", 2, 6);

  castSpell(state, "spell-abduction", {
    playerIndex: 0, laneIndex: 0, secondPlayerIndex: 0, secondLaneIndex: 2
  });

  assert.equal(player.board[0].monster.cardId, "cw_ashguard");
  assert.equal(player.board[2].monster.cardId, "cw_coalrunner");
});

test("Archery, Die Alien, and Breaking News update Luck, magic, and deck search", () => {
  const state = createTestMatch(undefined, { random: () => 0.25 });
  const player = state.players[0];
  const enemy = state.players[1];
  enemy.board[0].monster = makeMonster("mv_mossling", 1, 5);
  enemy.board[0].monster.luck = 4;
  castSpell(state, "spell-archery");
  assert.equal(enemy.board[0].monster.luck, 1);

  player.magicSpent = 2;
  castSpell(state, "spell-die-alien");
  assert.equal(player.roll, 2);
  assert.equal(player.magic, 1);

  const selected = player.deck[0];
  const selectedCount = player.deck.filter((cardId) => cardId === selected).length;
  castSpell(state, "spell-breaking-news", { cardId: selected });
  assert.ok(player.hand.includes(selected));
  assert.equal(player.deck.filter((cardId) => cardId === selected).length, selectedCount - 1);
});

test("Teru Teru Bōzu, Theft, Elation, and Sleight of Hand resolve", () => {
  const state = createTestMatch(undefined, { random: () => 0.25 });
  const player = state.players[0];
  const enemy = state.players[1];
  enemy.board[2].monster = makeMonster("mv_mossling", 1, 5);
  player.health = 7;

  castSpell(state, "spell-teru-teru-bozu", { playerIndex: 1, laneIndex: 2 });
  assert.equal(enemy.board[2].monster, null);
  assert.ok(enemy.hand.includes("mv_mossling"));

  const opponentHandSize = enemy.hand.length;
  castSpell(state, "spell-theft");
  assert.equal(enemy.hand.length, opponentHandSize - 1);
  assert.equal(enemy.discard.length, 1);

  castSpell(state, "spell-elation");
  assert.equal(player.health, definition.rules.startingHealth);

  castSpell(state, "spell-sleight-of-hand");
  assert.equal(player.hand.length, 4);
  assert.equal(enemy.hand.length, 4);
});

test("Resuscitate returns the discard pile and Shadow Puppet copies a Smack", () => {
  const state = createTestMatch();
  const player = state.players[0];
  player.discard.push("spell-sardines", "spell-elation");
  player.board[0].monster = {
    ...makeMonster("cw_coalrunner", 2, 3),
    smack: { cost: 1, effect: { type: "buffSelfAttack", amount: 2 } }
  };
  player.board[1].monster = makeMonster("cw_ashguard", 2, 6);

  castSpell(state, "spell-shadow-puppet", {
    playerIndex: 0, laneIndex: 0, secondPlayerIndex: 0, secondLaneIndex: 1
  });
  assert.deepEqual(player.board[1].monster.smack, player.board[0].monster.smack);

  castSpell(state, "spell-resuscitate");
  assert.ok(player.hand.includes("spell-sardines"));
  assert.ok(player.hand.includes("spell-elation"));
  assert.ok(!player.discard.includes("spell-sardines"));
  assert.ok(!player.discard.includes("spell-elation"));
  assert.ok(player.discard.includes("spell-resuscitate"));
});

test("Boot resets opposing monsters and Palm Scan destroys a selected building", () => {
  const state = createTestMatch();
  const enemy = state.players[1];
  enemy.board[0].monster = makeMonster("mv_mossling", 9, 1);
  enemy.board[1].monster = makeMonster("mv_mossling", 1, 5);
  enemy.hand.push("building-castle");
  state.currentPlayer = 1;
  enemy.magic = 2;
  CardGame.playCard(state, 1, enemy.hand.length - 1, 1);
  assert.equal(enemy.board[1].monster.health, 10);

  state.currentPlayer = 0;
  castSpell(state, "spell-boot", { playerIndex: 1, laneIndex: 0 });
  assert.equal(enemy.board[0].monster.attack, 1);
  assert.equal(enemy.board[0].monster.health, 5);

  castSpell(state, "spell-palm-scan", { playerIndex: 1, laneIndex: 1 });
  assert.equal(enemy.board[1].building, null);
  assert.equal(enemy.board[1].monster.health, 5);
  assert.ok(enemy.discard.includes("building-castle"));
});

test("Coin Flip tails leaves no spell-block charge and Blindfolded lasts one turn", () => {
  const state = createTestMatch(undefined, { random: () => 0.75 });
  const player = state.players[0];

  castSpell(state, "spell-coin-flip");
  assert.equal(player.spellBlock, null);
  castSpell(state, "spell-blindfolded");
  assert.equal(player.ignoreLuckUntilTurn, player.turns);
  player.hasDrawnThisTurn = true;
  CardGame.endTurn(state);
  assert.equal(player.ignoreLuckUntilTurn, 0);
});

test("lane auras and global faction buffs apply to present and entering monsters", () => {
  const state = createTestMatch(["aquatic", "spirit"]);
  const player = state.players[0];
  putBuilding(state, 0, 0, "building-castle");
  player.hand = ["monster-cctv-001"];
  player.magic = 3;
  CardGame.playCard(state, 0, 0, 0);
  assert.equal(player.board[0].monster.health, 17);

  putBuilding(state, 0, 1, "building-shipwreck");
  player.hand = ["monster-cctv-001"];
  player.magic = 3;
  CardGame.playCard(state, 0, 0, 1);
  assert.equal(player.board[1].monster.attack, 9);
  assert.equal(player.board[1].monster.health, 17);
});

test("turn-start building effects grant magic, draw, healing, and damage", () => {
  const state = createTestMatch(["spirit", "forest"], {
    characters: ["test-neutral", "test-neutral"]
  });
  const player = state.players[0];
  putBuilding(state, 0, 0, "building-palm");
  putBuilding(state, 0, 1, "building-door");
  putBuilding(state, 0, 2, "building-well");
  putBuilding(state, 1, 0, "building-obelisk");
  putBuilding(state, 1, 1, "building-cauldron");
  const handSize = player.hand.length;
  state.players[1].health = 20;

  CardGame.beginTurn(state, 0, 4);

  assert.equal(player.magic, 4);
  assert.equal(player.hand.length, handSize + 1);
  assert.equal(player.health, definition.rules.startingHealth + 1);
  assert.equal(state.players[1].health, 20);
  CardGame.beginTurn(state, 1, 4);
  assert.equal(player.health, definition.rules.startingHealth);
});

test("Scarecrow, Willow, and Potion Stall apply their lane effects at turn start", () => {
  const state = createTestMatch(["spirit", "forest"]);
  const friendly = state.players[0];
  const enemy = state.players[1];
  putBuilding(state, 0, 0, "building-scarecrow");
  putBuilding(state, 0, 1, "building-willow");
  putBuilding(state, 0, 2, "building-potion-stall");
  friendly.board[1].monster = makeMonster("cw_coalrunner", 2, 4);
  friendly.board[2].monster = makeMonster("mv_mossling", 1, 5);
  enemy.board[0].monster = makeMonster("mv_mossling", 1, 3);

  CardGame.beginTurn(state, 0, 4);

  assert.equal(enemy.board[0].monster.health, 2);
  assert.equal(friendly.board[1].monster.health, 5);
  assert.equal(friendly.board[2].monster.health, 6);
});

test("Pyramid increases wizard health when played", () => {
  const state = createTestMatch(["spirit", "forest"]);
  const player = state.players[0];
  player.hand = ["building-pyramid"];
  player.magic = 2;

  CardGame.playCard(state, 0, 0, 0);

  assert.equal(player.health, definition.rules.startingHealth + 10);
});

test("Headstone returns defeated monsters and To-ji heals on lane death", () => {
  const headstone = createTestMatch(["spirit", "forest"]);
  CardGame.beginTurn(headstone, 0, 4);
  headstone.players[0].hasDrawnThisTurn = true;
  headstone.players[0].board[0].monster = makeMonster("cw_coalrunner", 3, 5);
  headstone.players[1].board[0].monster = makeMonster("mv_mossling", 0, 2);
  putBuilding(headstone, 1, 0, "building-headstone");
  const handSize = headstone.players[1].hand.length;
  CardGame.endTurn(headstone);
  assert.equal(headstone.players[1].board[0].monster, null);
  assert.equal(headstone.players[1].hand.length, handSize + 1);
  assert.ok(headstone.players[1].hand.includes("mv_mossling"));
  assert.ok(!headstone.players[1].discard.includes("mv_mossling"));

  const toji = createTestMatch(["spirit", "forest"]);
  CardGame.beginTurn(toji, 0, 4);
  toji.players[0].hasDrawnThisTurn = true;
  toji.players[0].board[0].monster = makeMonster("cw_coalrunner", 3, 5);
  toji.players[1].board[0].monster = makeMonster("mv_mossling", 0, 2);
  toji.players[1].health = 10;
  putBuilding(toji, 1, 0, "building-toji");
  CardGame.endTurn(toji);
  assert.equal(toji.players[1].health, 15);
});

test("Stasis Tube moves a defeated monster into an adjacent empty lane at 1/1", () => {
  const state = createTestMatch(["spirit", "forest"]);
  CardGame.beginTurn(state, 0, 4);
  state.players[0].hasDrawnThisTurn = true;
  state.players[0].board[0].monster = makeMonster("cw_coalrunner", 3, 5);
  state.players[1].board[0].monster = makeMonster("mv_mossling", 0, 2);
  putBuilding(state, 1, 0, "building-stasis-tube");

  CardGame.endTurn(state);

  assert.equal(state.players[1].board[0].monster, null);
  assert.equal(state.players[1].board[1].monster.cardId, "mv_mossling");
  assert.equal(state.players[1].board[1].monster.attack, 1);
  assert.equal(state.players[1].board[1].monster.health, 1);
});

test("Igloo rerolls once, Box repositions, and Windmill damages a selected monster", () => {
  const state = createTestMatch(["spirit", "forest"]);
  const player = state.players[0];
  putBuilding(state, 0, 0, "building-igloo");
  putBuilding(state, 0, 1, "building-box");
  putBuilding(state, 0, 2, "building-windmill");
  player.board[1].monster = makeMonster("cw_coalrunner", 2, 5);
  state.players[1].board[3].monster = makeMonster("mv_mossling", 1, 4);
  state.random = () => 0;

  assert.equal(CardGame.canUseBuildingAction(state, 0, 0), true);
  assert.equal(CardGame.useBuildingAction(state, 0, 0), 1);
  assert.equal(CardGame.canUseBuildingAction(state, 0, 0), false);
  CardGame.useBuildingAction(state, 0, 1, 0, 3);
  assert.equal(player.board[1].monster, null);
  assert.equal(player.board[3].monster.cardId, "cw_coalrunner");
  CardGame.useBuildingAction(state, 0, 2, 1, 3);
  assert.equal(state.players[1].board[3].monster.health, 2);
});

test("Furnace redirects empty-lane damage to adjacent lanes and UFO catches unblocked damage", () => {
  const furnace = createTestMatch(["spirit", "forest"]);
  CardGame.beginTurn(furnace, 0, 4);
  furnace.players[0].hasDrawnThisTurn = true;
  furnace.players[0].board[1].monster = makeMonster("cw_coalrunner", 5, 5);
  furnace.players[1].board[0].monster = makeMonster("mv_mossling", 0, 10);
  furnace.players[1].board[2].monster = makeMonster("mv_mossling", 0, 10);
  putBuilding(furnace, 1, 1, "building-furnace");
  CardGame.endTurn(furnace);
  assert.equal(furnace.players[1].board[0].monster.health, 7);
  assert.equal(furnace.players[1].board[2].monster.health, 8);
  assert.equal(furnace.players[1].health, definition.rules.startingHealth);

  const ufo = createTestMatch(["spirit", "forest"]);
  CardGame.beginTurn(ufo, 0, 4);
  ufo.players[0].hasDrawnThisTurn = true;
  ufo.players[0].board[0].monster = makeMonster("cw_coalrunner", 3, 5);
  ufo.players[0].board[1].monster = makeMonster("cw_coalrunner", 4, 5);
  ufo.players[1].board[2].monster = makeMonster("mv_mossling", 0, 12);
  putBuilding(ufo, 1, 2, "building-ufo");
  CardGame.endTurn(ufo);
  assert.equal(ufo.players[1].board[2].monster.health, 5);
  assert.equal(ufo.players[1].health, definition.rules.startingHealth);
});

test("Birdhouse and Arcade modify Smack costs in the relevant lanes", () => {
  const state = createTestMatch(["aquatic", "forest"]);
  const monster = makeMonster("monster-cctv-001", 4, 12);
  monster.smack = definition.cards.find((card) => card.id === "monster-cctv-001").smack;
  state.players[0].board[0].monster = monster;
  putBuilding(state, 0, 0, "building-birdhouse");
  putBuilding(state, 1, 0, "building-arcade");
  assert.equal(CardGame.getSmackCost(state, 0, monster), 3);
});

test("characters are selected independently of faction and health has no maximum", () => {
  const decks = [makeDeck("aquatic"), makeDeck("spirit")];
  assert.equal(decks[0].length, definition.rules.deckSize);
  assert.equal(decks[1].length, definition.rules.deckSize);
  const state = CardGame.createMatch(definition, {
    factions: ["aquatic", "spirit"],
    characters: ["ivo", "mara"],
    decks,
    random: fixedRandom,
    roll: 4
  });
  assert.equal(state.players[0].faction, "aquatic");
  assert.equal(state.players[0].character.id, "ivo");
  assert.equal(state.players[1].faction, "spirit");
  assert.equal(state.players[1].character.id, "mara");
  assert.equal("maxHealth" in state.players[0], false);

  state.players[0].health = definition.rules.startingHealth + 2;
  CardGame.beginTurn(state, 0, 4);
  assert.equal(state.players[0].health, definition.rules.startingHealth + 3);
});

test("turn start rolls d6 magic and applies character passives without drawing automatically", () => {
  const state = createTestMatch(["spirit", "forest"], {
    roll: 2,
    characters: ["wizard", "ivo"]
  });
  assert.equal(state.players[0].roll, 2);
  assert.equal(state.players[0].magic, 3);
  assert.equal(state.players[0].hand.length, definition.rules.startingHand);

  state.players[1].health -= 4;
  CardGame.endTurn(state);
  assert.equal(state.currentPlayer, 1);
  assert.equal(state.players[1].roll, 4);
  assert.equal(state.players[1].health, 27);
  assert.equal(state.players[1].hand.length, definition.rules.startingHand);
});

test("Gourd heals each turn and Wizard adds magic on every roll", () => {
  const gourdState = createTestMatch(["spirit", "forest"], {
    characters: ["gourd", "mara"],
    roll: 4
  });
  const gourd = gourdState.players[0];
  assert.equal(gourd.health, definition.rules.startingHealth + 1);
  gourd.health = 12;
  CardGame.beginTurn(gourdState, 0, 3);
  assert.equal(gourd.health, 13);

  const wizardState = createTestMatch(["spirit", "forest"], {
    characters: ["wizard", "mara"],
    roll: 2
  });
  const wizard = wizardState.players[0];
  assert.equal(wizard.magic, 3);
  CardGame.beginTurn(wizardState, 0, 6);
  assert.equal(wizard.magic, 7);
});

test("Worm carries unused magic into the next rolled turn", () => {
  const state = createTestMatch(["spirit", "forest"], {
    characters: ["worm", "mara"],
    roll: 4
  });
  const worm = state.players[0];
  worm.magic = 2;

  CardGame.endTurn(state);
  CardGame.drawTurnCard(state, 1);
  CardGame.endTurn(state);

  assert.equal(state.currentPlayer, 0);
  assert.equal(worm.roll, 4);
  assert.equal(worm.magic, 6);
});

test("Banana permanently increases existing friendly monsters' attack each turn", () => {
  const state = createTestMatch(["spirit", "forest"], {
    characters: ["banana", "mara"]
  });
  const player = state.players[0];
  player.board[0].monster = makeMonster("cw_coalrunner", 2, 3);

  CardGame.beginTurn(state, 0, 4);
  assert.equal(player.board[0].monster.attack, 3);
  CardGame.beginTurn(state, 0, 4);
  assert.equal(player.board[0].monster.attack, 4);
});

test("Dunce permanently adds one Luck to each monster when it is played", () => {
  const state = createTestMatch(["spirit", "forest"], {
    characters: ["dunce", "mara"]
  });
  const player = state.players[0];
  player.magic = 6;
  player.hand = ["cw_coalrunner"];
  CardGame.playCard(state, 0, 0, 0);
  assert.equal(
    player.board[0].monster.luck + player.board[0].monster.luckBonus,
    (definition.cards.find((card) => card.id === "cw_coalrunner").luck || 0) + 1
  );

  CardGame.beginTurn(state, 0, 4);
  assert.equal(player.board[0].monster.luckBonus, 1);
  player.hand = ["cw_ashguard"];
  player.magic = 6;
  CardGame.playCard(state, 0, 0, 1);
  assert.equal(player.board[1].monster.luckBonus, 1);
});

test("Duck plays buildings for zero magic", () => {
  const state = createTestMatch(["spirit", "forest"], {
    characters: ["duck", "mara"]
  });
  const player = state.players[0];
  const castle = definition.cards.find((card) => card.id === "building-castle");
  player.hand = [castle.id];
  player.magic = 0;

  assert.equal(CardGame.getCardCost(state, 0, castle), 0);
  assert.equal(CardGame.canPlayCard(state, 0, 0, 0), true);
  CardGame.playCard(state, 0, 0, 0);
  assert.equal(player.board[0].building.cardId, castle.id);
  assert.equal(player.magic, 0);
});

test("Trucker deck building allows off-faction monsters but not other card types", () => {
  const deck = makeDeck("spirit");
  deck[0] = "mv_mossling";
  assert.deepEqual(CardGame.validateDeckList(definition, "spirit", deck, "trucker"), []);
  assert.ok(CardGame.validateDeckList(definition, "spirit", deck, "mara")
    .some((error) => error.includes("different faction")));

  const invalidTypeDeck = deck.slice();
  invalidTypeDeck[0] = "mv_mosslight";
  assert.ok(CardGame.validateDeckList(definition, "spirit", invalidTypeDeck, "trucker")
    .some((error) => error.includes("different faction")));

  assert.ok(CardGame.validateDeckList(
    definition,
    "spirit",
    Array(definition.rules.deckSize).fill("mv_mossling"),
    "trucker"
  ).some((error) => error.includes("copy limit")));

  const state = CardGame.createMatch(definition, {
    factions: ["spirit", "forest"],
    characters: ["trucker", "mara"],
    decks: [deck, makeDeck("forest")],
    random: fixedRandom,
    roll: 4
  });
  const player = state.players[0];
  player.hand = ["mv_mossling"];
  player.magic = 4;
  assert.equal(CardGame.canPlayCard(state, 0, 0, 0), false);
  putBuilding(state, 0, 0, "building-tackle-shop");
  assert.equal(CardGame.canPlayCard(state, 0, 0, 0), true);
});

test("players draw once by request after turn one, before ending their turn", () => {
  const state = createTestMatch();
  assert.equal(CardGame.canDrawTurnCard(state, 0), false);
  assert.throws(() => CardGame.drawTurnCard(state, 0), /first turn/);

  CardGame.endTurn(state);
  assert.equal(state.turnNumber, 2);
  assert.equal(CardGame.canDrawTurnCard(state, 1), true);
  assert.throws(() => CardGame.endTurn(state), /Draw a card/);
  assert.equal(CardGame.drawTurnCard(state, 1), 1);
  assert.equal(CardGame.canDrawTurnCard(state, 1), false);
  assert.throws(() => CardGame.drawTurnCard(state, 1), /already drawn/);
  assert.equal(state.players[1].hand.length, definition.rules.startingHand + 1);
});

test("drawing cards is not limited by hand size", () => {
  const state = createTestMatch();
  const player = state.players[0];
  player.hand.push(...Array(5).fill("cw_coalrunner"));

  assert.equal(player.hand.length, 10);
  assert.equal(CardGame.drawCards(state, 0, 3), 3);
  assert.equal(player.hand.length, 13);
});

test("playing a creature applies its entry effect", () => {
  const state = createTestMatch();
  const player = state.players[0];
  player.hand = ["cw_slagbrute"];
  player.magic = 6;

  CardGame.playCard(state, 0, 0, 0);
  assert.equal(player.board[0].monster.attack, 5);
  assert.equal(player.magic, 3);
  assert.equal(CardGame.canSmack(state, 0, 0, "monster"), false);
});

test("Smack spends magic and its temporary attack bonus clears at the next turn", () => {
  const state = createTestMatch();
  const player = state.players[0];
  player.hand = ["cw_coalrunner"];
  player.magic = 3;
  CardGame.playCard(state, 0, 0, 0);

  assert.equal(CardGame.activateSmack(state, 0, 0, "monster"), 1);
  assert.equal(player.magic, 1);
  assert.equal(CardGame.getMonsterAttack(player.board[0].monster), 4);

  CardGame.beginTurn(state, 0, 4);
  assert.equal(CardGame.getMonsterAttack(player.board[0].monster), 2);
  assert.equal(player.board[0].monster.smackUsed, false);
});

test("building auras increase lane monster stats, including when built first", () => {
  const state = createTestMatch();
  const player = state.players[0];
  player.magic = 6;
  player.hand = ["cw_hearthhall"];
  CardGame.playCard(state, 0, 0, 0);
  player.hand = ["cw_coalrunner"];
  CardGame.playCard(state, 0, 0, 0);

  assert.equal(player.board[0].monster.health, 5);
});

test("Smack uses the character's first-use discount and is limited to once per card per turn", () => {
  const state = createTestMatch(["aquatic", "spirit"], { characters: ["neri", "mara"] });
  const player = state.players[0];
  player.board[0].monster = {
    cardId: "bb_shoalrunner",
    name: "Shoal Runner",
    attack: 2,
    temporaryAttack: 0,
    health: 3,
    smack: definition.cards.find((card) => card.id === "bb_shoalrunner").smack,
    smackUsed: false
  };
  player.magic = 0;

  assert.equal(CardGame.canSmack(state, 0, 0, "monster"), true);
  assert.equal(CardGame.activateSmack(state, 0, 0, "monster"), 0);
  assert.equal(player.board[0].monster.temporaryAttack, 1);
  assert.equal(CardGame.canSmack(state, 0, 0, "monster"), false);
});

test("first turn holds combat; an open opposing lane damages the wizard on later turns", () => {
  const state = createTestMatch(["spirit", "spirit"]);
  const attacker = state.players[0];
  const defender = state.players[1];
  attacker.board[0].monster = {
    cardId: "cw_coalrunner",
    name: "Fixture monster",
    attack: 3,
    temporaryAttack: 0,
    health: 3,
    smack: null,
    smackUsed: false
  };
  defender.health = 20;

  CardGame.endTurn(state);
  assert.equal(defender.health, 20);
  assert.equal(state.currentPlayer, 1);

  CardGame.drawTurnCard(state, 1);
  CardGame.endTurn(state);
  CardGame.drawTurnCard(state, 0);
  CardGame.endTurn(state);

  assert.equal(defender.health, 17);
});

test("a monster in the opposing lane blocks damage to the wizard", () => {
  const state = createTestMatch(["spirit", "spirit"]);
  const attacker = state.players[0];
  const defender = state.players[1];
  attacker.board[0].monster = {
    cardId: "cw_coalrunner",
    name: "Fixture monster",
    attack: 3,
    temporaryAttack: 0,
    health: 3,
    smack: null,
    smackUsed: false
  };
  defender.board[0].monster = {
    cardId: "cw_ashguard",
    name: "Fixture monster",
    attack: 2,
    temporaryAttack: 0,
    health: 8,
    smack: null,
    smackUsed: false
  };

  CardGame.endTurn(state);
  CardGame.drawTurnCard(state, 1);
  CardGame.endTurn(state);
  CardGame.drawTurnCard(state, 0);
  CardGame.endTurn(state);

  assert.equal(defender.health, definition.rules.startingHealth);
  assert.equal(defender.board[0].monster.health, 5);
});

test("open lanes contribute one summed wizard hit while blocked lanes only damage their monster", () => {
  const state = createTestMatch(["spirit", "spirit"]);
  CardGame.beginTurn(state, 0, 4);
  const attacker = state.players[0];
  const defender = state.players[1];
  attacker.hasDrawnThisTurn = true;
  attacker.board[0].monster = makeMonster("cw_coalrunner", 5, 10);
  attacker.board[1].monster = makeMonster("cw_coalrunner", 3, 10);
  attacker.board[2].monster = makeMonster("cw_coalrunner", 4, 10);
  defender.board[1].monster = makeMonster("cw_ashguard", 0, 10);

  CardGame.endTurn(state);

  assert.equal(defender.health, definition.rules.startingHealth - 9);
  assert.equal(defender.board[1].monster.health, 7);
});

test("wizard damage uses a monster's current attack including its Smack bonus", () => {
  const state = createTestMatch(["spirit", "spirit"]);
  CardGame.endTurn(state);
  const attacker = state.players[1];
  const monster = makeMonster("cw_coalrunner", 5, 10);
  monster.smack = definition.cards.find((card) => card.id === "cw_coalrunner").smack;
  attacker.board[0].monster = monster;
  attacker.magic = 3;
  CardGame.drawTurnCard(state, 1);
  CardGame.activateSmack(state, 1, 0, "monster");

  assert.equal(CardGame.getMonsterAttack(monster), 7);
  CardGame.endTurn(state);

  assert.equal(state.players[0].health, definition.rules.startingHealth - 7);
});

test("no monsters or fully blocked lanes deal no wizard damage", () => {
  const empty = createTestMatch(["spirit", "spirit"]);
  CardGame.beginTurn(empty, 0, 4);
  empty.players[0].hasDrawnThisTurn = true;
  CardGame.endTurn(empty);
  assert.equal(empty.players[1].health, definition.rules.startingHealth);

  const blocked = createTestMatch(["spirit", "spirit"]);
  CardGame.beginTurn(blocked, 0, 4);
  blocked.players[0].hasDrawnThisTurn = true;
  for (let laneIndex = 0; laneIndex < definition.rules.lanes; laneIndex += 1) {
    blocked.players[0].board[laneIndex].monster = makeMonster("cw_coalrunner", 3, 10);
    blocked.players[1].board[laneIndex].monster = makeMonster("cw_ashguard", 0, 10);
  }
  CardGame.endTurn(blocked);
  assert.equal(blocked.players[1].health, definition.rules.startingHealth);
});

test("later combat can defeat a lane monster and end the game", () => {
  const state = createTestMatch();
  CardGame.beginTurn(state, 0, 4);
  state.players[0].hasDrawnThisTurn = true;
  state.players[0].board[0].monster = {
    cardId: "cw_coalrunner",
    name: "Fixture monster",
    attack: 3,
    temporaryAttack: 0,
    health: 3,
    smack: null,
    smackUsed: false
  };
  state.players[1].health = 3;

  CardGame.endTurn(state);
  assert.equal(state.gameOver, true);
  assert.equal(state.winner, 0);
  assert.equal(state.players[1].health, 0);
});

test("failing a required draw with no deck or discard ends the match", () => {
  const state = createTestMatch();
  state.players[0].deck = [];
  state.players[0].discard = [];

  CardGame.beginTurn(state, 0, 1);
  CardGame.drawTurnCard(state, 0);
  assert.equal(state.gameOver, true);
  assert.equal(state.winner, 1);
  assert.match(state.endReason, /cannot draw/);
});

test("evolution monsters require their previous card on the board but cost the normal amount", () => {
  const state = createTestMatch();
  const player = state.players[0];
  const evo = state.definition.cards.find((card) =>
    card.evolvesFrom && card.type === "monster" && card.faction === player.faction);
  assert.ok(evo, "expected an evolution card in the player's faction");
  const baby = state.definition.cards.find((card) => card.id === evo.evolvesFrom);
  assert.ok(baby && !baby.evo);

  player.hand = [evo.id];
  player.magic = 20;
  assert.equal(CardGame.canPlayCard(state, 0, 0, 1), false);

  player.board[0].monster = makeMonster(baby.id, 1, 1);
  assert.equal(CardGame.canPlayCard(state, 0, 0, 1), true);
  const before = player.magic;
  CardGame.playCard(state, 0, 0, 1);
  assert.equal(before - player.magic, CardGame.getCardCost(state, 0, evo));
});
