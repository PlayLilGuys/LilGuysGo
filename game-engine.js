(function (root, factory) {
  const engine = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = engine;
  }
  root.CardGame = engine;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  function requireActiveMatch(state) {
    if (!state || state.gameOver) {
      throw new Error("The match is over.");
    }
  }

  function getFaction(definition, factionId) {
    const faction = definition.factions.find((item) => item.id === factionId);
    if (!faction) {
      throw new Error(`Unknown faction: ${factionId}`);
    }
    return faction;
  }

  function getCard(definition, cardId) {
    const card = definition.cards.find((item) => item.id === cardId);
    if (!card) {
      throw new Error(`Unknown card: ${cardId}`);
    }
    return card;
  }

  function getCharacter(definition, characterId) {
    const character = definition.characters.find((item) => item.id === characterId);
    if (!character) {
      throw new Error(`Unknown character: ${characterId}`);
    }
    return character;
  }

  function factionCardPool(definition, factionId, allowOtherFactionMonsters) {
    return definition.cards.filter((card) =>
      card.faction === factionId || card.faction === "any" ||
      (allowOtherFactionMonsters && card.type === "monster")
    );
  }

  function deckCopyLimit(definition, factionId, allowOtherFactionMonsters) {
    return factionCardPool(definition, factionId, allowOtherFactionMonsters).length < definition.rules.deckSize
      ? definition.rules.deckSize
      : definition.rules.maxCopies;
  }

  function deckHasTackleShop(cardIds) {
    return cardIds.includes("building-tackle-shop");
  }

  function cardMatchesFaction(card, factionId, allowOtherFactionMonsters) {
    return card.faction === factionId || card.faction === "any" ||
      (allowOtherFactionMonsters && card.type === "monster");
  }

  function validateDeck(definition, factionId) {
    const errors = [];
    let faction;
    try {
      faction = getFaction(definition, factionId);
    } catch (error) {
      return [error.message];
    }

    let total = 0;
    const hasTackleShop = faction.deck.some((entry) => entry.card === "building-tackle-shop");
    const copyLimit = deckCopyLimit(definition, factionId, hasTackleShop);
    for (const entry of faction.deck) {
      const card = definition.cards.find((item) => item.id === entry.card);
      if (!card) {
        errors.push(`${faction.name} deck references missing card "${entry.card}".`);
        continue;
      }
      if (!cardMatchesFaction(card, factionId, hasTackleShop)) {
        errors.push("A card belongs to a different faction.");
      }
      if (!Number.isInteger(entry.count) || entry.count < 0) {
        errors.push("A card has an invalid deck count.");
        continue;
      }
      if (entry.count > copyLimit) {
        errors.push(`A card exceeds the ${copyLimit}-copy limit.`);
      }
      total += entry.count;
    }
    if (total !== definition.rules.deckSize) {
      errors.push(`${faction.name} deck has ${total} cards; it must have ${definition.rules.deckSize}.`);
    }
    return errors;
  }

  function validateDeckList(definition, factionId, cardIds, characterId) {
    const errors = [];
    let faction;
    try {
      faction = getFaction(definition, factionId);
    } catch (error) {
      return [error.message];
    }
    if (!Array.isArray(cardIds)) {
      return ["Deck must be a list of cards."];
    }
    let character;
    if (characterId !== undefined) {
      try {
        character = getCharacter(definition, characterId);
      } catch (error) {
        return [error.message];
      }
    }

    if (cardIds.length !== definition.rules.deckSize) {
      errors.push(`${faction.name} deck has ${cardIds.length} cards; it must have ${definition.rules.deckSize}.`);
    }

    const counts = new Map();
    const missingIds = new Set();
    const hasTackleShop = deckHasTackleShop(cardIds);
    const allowsOtherFactionMonsters = hasTackleShop ||
      Boolean(character && character.passive.type === "ignoreMonsterFactions");
    const copyLimit = deckCopyLimit(definition, factionId, allowsOtherFactionMonsters);
    for (const cardId of cardIds) {
      const card = definition.cards.find((item) => item.id === cardId);
      if (!card) {
        if (!missingIds.has(cardId)) {
          errors.push(`Deck references unknown card "${cardId}".`);
          missingIds.add(cardId);
        }
        continue;
      }
      if (!cardMatchesFaction(card, factionId, allowsOtherFactionMonsters)) {
        errors.push("A card belongs to a different faction.");
      }
      const count = (counts.get(cardId) || 0) + 1;
      counts.set(cardId, count);
      if (count === copyLimit + 1) {
        errors.push(`A card exceeds the ${copyLimit}-copy limit.`);
      }
    }
    return errors;
  }

  function expandDeck(definition, factionId) {
    const errors = validateDeck(definition, factionId);
    if (errors.length) {
      throw new Error(errors.join(" "));
    }
    const faction = getFaction(definition, factionId);
    return faction.deck.flatMap((entry) => Array(entry.count).fill(entry.card));
  }

  function shuffle(cards, random) {
    for (let index = cards.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [cards[index], cards[swapIndex]] = [cards[swapIndex], cards[index]];
    }
    return cards;
  }

  function makePlayer(definition, factionId, characterId, index, random, doShuffle, customDeck) {
    const faction = getFaction(definition, factionId);
    const character = getCharacter(definition, characterId);
    const deck = customDeck ? customDeck.slice() : expandDeck(definition, factionId);
    if (doShuffle) {
      shuffle(deck, random);
    }
    return {
      name: `Player ${index + 1}`,
      faction: faction.id,
      character,
      health: definition.rules.startingHealth,
      deck,
      discard: [],
      hand: [],
      board: Array.from({ length: definition.rules.lanes }, () => ({
        monster: null,
        building: null
      })),
      magic: 0,
      roll: 0,
      turns: 0,
      firstSmackUsed: false,
      hasDrawnThisTurn: false,
      heroDamageTaken: 0,
      magicSpent: 0,
      turnMagicCarryover: 0,
      rerollUsed: false,
      extraTurnsPending: 0,
      nextTurnMagicModifier: 0,
      tierTwoBlocked: false,
      spellBlock: null,
      passiveDisabled: false,
      copiedPassives: [],
      ignoreLuckUntilTurn: 0
    };
  }

  function appendLog(state, message) {
    state.log.push(message);
    if (state.log.length > 80) {
      state.log.shift();
    }
  }

  function getPlayerPassives(player) {
    return [
      ...(player.passiveDisabled ? [] : [player.character.passive]),
      ...(player.copiedPassives || [])
    ];
  }

  function setWinner(state, winner, reason) {
    if (!state.gameOver) {
      state.gameOver = true;
      state.winner = winner;
      state.endReason = reason;
      appendLog(state, reason);
    }
  }

  function drawOne(state, playerIndex) {
    const player = state.players[playerIndex];
    if (player.deck.length === 0 && player.discard.length > 0) {
      player.deck = shuffle(player.discard.splice(0), state.random);
      appendLog(state, `${player.name} shuffles their discard pile into their deck.`);
    }
    if (player.deck.length === 0) {
      setWinner(state, 1 - playerIndex, `${player.name} cannot draw a card. ${state.players[1 - playerIndex].name} wins!`);
      return false;
    }
    player.hand.push(player.deck.pop());
    appendLog(state, `${player.name} draws a card.`);
    return true;
  }

  function drawCards(state, playerIndex, count) {
    let drawn = 0;
    for (let index = 0; index < count && !state.gameOver; index += 1) {
      if (!drawOne(state, playerIndex)) {
        break;
      }
      drawn += 1;
    }
    return drawn;
  }

  function canDrawTurnCard(state, playerIndex) {
    return Boolean(state && !state.gameOver &&
      Number.isInteger(playerIndex) &&
      Array.isArray(state.players) &&
      state.players[playerIndex] &&
      state.currentPlayer === playerIndex &&
      state.turnNumber > 1 &&
      !state.players[playerIndex].hasDrawnThisTurn);
  }

  function drawTurnCard(state, playerIndex) {
    requireActiveMatch(state);
    if (!Number.isInteger(playerIndex) || !state.players[playerIndex]) {
      throw new Error("Choose a valid player to draw a card.");
    }
    if (state.currentPlayer !== playerIndex) {
      throw new Error("Only the active player can draw a card.");
    }
    if (state.turnNumber === 1) {
      throw new Error("No card draw is allowed on the first turn.");
    }
    const player = state.players[playerIndex];
    if (player.hasDrawnThisTurn) {
      throw new Error("You have already drawn a card this turn.");
    }
    const drawn = drawCards(state, playerIndex, state.definition.rules.turnDraw);
    player.hasDrawnThisTurn = true;
    return drawn;
  }

  function beginTurn(state, playerIndex, fixedRoll) {
    if (state.gameOver) {
      return;
    }
    const player = state.players[playerIndex];
    const carryover = getPlayerPassives(player)
      .some((passive) => passive.type === "carryUnusedMagic")
      ? player.magic
      : 0;
    state.currentPlayer = playerIndex;
    state.turnNumber += 1;
    player.turns += 1;
    player.firstSmackUsed = false;
    player.hasDrawnThisTurn = false;
    for (const lane of player.board) {
      if (lane.monster) {
        lane.monster.smackUsed = false;
        lane.monster.temporaryAttack = 0;
      }
      if (lane.building) {
        lane.building.smackUsed = false;
        lane.building.usedThisTurn = false;
      }
    }
    player.magicSpent = 0;
    player.turnMagicCarryover = carryover;
    player.rerollUsed = false;

    const roll = Number.isInteger(fixedRoll) ? fixedRoll : Math.floor(state.random() * 6) + 1;
    if (roll < 1 || roll > 6) {
      throw new Error("A turn roll must be a whole number from 1 to 6.");
    }
    player.roll = roll;
    player.magic = calculateTurnMagic(state, playerIndex, roll) + carryover +
      player.nextTurnMagicModifier;
    player.nextTurnMagicModifier = 0;
    player.magic = Math.max(0, player.magic);
    applyTurnStartBuildings(state, playerIndex);
    appendLog(state, `${player.name} rolls ${roll} and has ${player.magic} magic.`);
  }

  function createMatch(definition, options) {
    const settings = options || {};
    if (!definition || !definition.rules || !Array.isArray(definition.cards) || !Array.isArray(definition.factions)) {
      throw new Error("Card data is missing required rules, factions, or cards.");
    }
    if (!Array.isArray(definition.characters) || definition.characters.length === 0) {
      throw new Error("Card data must include at least one playable character.");
    }
    const factionIds = settings.factions || [definition.factions[0].id, definition.factions[1].id];
    if (!Array.isArray(factionIds) || factionIds.length !== 2) {
      throw new Error("Choose exactly two factions to start a match.");
    }
    if (settings.decks !== undefined &&
        (!Array.isArray(settings.decks) || settings.decks.length !== 2)) {
      throw new Error("Choose exactly two custom decks.");
    }
    const characterIds = settings.characters || [0, 1].map((index) =>
      definition.characters[index % definition.characters.length].id
    );
    if (!Array.isArray(characterIds) || characterIds.length !== 2) {
      throw new Error("Choose exactly two playable characters.");
    }
    characterIds.forEach((characterId) => getCharacter(definition, characterId));
    if (settings.decks) {
      for (let index = 0; index < settings.decks.length; index += 1) {
        const errors = validateDeckList(
          definition,
          factionIds[index],
          settings.decks[index],
          characterIds[index]
        );
        if (errors.length) {
          throw new Error(`Player ${index + 1} deck: ${errors.join(" ")}`);
        }
      }
    }
    const random = typeof settings.random === "function" ? settings.random : Math.random;
    const state = {
      definition,
      random,
      players: factionIds.map((factionId, index) =>
        makePlayer(
          definition,
          factionId,
          characterIds[index],
          index,
          random,
          settings.shuffle !== false,
          settings.decks && settings.decks[index]
        )
      ),
      currentPlayer: 0,
      turnNumber: 0,
      gameOver: false,
      winner: null,
      endReason: "",
      log: []
    };
    for (let index = 0; index < state.players.length; index += 1) {
      drawCards(state, index, definition.rules.startingHand);
    }
    const firstPlayer = Number.isInteger(settings.firstPlayer) ? settings.firstPlayer : 0;
    if (firstPlayer < 0 || firstPlayer > 1) {
      throw new Error("The first player must be player 1 or player 2.");
    }
    beginTurn(state, firstPlayer, settings.roll);
    return state;
  }

  function getMonsterAttack(monster) {
    return Math.max(0, monster.attack + monster.temporaryAttack + (monster.dynamicAttack || 0));
  }

  function adjustMonsterHealth(monster, amount) {
    monster.health += amount;
  }

  function addBuildingBonus(monster, building, attack, health, luck) {
    if (!building || monster.cannotGainStats) {
      return;
    }
    const bonus = {
      building,
      attack: attack || 0,
      health: health || 0,
      luck: luck || 0
    };
    monster.buildingBonuses = monster.buildingBonuses || [];
    monster.buildingBonuses.push(bonus);
    monster.attack += bonus.attack;
    monster.health += bonus.health;
    monster.luckBonus += bonus.luck;
  }

  function getBuildingEffects(state, building) {
    if (!building) {
      return [];
    }
    const definition = state.definition.cards.find((card) => card.id === building.cardId);
    return definition && Array.isArray(definition.effects) ? definition.effects : [];
  }

  function removeBuildingFromPlay(state, playerIndex, laneIndex) {
    const player = state.players[playerIndex];
    const lane = player.board[laneIndex];
    const building = lane.building;
    if (!building) {
      return false;
    }
    lane.building = null;
    const aura = building.auraApplied ? building.aura : null;
    if (aura && lane.monster) {
      lane.monster.attack -= aura.attack || 0;
      lane.monster.health -= aura.health || 0;
    }
    for (let ownerIndex = 0; ownerIndex < state.players.length; ownerIndex += 1) {
      const owner = state.players[ownerIndex];
      owner.board.forEach((monsterLane, monsterLaneIndex) => {
        const monster = monsterLane.monster;
        if (!monster || !Array.isArray(monster.buildingBonuses)) {
          return;
        }
        const removed = monster.buildingBonuses.filter((bonus) => bonus.building === building);
        monster.buildingBonuses = monster.buildingBonuses
          .filter((bonus) => bonus.building !== building);
        for (const bonus of removed) {
          monster.attack -= bonus.attack;
          monster.health -= bonus.health;
          monster.luckBonus -= bonus.luck;
        }
        if (monster.health <= 0) {
          damageMonster(state, ownerIndex, monsterLaneIndex, 0);
        }
      });
    }
    if (lane.monster && lane.monster.health <= 0) {
      damageMonster(state, playerIndex, laneIndex, 0);
    }
    refreshDynamicAttack(state, playerIndex);
    appendLog(state, "A building is destroyed.");
    return true;
  }

  function laneHasEffect(state, lane, effectType) {
    return getBuildingEffects(state, lane.building).some((effect) => effect.type === effectType);
  }

  function refreshDynamicAttack(state, playerIndex) {
    const player = state.players[playerIndex];
    const friendlyMonsters = player.board.filter((lane) => lane.monster).length;
    for (let laneIndex = 0; laneIndex < player.board.length; laneIndex += 1) {
      const lane = player.board[laneIndex];
      if (!lane.monster) {
        continue;
      }
      if (lane.monster.cannotGainStats) {
        lane.monster.dynamicAttack = 0;
        continue;
      }
      lane.monster.dynamicAttack = 0;
      for (const effect of getBuildingEffects(state, lane.building)) {
        if (effect.type === "attackPerAdjacentMonster") {
          for (const adjacent of [laneIndex - 1, laneIndex + 1]) {
            if (player.board[adjacent] && player.board[adjacent].monster) {
              lane.monster.dynamicAttack += effect.amount;
            }
          }
        } else if (effect.type === "attackPerFriendlyMonster") {
          lane.monster.dynamicAttack += friendlyMonsters * effect.amount;
        } else if (effect.type === "statsPerFriendlyMonster") {
          lane.monster.dynamicAttack += friendlyMonsters * effect.amount;
        }
      }
    }
  }

  function applyLaneHealthEffects(state, playerIndex, laneIndex, monster) {
    const lane = state.players[playerIndex].board[laneIndex];
    if (monster.cannotGainStats) {
      return;
    }
    const laneBuilding = lane.building;
    const allMonsters = state.players.flatMap((player) => player.board)
      .filter((boardLane) => boardLane.monster).length;
    const friendlyMonsters = state.players[playerIndex].board
      .filter((boardLane) => boardLane.monster).length;
    for (const effect of getBuildingEffects(state, lane.building)) {
      if (effect.type === "laneHealth" || effect.type === "laneStats") {
        addBuildingBonus(monster, laneBuilding,
          effect.type === "laneStats" ? effect.attack : 0,
          effect.type === "laneHealth" ? effect.amount : effect.health);
      } else if (effect.type === "healthPerMonsterInPlay") {
        addBuildingBonus(monster, laneBuilding, 0, allMonsters * effect.amount);
      } else if (effect.type === "statsPerFriendlyMonster") {
        addBuildingBonus(monster, laneBuilding, 0, friendlyMonsters * effect.amount);
      } else if (effect.type === "healthPerHeroDamageTaken") {
        addBuildingBonus(monster, laneBuilding, 0,
          state.players[playerIndex].heroDamageTaken * effect.amount);
      } else if (effect.type === "laneLuck") {
        addBuildingBonus(monster, laneBuilding, 0, 0, effect.amount);
      }
    }

    for (const boardLane of state.players[playerIndex].board) {
      for (const effect of getBuildingEffects(state, boardLane.building)) {
        if (effect.type === "buffFactionMonsters" && !monster.cannotGainStats &&
            state.definition.cards.find((card) => card.id === monster.cardId).faction === effect.faction) {
          addBuildingBonus(monster, boardLane.building, effect.attack, effect.health);
        } else if (effect.type === "factionLuck" && effect.faction ===
            state.definition.cards.find((card) => card.id === monster.cardId).faction) {
          addBuildingBonus(monster, boardLane.building, 0, 0, effect.amount);
        }
      }
    }
  }

  function applyBuildingEntryEffects(state, playerIndex, laneIndex, card) {
    const player = state.players[playerIndex];
    const lane = player.board[laneIndex];
    const sourceBuilding = lane.building;
    if (lane.monster && !lane.monster.cannotGainStats) {
      for (const effect of card.effects || []) {
        if (effect.type === "laneHealth") {
          addBuildingBonus(lane.monster, sourceBuilding, 0, effect.amount);
        } else if (effect.type === "laneStats") {
          addBuildingBonus(lane.monster, sourceBuilding, effect.attack, effect.health);
        } else if (effect.type === "healthPerMonsterInPlay") {
          const count = state.players.flatMap((item) => item.board)
            .filter((boardLane) => boardLane.monster).length;
          addBuildingBonus(lane.monster, sourceBuilding, 0, count * effect.amount);
        } else if (effect.type === "statsPerFriendlyMonster") {
          const count = player.board.filter((boardLane) => boardLane.monster).length;
          addBuildingBonus(lane.monster, sourceBuilding, 0, count * effect.amount);
        } else if (effect.type === "healthPerHeroDamageTaken") {
          addBuildingBonus(lane.monster, sourceBuilding, 0,
            player.heroDamageTaken * effect.amount);
        } else if (effect.type === "buffFactionMonsters") {
          for (const boardLane of player.board) {
            if (boardLane.monster && !boardLane.monster.cannotGainStats &&
                state.definition.cards.find((item) => item.id === boardLane.monster.cardId).faction === effect.faction) {
              addBuildingBonus(boardLane.monster, sourceBuilding, effect.attack, effect.health);
            }
          }
        } else if (effect.type === "laneLuck") {
          addBuildingBonus(lane.monster, sourceBuilding, 0, 0, effect.amount);
        } else if (effect.type === "factionLuck") {
          for (const boardLane of player.board) {
            if (boardLane.monster && !boardLane.monster.cannotGainStats &&
                state.definition.cards.find((item) => item.id === boardLane.monster.cardId).faction === effect.faction) {
              addBuildingBonus(boardLane.monster, sourceBuilding, 0, 0, effect.amount);
            }
          }
        } else if (effect.type === "heroHealthOnPlay") {
          player.health += effect.amount;
        }
      }
    } else {
      for (const effect of card.effects || []) {
        if (effect.type === "heroHealthOnPlay") {
          player.health += effect.amount;
        } else if (effect.type === "buffFactionMonsters") {
          for (const boardLane of player.board) {
            if (boardLane.monster && !boardLane.monster.cannotGainStats &&
                state.definition.cards.find((item) => item.id === boardLane.monster.cardId).faction === effect.faction) {
              addBuildingBonus(boardLane.monster, sourceBuilding, effect.attack, effect.health);
            }
          }
        } else if (effect.type === "factionLuck") {
          for (const boardLane of player.board) {
            if (boardLane.monster && !boardLane.monster.cannotGainStats &&
                state.definition.cards.find((item) => item.id === boardLane.monster.cardId).faction === effect.faction) {
              addBuildingBonus(boardLane.monster, sourceBuilding, 0, 0, effect.amount);
            }
          }
        }
      }
    }
    refreshDynamicAttack(state, playerIndex);
  }

  function calculateTurnMagic(state, playerIndex, roll) {
    const player = state.players[playerIndex];
    let magic = roll;
    for (const passive of getPlayerPassives(player)) {
      if (passive.type === "lowRollBonus" && roll <= 3) {
        magic += passive.amount;
      } else if (passive.type === "bonusMagicOnRoll") {
        magic += passive.amount;
      }
    }
    for (const lane of player.board) {
      for (const effect of getBuildingEffects(state, lane.building)) {
        if (effect.type === "bonusMagicEachTurn") {
          magic += effect.amount;
        }
      }
    }
    for (const lane of state.players[1 - playerIndex].board) {
      for (const effect of getBuildingEffects(state, lane.building)) {
        if (effect.type === "reduceOpponentMagicEachTurn") {
          magic -= effect.amount;
        }
      }
    }
    return Math.max(0, magic);
  }

  function applyTurnStartBuildings(state, playerIndex) {
    const player = state.players[playerIndex];
    const opponentIndex = 1 - playerIndex;
    for (let laneIndex = 0; laneIndex < player.board.length && !state.gameOver; laneIndex += 1) {
      const lane = player.board[laneIndex];
      for (const effect of getBuildingEffects(state, lane.building)) {
        if (effect.implementationStatus === "deferred") {
          continue;
        }
        if (effect.type === "healHeroEachTurn") {
          player.health += effect.amount;
        } else if (effect.type === "drawAtTurnStart") {
          drawCards(state, playerIndex, effect.amount);
        } else if (effect.type === "damageEnemyHeroEachTurn") {
          damageHero(state, opponentIndex, effect.amount);
        } else if (effect.type === "damageOpposingLaneEachTurn") {
          const targetLane = state.players[opponentIndex].board[laneIndex];
          if (targetLane.monster) {
            damageMonster(state, opponentIndex, laneIndex, effect.amount);
          } else {
            damageHero(state, opponentIndex, effect.amount);
          }
        } else if (effect.type === "laneHealthEachTurn" && lane.monster && !lane.monster.cannotGainStats) {
          lane.monster.health += effect.amount;
        } else if (effect.type === "factionHealthEachTurn") {
          for (const friendlyLane of player.board) {
            if (friendlyLane.monster && !friendlyLane.monster.cannotGainStats &&
                state.definition.cards.find((card) => card.id === friendlyLane.monster.cardId).faction === effect.faction) {
              friendlyLane.monster.health += effect.amount;
            }
          }
        }
      }
    }
    for (const passive of getPlayerPassives(player)) {
      if (passive.type === "startHeal") {
        player.health += passive.amount;
        appendLog(state, `${player.name}'s character passive restores ${passive.amount} health.`);
      } else if (passive.type === "buffFriendlyMonstersAttackEachTurn") {
        for (const lane of player.board) {
          if (lane.monster && !lane.monster.cannotGainStats) {
            lane.monster.attack += passive.amount;
          }
        }
      }
    }
    if (state.players[opponentIndex].board.some((lane) =>
      getBuildingEffects(state, lane.building).some((effect) => effect.type === "reduceOpponentMagicEachTurn")
    )) {
      appendLog(state, `${player.name}'s magic is reduced by the opponent's Obelisk.`);
    }
  }

  function applyBuildingAura(player, laneIndex) {
    const lane = player.board[laneIndex];
    if (!lane.monster || lane.monster.cannotGainStats || !lane.building || lane.building.auraApplied) {
      return;
    }
    lane.monster.attack += lane.building.aura.attack || 0;
    adjustMonsterHealth(lane.monster, lane.building.aura.health || 0);
    lane.building.auraApplied = true;
  }

  function damageMonster(state, playerIndex, laneIndex, amount) {
    return damageMonsterWithOptions(state, playerIndex, laneIndex, amount, false);
  }

  function damageMonsterWithOptions(state, playerIndex, laneIndex, amount, bypassLethalProtection) {
    const lane = state.players[playerIndex].board[laneIndex];
    if (!lane.monster) {
      return;
    }
    lane.monster.health -= amount;
    appendLog(state, `A monster takes ${amount} damage.`);
    if (lane.monster.health <= 0) {
      if (lane.monster.cannotBeKilled && !bypassLethalProtection) {
        lane.monster.health = 1;
        appendLog(state, "A monster survives due to Iron Maiden.");
        return;
      }
      const defeated = lane.monster;
      const effects = getBuildingEffects(state, lane.building);
      let relocated = false;
      for (const effect of effects) {
        if (effect.type === "healHeroOnLaneMonsterDeath") {
          state.players[playerIndex].health += effect.amount;
          appendLog(state, `${state.players[playerIndex].name} heals ${effect.amount} health from To-ji.`);
        }
      }
      const returnToHand = effects.some((effect) => effect.type === "returnDeadMonster");
      const stasis = effects.find((effect) => effect.type === "moveDeadMonsterAdjacent");
      if (stasis) {
        const destination = [laneIndex - 1, laneIndex + 1].find((index) =>
          state.players[playerIndex].board[index] && !state.players[playerIndex].board[index].monster
        );
        if (destination !== undefined) {
          lane.monster = null;
          defeated.attack = stasis.attack;
          defeated.temporaryAttack = 0;
          defeated.dynamicAttack = 0;
          defeated.health = stasis.health;
          defeated.luckBonus = 0;
          state.players[playerIndex].board[destination].monster = defeated;
          applyLaneHealthEffects(state, playerIndex, destination, defeated);
          appendLog(state, `A monster moves to lane ${destination + 1} with 1 attack and 1 health.`);
          relocated = true;
        }
      }
      if (relocated) {
        refreshDynamicAttack(state, playerIndex);
        return;
      }
      lane.monster = null;
      if (returnToHand) {
        state.players[playerIndex].hand.push(defeated.cardId);
        appendLog(state, `${state.players[playerIndex].name} returns a monster to hand.`);
      } else {
        state.players[playerIndex].discard.push(defeated.cardId);
        appendLog(state, "A monster is defeated.");
      }
      refreshDynamicAttack(state, playerIndex);
    }
  }

  function damageHero(state, playerIndex, amount) {
    const player = state.players[playerIndex];
    player.health -= amount;
    player.heroDamageTaken += amount;
    for (const lane of player.board) {
      if (lane.monster && !lane.monster.cannotGainStats &&
          laneHasEffect(state, lane, "healthPerHeroDamageTaken")) {
        lane.monster.health += amount;
      }
    }
    appendLog(state, `${player.name}'s character takes ${amount} damage.`);
    if (player.health <= 0) {
      player.health = 0;
      setWinner(state, 1 - playerIndex, `${state.players[1 - playerIndex].name} wins by defeating ${player.name}'s character!`);
    }
  }

  function canApplyEffect(state, playerIndex, laneIndex, effect, sourceMonster) {
    const player = state.players[playerIndex];
    const ownMonster = laneIndex >= 0 && player.board[laneIndex].monster;
    if ((sourceMonster && sourceMonster.cannotGainStats) ||
        (ownMonster && ownMonster.cannotGainStats &&
          ["buffLaneAttack", "healLane"].includes(effect.type))) {
      return false;
    }
    switch (effect.type) {
      case "buffSelfAttack":
      case "buffSelfHealth":
      case "healSelf":
        if (!sourceMonster) {
          return false;
        }
        return true;
      case "buffLaneAttack":
      case "healLane":
        return Boolean(ownMonster);
      case "damageEnemyHero":
        return state.players[1 - playerIndex].health > 0;
      case "healHero":
        return true;
      case "damageEnemyAll":
        return state.players[1 - playerIndex].board.some((lane) => lane.monster);
      case "healAll":
        return player.board.some((lane) => lane.monster && !lane.monster.cannotGainStats);
      case "buffAllAttack":
        return player.board.some((lane) => lane.monster && !lane.monster.cannotGainStats);
      case "buffOtherMonstersAttack":
        return player.board.some((lane) => lane.monster && !lane.monster.cannotGainStats &&
          lane.monster !== sourceMonster);
      default:
        throw new Error(`Unsupported card effect: ${effect.type}`);
    }
  }

  function applyEffect(state, playerIndex, laneIndex, effect, sourceMonster) {
    const player = state.players[playerIndex];
    const opponentIndex = 1 - playerIndex;
    const ownLane = laneIndex >= 0 ? player.board[laneIndex] : null;
    switch (effect.type) {
      case "damageEnemyHero":
        damageHero(state, opponentIndex, effect.amount);
        break;
      case "healHero":
        player.health += effect.amount;
        appendLog(state, `${player.name} restores ${effect.amount} character health.`);
        break;
      case "buffSelfAttack":
        if (effect.duration === "turn") {
          sourceMonster.temporaryAttack += effect.amount;
        } else {
          sourceMonster.attack += effect.amount;
        }
        appendLog(state, `A monster gains +${effect.amount} attack.`);
        break;
      case "buffSelfHealth":
        adjustMonsterHealth(sourceMonster, effect.amount);
        appendLog(state, `A monster gains +${effect.amount} health.`);
        break;
      case "healSelf":
        sourceMonster.health += effect.amount;
        appendLog(state, `A monster restores ${effect.amount} health.`);
        break;
      case "buffLaneAttack":
        ownLane.monster.temporaryAttack += effect.amount;
        appendLog(state, `A lane monster gains +${effect.amount} attack this turn.`);
        break;
      case "healLane":
        ownLane.monster.health += effect.amount;
        appendLog(state, `A lane monster restores ${effect.amount} health.`);
        break;
      case "damageEnemyAll":
        state.players[opponentIndex].board.forEach((lane, index) => {
          if (lane.monster) {
            damageMonster(state, opponentIndex, index, effect.amount);
          }
        });
        break;
      case "healAll":
        player.board.forEach((lane) => {
          if (lane.monster && !lane.monster.cannotGainStats) {
            lane.monster.health += effect.amount;
          }
        });
        appendLog(state, `${player.name} restores ${effect.amount} health to each monster.`);
        break;
      case "buffAllAttack":
        player.board.forEach((lane) => {
          if (lane.monster && !lane.monster.cannotGainStats) {
            lane.monster.temporaryAttack += effect.amount;
          }
        });
        appendLog(state, `${player.name}'s monsters gain +${effect.amount} attack this turn.`);
        break;
      case "buffOtherMonstersAttack":
        player.board.forEach((lane) => {
          if (lane.monster && !lane.monster.cannotGainStats &&
              lane.monster !== sourceMonster) {
            lane.monster.attack += effect.amount;
          }
        });
        appendLog(state, `${player.name}'s other monsters gain +${effect.amount} attack.`);
        break;
      default:
        throw new Error(`Unsupported card effect: ${effect.type}`);
    }
  }

  function getBoardMonster(state, playerIndex, laneIndex) {
    const player = state.players[playerIndex];
    return player && player.board[laneIndex] && player.board[laneIndex].monster;
  }

  function getBoardBuilding(state, playerIndex, laneIndex) {
    const player = state.players[playerIndex];
    return player && player.board[laneIndex] && player.board[laneIndex].building;
  }

  function spellTargetIsMonster(state, playerIndex, laneIndex) {
    return Number.isInteger(playerIndex) && Number.isInteger(laneIndex) &&
      Boolean(getBoardMonster(state, playerIndex, laneIndex));
  }

  function spellTargetIsBuilding(state, playerIndex, laneIndex) {
    return Number.isInteger(playerIndex) && Number.isInteger(laneIndex) &&
      Boolean(getBoardBuilding(state, playerIndex, laneIndex));
  }

  function cardInZone(cards, cardId) {
    return typeof cardId === "string" && cards.includes(cardId);
  }

  function getCardTier(card) {
    return card.tier || (card.evo ? 2 : 1);
  }

  function canResolveSpell(state, playerIndex, card, target) {
    const effect = card.effect;
    const choice = target || {};
    const opponentIndex = 1 - playerIndex;
    const ownTarget = choice.playerIndex === playerIndex &&
      spellTargetIsMonster(state, playerIndex, choice.laneIndex);
    const enemyTarget = choice.playerIndex === opponentIndex &&
      spellTargetIsMonster(state, opponentIndex, choice.laneIndex);
    const ownOtherTarget = choice.secondPlayerIndex === playerIndex &&
      spellTargetIsMonster(state, playerIndex, choice.secondLaneIndex);
    const enemyOtherTarget = choice.secondPlayerIndex === opponentIndex &&
      spellTargetIsMonster(state, opponentIndex, choice.secondLaneIndex);
    const ownMonsterCount = state.players[playerIndex].board.filter((lane) => lane.monster).length;
    const enemyMonsterCount = state.players[opponentIndex].board.filter((lane) => lane.monster).length;
    switch (effect.type) {
      case "halveEnemyMonsterStats":
      case "resetEnemyMonster":
        return enemyTarget && !getBoardMonster(state, opponentIndex, choice.laneIndex).cannotGainStats;
      case "returnEnemyMonsterToHand":
      case "killEnemyMonster":
        return enemyTarget;
      case "buffFriendlyMonsterStats":
      case "buffFriendlyMonsterAttack":
      case "protectFriendlyMonsterFromLethal":
        return ownTarget && !getBoardMonster(state, playerIndex, choice.laneIndex).cannotGainStats;
      case "destroyEnemyBuilding":
        return choice.playerIndex === opponentIndex &&
          spellTargetIsBuilding(state, opponentIndex, choice.laneIndex);
      case "rearrangeFriendlyMonsters":
        return ownTarget && Number.isInteger(choice.secondLaneIndex) &&
          choice.secondLaneIndex !== choice.laneIndex &&
          choice.secondPlayerIndex === playerIndex &&
          state.players[playerIndex].board[choice.secondLaneIndex] &&
          (!state.players[playerIndex].board[choice.secondLaneIndex].monster ||
            spellTargetIsMonster(state, playerIndex, choice.secondLaneIndex));
      case "sacrificeFriendlyMonsterForStats":
        return ownTarget && ownOtherTarget && choice.laneIndex !== choice.secondLaneIndex &&
          !getBoardMonster(state, playerIndex, choice.laneIndex).cannotGainStats &&
          !getBoardMonster(state, playerIndex, choice.secondLaneIndex).cannotGainStats;
      case "swapEnemyMonsters":
        return enemyTarget && enemyOtherTarget && choice.laneIndex !== choice.secondLaneIndex;
      case "copyFriendlyMonsterSmack": {
        const source = ownTarget && getBoardMonster(state, playerIndex, choice.laneIndex);
        const recipient = ownOtherTarget && getBoardMonster(state, playerIndex, choice.secondLaneIndex);
        return Boolean(source && source.smack && recipient &&
          !recipient.cannotGainStats && choice.laneIndex !== choice.secondLaneIndex);
      }
      case "createLaneBlocker":
        return choice.playerIndex === playerIndex && Number.isInteger(choice.laneIndex) &&
          state.players[playerIndex].board[choice.laneIndex] &&
          !state.players[playerIndex].board[choice.laneIndex].monster;
      case "searchDeckOnCoinFlip":
        return state.players[playerIndex].deck.length > 0 &&
          cardInZone(state.players[playerIndex].deck, choice.cardId);
      case "searchDeckForTierTwoMonster": {
        const selected = state.definition.cards.find((item) => item.id === choice.cardId);
        return Boolean(selected && selected.type === "monster" && getCardTier(selected) >= 2 &&
          cardInZone(state.players[playerIndex].deck, choice.cardId));
      }
      case "returnDiscardCardToDeck":
        return cardInZone(state.players[playerIndex].discard, choice.cardId);
      case "discardCardsForHeroHealth": {
        if (!Array.isArray(choice.discardCardIds)) {
          return false;
        }
        const available = state.players[playerIndex].hand.slice();
        return choice.discardCardIds.every((cardId) => {
          const index = available.indexOf(cardId);
          if (index < 0) {
            return false;
          }
          available.splice(index, 1);
          return true;
        });
      }
      case "extraTurnIfFewerThanMonsters":
        return true;
      case "setEnemyLuck":
        return enemyMonsterCount > 0;
      case "coinFlipSkipEnemyAttacksNextTurn":
        return enemyMonsterCount > 0;
      case "discardOpponentCard":
        return state.players[opponentIndex].hand.length > 0;
      case "destroyEnemyBuildings":
        return state.players[opponentIndex].board.some((lane) => lane.building);
      case "returnAllDiscardToHand":
        return state.players[playerIndex].discard.length > 0;
      default:
        return true;
    }
  }

  function applySpellEffect(state, playerIndex, card, target) {
    const player = state.players[playerIndex];
    const opponentIndex = 1 - playerIndex;
    const opponent = state.players[opponentIndex];
    const effect = card.effect;
    const targetLane = Number.isInteger(target.laneIndex)
      ? state.players[target.playerIndex].board[target.laneIndex]
      : null;
    const targetMonster = targetLane && targetLane.monster;
    let discardSpell = true;

    switch (effect.type) {
      case "damageEnemyHero":
        damageHero(state, opponentIndex, effect.amount);
        break;
      case "healHero":
        player.health += effect.amount;
        appendLog(state, `${player.name} restores ${effect.amount} character health.`);
        break;
      case "damageEnemyAll":
        opponent.board.forEach((lane, index) => {
          if (lane.monster) {
            damageMonster(state, opponentIndex, index, effect.amount);
          }
        });
        break;
      case "healAll":
        player.board.forEach((lane) => {
          if (lane.monster && !lane.monster.cannotGainStats) {
            lane.monster.health += effect.amount;
          }
        });
        appendLog(state, `${player.name} restores ${effect.amount} health to each monster.`);
        break;
      case "setEnemyLuck":
        opponent.board.forEach((lane) => {
          if (lane.monster && !lane.monster.cannotGainStats) {
            lane.monster.luck = effect.amount;
            lane.monster.luckBonus = 0;
          }
        });
        appendLog(state, `${player.name} sets opposing monsters' Luck to ${effect.amount}.`);
        break;
      case "extraTurnIfFewerThanMonsters":
        if (player.board.filter((lane) => lane.monster).length < effect.count) {
          player.extraTurnsPending += 1;
          appendLog(state, `${player.name} earns an extra turn.`);
        }
        break;
      case "buffAllHealth":
        player.board.forEach((lane) => {
          if (lane.monster && !lane.monster.cannotGainStats) {
            lane.monster.health += effect.amount;
          }
        });
        break;
      case "buffAllStatsIfLowHealth":
        if (player.health < state.definition.rules.startingHealth * effect.threshold) {
          player.board.forEach((lane) => {
            if (lane.monster && !lane.monster.cannotGainStats) {
              lane.monster.attack += effect.amount;
              lane.monster.health += effect.amount;
            }
          });
          refreshDynamicAttack(state, playerIndex);
        }
        break;
      case "blockNextSpell":
        if (effect.coinFlip) {
          const heads = state.random() < 0.5;
          player.spellBlock = heads ? { willBlock: true } : null;
          appendLog(state, heads
            ? `${player.name} flips heads and can block the opponent's next spell.`
            : `${player.name} flips tails; the spell block fails.`);
        } else {
          player.spellBlock = { willBlock: true };
          appendLog(state, `${player.name} prepares to block the opponent's next spell.`);
        }
        break;
      case "rerollOwnMagicDie": {
        player.roll = Math.floor(state.random() * 6) + 1;
        player.magic = Math.max(0,
         calculateTurnMagic(state, playerIndex, player.roll) +
           player.turnMagicCarryover - player.magicSpent
        );
        appendLog(state, `${player.name} rerolls their magic die and gets ${player.roll}.`);
        break;
      }
      case "halveEnemyMonsterStats":
        if (targetMonster.cannotGainStats) {
          throw new Error("That monster's stats cannot be changed.");
        }
        targetMonster.attack = Math.floor(getMonsterAttack(targetMonster) / 2);
        targetMonster.temporaryAttack = 0;
        targetMonster.dynamicAttack = 0;
        targetMonster.health = Math.max(1, Math.floor(targetMonster.health / 2));
        refreshDynamicAttack(state, opponentIndex);
        break;
      case "coinFlipSkipEnemyAttacksNextTurn":
        opponent.board.forEach((lane) => {
          if (lane.monster && state.random() < 0.5) {
            lane.monster.skipAttackNextTurn = true;
          }
        });
        break;
      case "searchDeckOnCoinFlip":
        if (state.random() < 0.5) {
          const selectedIndex = player.deck.indexOf(target.cardId);
          player.hand.push(player.deck.splice(selectedIndex, 1)[0]);
          shuffle(player.deck, state.random);
          appendLog(state, `${player.name} wins the coin flip and searches their deck.`);
        } else {
          appendLog(state, `${player.name} loses the coin flip.`);
        }
        break;
      case "returnEnemyMonsterToHand":
        opponent.board[target.laneIndex].monster = null;
        opponent.hand.push(targetMonster.cardId);
        refreshDynamicAttack(state, opponentIndex);
        appendLog(state, `${opponent.name} returns a monster to hand.`);
        break;
      case "discardOpponentCard": {
        const discardedIndex = Math.floor(state.random() * opponent.hand.length);
        const [discarded] = opponent.hand.splice(discardedIndex, 1);
        opponent.discard.push(discarded);
        appendLog(state, `${opponent.name} discards a card.`);
        break;
      }
      case "reduceEnemyNextTurnMagic":
        opponent.nextTurnMagicModifier -= effect.amount;
        appendLog(state, `${opponent.name} will have ${effect.amount} less magic next turn.`);
        break;
      case "damageEnemyHeroPerHandCard":
        damageHero(state, opponentIndex, effect.amount * player.hand.length);
        break;
      case "rearrangeFriendlyMonsters": {
        const firstLane = player.board[target.laneIndex];
        const secondLane = player.board[target.secondLaneIndex];
        [firstLane.monster, secondLane.monster] = [secondLane.monster, firstLane.monster];
        refreshDynamicAttack(state, playerIndex);
        break;
      }
      case "fullyHealHero":
        player.health = Math.max(player.health, state.definition.rules.startingHealth);
        break;
      case "handsToDeckDrawBoth":
        for (const currentPlayer of state.players) {
          currentPlayer.deck.push(...currentPlayer.hand.splice(0));
          shuffle(currentPlayer.deck, state.random);
        }
        drawCards(state, playerIndex, effect.amount);
        drawCards(state, opponentIndex, effect.amount);
        break;
      case "buffFriendlyMonsterStats":
        targetMonster.attack += effect.amount;
        targetMonster.health += effect.amount;
        refreshDynamicAttack(state, playerIndex);
        break;
      case "searchDeckForTierTwoMonster": {
        const selectedIndex = player.deck.indexOf(target.cardId);
        player.hand.push(player.deck.splice(selectedIndex, 1)[0]);
        shuffle(player.deck, state.random);
        break;
      }
      case "createLaneBlocker":
        targetLane.monster = {
          cardId: card.id,
          name: card.name,
          attack: 0,
          temporaryAttack: 0,
          health: effect.health,
          luck: 0,
          luckBonus: 0,
          dynamicAttack: 0,
          smack: null,
          smackUsed: false,
          occupiesLane: true,
          cannotGainStats: true
        };
        discardSpell = false;
        appendLog(state, `A spell occupies lane ${target.laneIndex + 1}.`);
        break;
      case "returnDiscardCardToDeck": {
        const selectedIndex = player.discard.indexOf(target.cardId);
        player.deck.push(player.discard.splice(selectedIndex, 1)[0]);
        shuffle(player.deck, state.random);
        break;
      }
      case "disableOpponentPassive":
        opponent.passiveDisabled = true;
        appendLog(state, `${opponent.name}'s character passive is disabled for the rest of the game.`);
        break;
      case "killEnemyMonster":
        damageMonsterWithOptions(state, opponentIndex, target.laneIndex,
          Math.max(1, targetMonster.health), true);
        break;
      case "protectFriendlyMonsterFromLethal":
        targetMonster.cannotBeKilled = true;
        appendLog(state, "A monster is protected from lethal damage.");
        break;
      case "buffFriendlyMonsterAttack":
        targetMonster.attack += effect.amount;
        refreshDynamicAttack(state, playerIndex);
        break;
      case "destroyEnemyBuilding": {
        const building = opponent.board[target.laneIndex].building;
        removeBuildingFromPlay(state, opponentIndex, target.laneIndex);
        opponent.discard.push(building.cardId);
        break;
      }
      case "sacrificeFriendlyMonsterForStats": {
        const sacrificed = player.board[target.laneIndex].monster;
        const recipient = player.board[target.secondLaneIndex].monster;
        recipient.attack += getMonsterAttack(sacrificed);
        recipient.health += sacrificed.health;
        damageMonsterWithOptions(state, playerIndex, target.laneIndex,
          Math.max(1, sacrificed.health), true);
        refreshDynamicAttack(state, playerIndex);
        break;
      }
      case "ignoreLuckThisTurn":
        player.ignoreLuckUntilTurn = player.turns;
        appendLog(state, `${player.name} ignores Luck effects this turn.`);
        break;
      case "preventTierTwoOpponentCards":
        opponent.tierTwoBlocked = true;
        appendLog(state, `${opponent.name} cannot play tier 2 monsters for the rest of the game.`);
        break;
      case "swapEnemyMonsters": {
        const firstLane = opponent.board[target.laneIndex];
        const secondLane = opponent.board[target.secondLaneIndex];
        [firstLane.monster, secondLane.monster] = [secondLane.monster, firstLane.monster];
        refreshDynamicAttack(state, opponentIndex);
        break;
      }
      case "returnAllDiscardToHand":
        player.hand.push(...player.discard.splice(0));
        break;
      case "copyOpponentPassive":
        player.copiedPassives.push(JSON.parse(JSON.stringify(opponent.character.passive)));
        appendLog(state, `${player.name} copies the opponent's character passive.`);
        break;
      case "copyFriendlyMonsterSmack": {
        const source = player.board[target.laneIndex].monster;
        const recipient = player.board[target.secondLaneIndex].monster;
        recipient.smack = JSON.parse(JSON.stringify(source.smack));
        recipient.smackUsed = false;
        appendLog(state, "A monster gains another monster's Smack.");
        break;
      }
      case "destroyEnemyBuildings":
        opponent.board.forEach((lane, laneIndex) => {
          if (lane.building) {
            const building = lane.building;
            removeBuildingFromPlay(state, opponentIndex, laneIndex);
            opponent.discard.push(building.cardId);
          }
        });
        refreshDynamicAttack(state, opponentIndex);
        appendLog(state, `${player.name} destroys the opponent's buildings.`);
        break;
      case "resetEnemyMonster": {
        const definitionCard = getCard(state.definition, targetMonster.cardId);
        targetMonster.attack = definitionCard.attack;
        targetMonster.temporaryAttack = 0;
        targetMonster.dynamicAttack = 0;
        targetMonster.health = definitionCard.health;
        refreshDynamicAttack(state, opponentIndex);
        appendLog(state, "A monster is reset to its printed stats.");
        break;
      }
      case "discardCardsForHeroHealth":
        target.discardCardIds.forEach((cardId) => {
          const index = player.hand.indexOf(cardId);
          player.hand.splice(index, 1);
          player.discard.push(cardId);
        });
        player.health += effect.amount * target.discardCardIds.length;
        appendLog(state, `${player.name} gains ${effect.amount * target.discardCardIds.length} health from discarded cards.`);
        break;
      default:
        throw new Error(`Unsupported spell effect: ${effect.type}`);
    }
    return discardSpell;
  }

  function getSmackCost(state, playerIndex, card) {
    const player = state.players[playerIndex];
    const discount = !player.firstSmackUsed
      ? getPlayerPassives(player)
        .filter((passive) => passive.type === "firstSmackDiscount")
        .reduce((total, passive) => total + passive.amount, 0)
      : 0;
    const laneIndex = player.board.findIndex((lane) =>
      lane.monster === card || lane.building === card
    );
    let laneAdjustment = 0;
    if (laneIndex >= 0) {
      for (const effect of getBuildingEffects(state, player.board[laneIndex].building)) {
        if (effect.type === "laneSmackCost") {
          laneAdjustment += effect.amount;
        }
      }
      for (const effect of getBuildingEffects(state, state.players[1 - playerIndex].board[laneIndex].building)) {
        if (effect.type === "opposingLaneSmackCost") {
          laneAdjustment += effect.amount;
        }
      }
    }
    return Math.max(0, card.smack.cost - discount + laneAdjustment);
  }

  function getCardCost(state, playerIndex, card) {
    const player = state.players[playerIndex];
    return card.type === "building" &&
      getPlayerPassives(player).some((passive) => passive.type === "buildingsCostZero")
      ? 0
      : card.cost;
  }

  function canSmack(state, playerIndex, laneIndex, slot) {
    if (!state || state.gameOver || state.currentPlayer !== playerIndex) {
      return false;
    }
    if (!Number.isInteger(laneIndex) || laneIndex < 0 || laneIndex >= state.definition.rules.lanes) {
      return false;
    }
    const lane = state.players[playerIndex].board[laneIndex];
    const source = slot === "building" ? lane.building : lane.monster;
    if (!source || !source.smack || !source.smack.effect || source.smackUsed) {
      return false;
    }
    const sourceMonster = slot === "building" ? null : source;
    if (!canApplyEffect(state, playerIndex, laneIndex, source.smack.effect, sourceMonster)) {
      return false;
    }
    return state.players[playerIndex].magic >= getSmackCost(state, playerIndex, source);
  }

  function activateSmack(state, playerIndex, laneIndex, slot) {
    requireActiveMatch(state);
    if (!canSmack(state, playerIndex, laneIndex, slot)) {
      throw new Error("That Smack is not ready, has no valid target, or costs more magic than you have.");
    }
    const player = state.players[playerIndex];
    const source = slot === "building"
      ? player.board[laneIndex].building
      : player.board[laneIndex].monster;
    const cost = getSmackCost(state, playerIndex, source);
    player.magic -= cost;
    player.magicSpent += cost;
    source.smackUsed = true;
    player.firstSmackUsed = true;
    applyEffect(state, playerIndex, laneIndex, source.smack.effect, slot === "building" ? null : source);
    appendLog(state, `Smack activated for ${cost} magic.`);
    return cost;
  }

  function canUseBuildingAction(state, playerIndex, laneIndex) {
    if (!state || state.gameOver || state.currentPlayer !== playerIndex ||
        !Number.isInteger(laneIndex) || laneIndex < 0 ||
        laneIndex >= state.definition.rules.lanes) {
      return false;
    }
    const player = state.players[playerIndex];
    const building = player.board[laneIndex].building;
    if (!building || building.usedThisTurn) {
      return false;
    }
    const effects = getBuildingEffects(state, building);
    if (effects.some((effect) => effect.type === "rerollDie")) {
      return !player.rerollUsed && player.magicSpent === 0;
    }
    if (effects.some((effect) => effect.type === "rearrangeLaneMonster")) {
      return Boolean(player.board[laneIndex].monster) &&
        player.board.some((lane, index) => index !== laneIndex);
    }
    if (effects.some((effect) => effect.type === "damageAnyMonster")) {
      return state.players.some((target) => target.board.some((lane) => lane.monster));
    }
    return false;
  }

  function useBuildingAction(state, playerIndex, laneIndex, targetPlayerIndex, targetLaneIndex) {
    requireActiveMatch(state);
    if (!canUseBuildingAction(state, playerIndex, laneIndex)) {
      throw new Error("That building ability is not available this turn.");
    }
    const player = state.players[playerIndex];
    const building = player.board[laneIndex].building;
    const effects = getBuildingEffects(state, building);
    if (effects.some((effect) => effect.type === "rerollDie")) {
      player.rerollUsed = true;
      building.usedThisTurn = true;
      player.roll = Math.floor(state.random() * 6) + 1;
      player.magic = calculateTurnMagic(state, playerIndex, player.roll) +
        player.turnMagicCarryover - player.magicSpent;
      appendLog(state, `${player.name} rerolls the magic die and gets ${player.roll}.`);
      return player.roll;
    }
    if (effects.some((effect) => effect.type === "rearrangeLaneMonster")) {
      if (targetPlayerIndex !== playerIndex ||
          !Number.isInteger(targetLaneIndex) || targetLaneIndex < 0 ||
          targetLaneIndex >= player.board.length || targetLaneIndex === laneIndex) {
        throw new Error("Choose another one of your lanes for the Box ability.");
      }
      const sourceLane = player.board[laneIndex];
      const targetLane = player.board[targetLaneIndex];
      [sourceLane.monster, targetLane.monster] = [targetLane.monster, sourceLane.monster];
      building.usedThisTurn = true;
      refreshDynamicAttack(state, playerIndex);
      appendLog(state, `${player.name} rearranges a monster with Box.`);
      return true;
    }
    const target = state.players[targetPlayerIndex] &&
      state.players[targetPlayerIndex].board[targetLaneIndex];
    if (!target || !target.monster ||
        !effects.some((effect) => effect.type === "damageAnyMonster")) {
      throw new Error("Choose a lane containing a monster for Windmill.");
    }
    const damageEffect = effects.find((effect) => effect.type === "damageAnyMonster");
    building.usedThisTurn = true;
    damageMonster(state, targetPlayerIndex, targetLaneIndex, damageEffect.amount);
    appendLog(state, `A building ability deals ${damageEffect.amount} damage to a monster.`);
    return true;
  }

  function resolveAttackOnLane(state, attackerIndex, laneIndex, attack) {
    const defenderIndex = 1 - attackerIndex;
    const defender = state.players[defenderIndex];
    const lane = defender.board[laneIndex];
    if (lane.monster) {
      damageMonster(state, defenderIndex, laneIndex, attack);
      return 0;
    }
    if (laneHasEffect(state, lane, "redirectEmptyLaneDamageAdjacent")) {
      const adjacentLanes = [laneIndex - 1, laneIndex + 1]
        .filter((index) => defender.board[index]);
      if (adjacentLanes.length === 0) {
        return attack;
      }
      const share = Math.floor(attack / adjacentLanes.length);
      let remainder = attack % adjacentLanes.length;
      let wizardDamage = 0;
      for (const adjacentIndex of adjacentLanes) {
        const redirectedDamage = share + (remainder > 0 ? 1 : 0);
        remainder = Math.max(0, remainder - 1);
        const adjacent = defender.board[adjacentIndex];
        if (adjacent.monster) {
          damageMonster(state, defenderIndex, adjacentIndex, redirectedDamage);
        } else {
          wizardDamage += redirectedDamage;
        }
      }
      return wizardDamage;
    }
    return attack;
  }

  function canPlayCard(state, playerIndex, handIndex, laneIndex) {
    if (!state || state.gameOver || state.currentPlayer !== playerIndex) {
      return false;
    }
    const player = state.players[playerIndex];
    if (!Number.isInteger(handIndex) || handIndex < 0 || handIndex >= player.hand.length) {
      return false;
    }
    const card = getCard(state.definition, player.hand[handIndex]);
    if (player.magic < getCardCost(state, playerIndex, card)) {
      return false;
    }
    if (card.type === "spell") {
      return laneIndex === null || laneIndex === undefined;
    }
    if (!Number.isInteger(laneIndex) || laneIndex < 0 || laneIndex >= state.definition.rules.lanes) {
      return false;
    }
    const lane = player.board[laneIndex];
    if (card.type === "monster") {
      const cardFaction = card.faction;
      const playerFaction = player.faction;
      const hasTackle = laneHasEffect(state, lane, "allowAnyFactionMonster");
      if (player.tierTwoBlocked && (card.tier || (card.evo ? 2 : 1)) >= 2) {
        return false;
      }
      if (card.evolvesFrom && !player.board.some((boardLane) =>
        boardLane.monster && boardLane.monster.cardId === card.evolvesFrom)) {
        return false;
      }
      return !lane.monster &&
        (cardFaction === "any" || cardFaction === playerFaction || hasTackle);
    }
    return card.type === "building" && !lane.building;
  }

  function playCard(state, playerIndex, handIndex, laneIndex, spellTarget) {
    requireActiveMatch(state);
    if (!canPlayCard(state, playerIndex, handIndex, laneIndex)) {
      throw new Error("That card cannot be played here or you do not have enough magic.");
    }
    const player = state.players[playerIndex];
    const cardId = player.hand[handIndex];
    const card = getCard(state.definition, cardId);
    if (card.type === "spell" && !canResolveSpell(state, playerIndex, card, spellTarget)) {
      throw new Error("Choose a valid target before playing this spell.");
    }
    const cost = getCardCost(state, playerIndex, card);
    player.magic -= cost;
    player.magicSpent += cost;
    player.hand.splice(handIndex, 1);
    appendLog(state, `${player.name} plays a card for ${cost} magic.`);

    if (card.type === "spell") {
      const opponent = state.players[1 - playerIndex];
      let blocked = false;
      if (opponent.spellBlock) {
        const block = opponent.spellBlock;
        opponent.spellBlock = null;
        blocked = block.willBlock;
        if (blocked) {
          appendLog(state, `${opponent.name}'s spell block prevents the spell.`);
        }
      }
      const discardSpell = blocked
        ? true
        : applySpellEffect(state, playerIndex, card, spellTarget || {});
      if (discardSpell) {
        player.discard.push(card.id);
      }
      return;
    }

    const lane = player.board[laneIndex];
    if (card.type === "monster") {
      const passiveLuckBonus = getPlayerPassives(player)
        .filter((passive) => passive.type === "bonusMonsterLuckOnPlay")
        .reduce((total, passive) => total + passive.amount, 0);
      lane.monster = {
        cardId: card.id,
        name: card.name,
        attack: card.attack,
        temporaryAttack: 0,
        health: card.health,
        luck: card.luck || 0,
        luckBonus: passiveLuckBonus,
        dynamicAttack: 0,
        smack: card.smack || null,
        smackUsed: false
      };
      applyLaneHealthEffects(state, playerIndex, laneIndex, lane.monster);
      applyBuildingAura(player, laneIndex);
      if (card.onPlay) {
        applyEffect(state, playerIndex, laneIndex, card.onPlay, lane.monster);
      }
      refreshDynamicAttack(state, playerIndex);
    } else {
      lane.building = {
        cardId: card.id,
        name: card.name,
        aura: card.aura || { attack: 0, health: 0 },
        effects: card.effects || [],
        smack: card.smack || null,
        smackUsed: false,
        usedThisTurn: false,
        auraApplied: false
      };
      applyBuildingEntryEffects(state, playerIndex, laneIndex, card);
      applyBuildingAura(player, laneIndex);
    }
  }

  function endTurn(state) {
    requireActiveMatch(state);
    const playerIndex = state.currentPlayer;
    const opponentIndex = 1 - playerIndex;
    const player = state.players[playerIndex];
    if (state.turnNumber > 1 && !player.hasDrawnThisTurn) {
      throw new Error("Draw a card from your deck before ending your turn.");
    }
    if (state.turnNumber === 1) {
      appendLog(state, `${player.name} ends the first turn. Combat is held so the other player can set up.`);
    } else {
      appendLog(state, `${player.name} ends the turn. Combat begins.`);
      let wizardDamage = 0;
      for (let laneIndex = 0; laneIndex < player.board.length; laneIndex += 1) {
        const monster = player.board[laneIndex].monster;
        if (!monster) {
          continue;
        }
        if (monster.skipAttackNextTurn) {
          monster.skipAttackNextTurn = false;
          appendLog(state, "A monster cannot attack this turn.");
          continue;
        }
        const attack = getMonsterAttack(monster);
        wizardDamage += resolveAttackOnLane(state, playerIndex, laneIndex, attack);
        appendLog(state, `A monster attacks for ${attack}.`);
      }
      if (wizardDamage > 0) {
        const ufoLane = state.players[opponentIndex].board.findIndex((lane) =>
          lane.monster && laneHasEffect(state, lane, "redirectUnblockedDamageToLaneMonster")
        );
        if (ufoLane >= 0) {
          damageMonster(state, opponentIndex, ufoLane, wizardDamage);
          appendLog(state, `UFO redirects ${wizardDamage} unblocked damage to its monster.`);
        } else {
          damageHero(state, opponentIndex, wizardDamage);
        }
      }
    }
    player.ignoreLuckUntilTurn = 0;
    if (!state.gameOver) {
      const nextPlayerIndex = player.extraTurnsPending > 0
        ? playerIndex
        : opponentIndex;
      if (nextPlayerIndex === playerIndex) {
        player.extraTurnsPending -= 1;
      }
      beginTurn(state, nextPlayerIndex);
    }
  }

  return {
    activateSmack,
    beginTurn,
    canDrawTurnCard,
    canPlayCard,
    canSmack,
    canUseBuildingAction,
    createMatch,
    drawCards,
    drawTurnCard,
    endTurn,
    getCard,
    getCardCost,
    getFaction,
    getMonsterAttack,
    getSmackCost,
    getCardTier,
    playCard,
    useBuildingAction,
    validateDeckList,
    validateDeck
  };
});
