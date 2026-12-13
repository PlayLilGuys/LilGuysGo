(function () {
  "use strict";

  const elements = {
    setup: document.getElementById("setup"),
    match: document.getElementById("match"),
    matchHud: document.getElementById("match-hud"),
    entryScreen: document.getElementById("entry-screen"),
    accountForm: document.getElementById("account-form"),
    accountLogin: document.getElementById("account-login"),
    accountStarter: document.getElementById("account-starter"),
    accountReady: document.getElementById("account-ready"),
    accountUsername: document.getElementById("account-username"),
    accountPassword: document.getElementById("account-password"),
    accountRegister: document.getElementById("account-register"),
    accountLogout: document.getElementById("account-logout"),
    accountWelcome: document.getElementById("account-welcome"),
    accountError: document.getElementById("account-error"),
    collectionModal: document.getElementById("collection-modal"),
    collectionCards: document.getElementById("collection-cards"),
    collectionDetails: document.getElementById("collection-details"),
    collectionClose: document.getElementById("collection-close"),
    playerOneFaction: document.getElementById("player-one-faction"),
    playerTwoFaction: document.getElementById("player-two-faction"),
    playerOneCharacter: document.getElementById("player-one-character"),
    playerTwoCharacter: document.getElementById("player-two-character"),
    playerOneDetails: document.getElementById("player-one-details"),
    playerTwoDetails: document.getElementById("player-two-details"),
    playerOneDeck: document.getElementById("player-one-deck"),
    playerTwoDeck: document.getElementById("player-two-deck"),
    startMatch: document.getElementById("start-match"),
    setupError: document.getElementById("setup-error"),
    activePlayer: document.getElementById("active-player"),
    turnLabel: document.getElementById("turn-label"),
    turnInstruction: document.getElementById("turn-instruction"),
    board: document.getElementById("board"),
    handTitle: document.getElementById("hand-title"),
    handCount: document.getElementById("hand-count"),
    hand: document.getElementById("hand"),
    activePlayerInfo: document.getElementById("active-player-info"),
    opponentInfo: document.getElementById("opponent-info"),
    characterPanel: document.getElementById("character-panel"),
    deckCount: document.getElementById("deck-count"),
    discardCount: document.getElementById("discard-count"),
    drawDeck: document.getElementById("draw-deck"),
    drawHint: document.getElementById("draw-hint"),
    rollDice: document.getElementById("roll-dice"),
    useSmack: document.getElementById("use-smack"),
    endTurn: document.getElementById("end-turn"),
    newMatch: document.getElementById("new-match"),
    gameMessage: document.getElementById("game-message"),
    cardPreview: document.getElementById("card-preview"),
    winnerBanner: document.getElementById("winner-banner"),
    battleLog: document.getElementById("battle-log"),
    diceContainer: document.getElementById("dice-container"),
    dice: document.getElementById("dice"),
    diceResult: document.getElementById("dice-result"),
    deckBuilderModal: document.getElementById("deck-builder-modal"),
    deckBuilderTitle: document.getElementById("deck-builder-title"),
    deckBuilderFaction: document.getElementById("deck-builder-faction"),
    deckBuilderCounter: document.getElementById("deck-builder-counter"),
    deckBuilderCards: document.getElementById("deck-builder-cards"),
    deckBuilderError: document.getElementById("deck-builder-error"),
    deckBuilderReset: document.getElementById("deck-builder-reset"),
    deckBuilderCancel: document.getElementById("deck-builder-cancel"),
    deckBuilderConfirm: document.getElementById("deck-builder-confirm"),
    smackModal: document.getElementById("smack-modal"),
    smackOptions: document.getElementById("smack-options"),
    closeSmack: document.getElementById("close-smack"),
    spellModal: document.getElementById("spell-modal"),
    spellModalTitle: document.getElementById("spell-modal-title"),
    spellModalHint: document.getElementById("spell-modal-hint"),
    spellOptions: document.getElementById("spell-options"),
    confirmSpellChoice: document.getElementById("confirm-spell-choice"),
    cancelSpellChoice: document.getElementById("cancel-spell-choice"),
    modalBackdrop: document.getElementById("modal-backdrop"),
    loadError: document.getElementById("load-error"),
    lobby: document.getElementById("lobby"),
    lobbyMenu: document.getElementById("lobby-menu"),
    lobbyRoom: document.getElementById("lobby-room"),
    lobbyStatus: document.getElementById("lobby-status"),
    lobbyError: document.getElementById("lobby-error"),
    createRoom: document.getElementById("create-room"),
    joinRoom: document.getElementById("join-room"),
    leaveRoom: document.getElementById("leave-room"),
    playLocal: document.getElementById("play-local"),
    roomCodeInput: document.getElementById("room-code-input"),
    roomCodeDisplay: document.getElementById("room-code-display"),
    playerTwoCard: document.getElementById("player-two-card"),
    playerOneTitle: document.getElementById("player-one-title"),
    setupStatus: document.getElementById("setup-status"),
    netBanner: document.getElementById("net-banner")
  };

  let definition;
  let state;
  let account = null;
  let accountBusy = false;
  let selectedHandIndex = null;
  let previewTarget = null;
  let draggedHandIndex = null;
  let turnRevealed = false;
  let isRolling = false;
  let customDecks = [null, null];
  let deckBuilderPlayer = null;
  let deckBuilderCounts = new Map();
  let pendingBuildingAction = null;
  let pendingSpell = null;
  let spellChoiceMode = null;
  const BaseGame = window.CardGame;
  const net = {
    mode: "local",
    socket: null,
    seat: 0,
    code: null,
    token: null,
    leaving: false,
    reconnectTimer: null,
    reconnectAttempts: 0,
    matchStarted: false
  };
  const sendAction = (name, args) => {
    netSend({ type: "action", name, args });
    return 1;
  };
  // Online, every state change is a request to the server; the replica only
  // changes when the server's snapshot arrives. Local play runs the engine directly.
  const CardGame = Object.assign({}, BaseGame, {
    playCard: (s, ...args) => net.mode === "online" ? sendAction("playCard", args) : BaseGame.playCard(s, ...args),
    activateSmack: (s, ...args) => net.mode === "online" ? sendAction("activateSmack", args) : BaseGame.activateSmack(s, ...args),
    useBuildingAction: (s, ...args) => net.mode === "online" ? sendAction("useBuildingAction", args) : BaseGame.useBuildingAction(s, ...args),
    drawTurnCard: (s, ...args) => net.mode === "online" ? sendAction("drawTurnCard", args) : BaseGame.drawTurnCard(s, ...args)
  });
  const factionById = new Map();
  const characterById = new Map();
  const cardById = new Map();
  const diceRotations = {
    1: "rotateX(0deg) rotateY(0deg)",
    2: "rotateX(0deg) rotateY(180deg)",
    3: "rotateX(0deg) rotateY(-90deg)",
    4: "rotateX(0deg) rotateY(90deg)",
    5: "rotateX(-90deg) rotateY(0deg)",
    6: "rotateX(90deg) rotateY(0deg)"
  };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
  }

  async function accountRequest(path, body) {
    const options = body === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    };
    const response = await fetch(path, options);
    if (!response.headers.get("content-type")?.includes("application/json")) {
      throw new Error("The account service is unavailable. Start the game server and try again.");
    }
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || `Account request failed (HTTP ${response.status}).`);
    }
    return result;
  }

  function displayAccount(user) {
    account = user;
    const ready = Boolean(user && user.starterCompleted);
    elements.accountLogin.hidden = Boolean(user);
    elements.accountStarter.hidden = !user || ready;
    elements.accountReady.hidden = !ready;
    elements.accountLogout.hidden = !user;
    elements.accountForm.classList.toggle("is-ready", ready);
    elements.accountWelcome.textContent = user ? `Welcome, ${user.username}` : "";
    elements.accountPassword.value = "";
    customDecks = [null, null];
    if (definition) {
      renderFactionChoices();
    }
  }

  async function performAccountAction(path, body) {
    if (accountBusy) {
      return;
    }
    accountBusy = true;
    elements.accountError.textContent = "";
    for (const button of elements.accountForm.querySelectorAll("button")) {
      button.disabled = true;
    }
    try {
      const result = await accountRequest(path, body);
      displayAccount(result.user);
    } catch (error) {
      elements.accountError.textContent = error.message;
    } finally {
      accountBusy = false;
      for (const button of elements.accountForm.querySelectorAll("button")) {
        button.disabled = false;
      }
    }
  }

  function validateOwnership(characterId, cards) {
    if (!account || !account.starterCompleted) {
      return "Log in and choose a starter deck first.";
    }
    if (!account.collection.wizards.includes(characterId)) {
      return "You do not own that wizard.";
    }
    const counts = deckCountsFromList(cards);
    for (const [id, count] of counts) {
      if (count > (account.collection.cards[id] || 0)) {
        return "Your deck contains cards you do not own.";
      }
    }
    return "";
  }

  function openCollection() {
    if (!account || !account.starterCompleted) {
      return;
    }
    const wizards = account.collection.wizards.map((id) => ({
      kind: "wizard", id, count: 1, data: characterById.get(id)
    }));
    const cards = Object.entries(account.collection.cards).flatMap(([id, count]) => {
      const variants = (account.collection.variants || []).filter((variant) => variant.id === id);
      const items = variants.map((variant) => ({
        kind: "card", id, count: variant.count, rarity: variant.rarity, data: cardById.get(id)
      }));
      const unspecified = count - variants.reduce((sum, variant) => sum + variant.count, 0);
      if (unspecified > 0) {
        items.push({ kind: "card", id, count: unspecified, rarity: null, data: cardById.get(id) });
      }
      return items;
    });
    const items = [...wizards, ...cards];
    elements.collectionCards.innerHTML = items.map((item, index) => {
      const name = item.data ? item.data.name : item.id;
      const image = item.data && item.data.art
        ? `<img src="${escapeHtml(item.data.art)}" alt="">`
        : "";
      const rarity = item.rarity || (item.data && item.data.rarity) || "Unspecified";
      return `<button type="button" class="collection-card" data-collection-index="${index}" aria-label="${escapeHtml(name)}, ${escapeHtml(rarity)}">
        ${image}<span>${escapeHtml(name)} ×${item.count}</span></button>`;
    }).join("");
    elements.collectionCards.onclick = (event) => {
      const button = event.target.closest("[data-collection-index]");
      if (!button) return;
      const item = items[Number(button.dataset.collectionIndex)];
      const card = item.data;
      if (!card) {
        elements.collectionDetails.textContent = `Card details unavailable: ${item.id}`;
        return;
      }
      const image = card.art ? `<img src="${escapeHtml(card.art)}" alt="">` : "";
      elements.collectionDetails.innerHTML = `${image}<h3>${escapeHtml(card.name)}</h3>
        <p>Type: ${escapeHtml(item.kind === "wizard" ? "Wizard" : card.type)}</p>
        <p>Rarity: ${escapeHtml(item.rarity || card.rarity || "Unspecified")}</p>
        <p>Owned: ${item.count}</p>
        ${card.cost === undefined ? "" : `<p>Cost: ${escapeHtml(card.cost)}</p>`}
        ${card.attack === undefined ? "" : `<p>Attack: ${escapeHtml(card.attack)}</p>`}
        ${card.health === undefined ? "" : `<p>Health: ${escapeHtml(card.health)}</p>`}
        <p>${escapeHtml(card.description || "")}</p>`;
    };
    elements.collectionDetails.textContent = "Select a card.";
    elements.entryScreen.hidden = true;
    elements.collectionModal.hidden = false;
    elements.collectionClose.focus();
  }

  function closeCollection() {
    elements.collectionModal.hidden = true;
    elements.entryScreen.hidden = false;
    sceneView.closeStorage();
  }

  function activePlayerIndex() {
    return state.currentPlayer;
  }

  function activePlayer() {
    return state.players[activePlayerIndex()];
  }

  // Online, state.currentPlayer is always the local seat (the near side);
  // turnPlayer is whose turn it really is.
  function turnPlayerIndex() {
    return net.mode === "online" ? state.turnPlayer : state.currentPlayer;
  }

  function isMyTurn() {
    return turnPlayerIndex() === state.currentPlayer;
  }

  function wizardHue(characterId) {
    let hash = 0;
    for (const character of String(characterId)) {
      hash = (hash * 31 + character.charCodeAt(0)) % 360;
    }
    return hash;
  }

  function renderFactionChoices() {
    const optionMarkup = definition.factions.map((faction) =>
      `<option value="${escapeHtml(faction.id)}">${escapeHtml(faction.name)}</option>`
    ).join("");
    const characterMarkup = definition.characters.map((character) =>
      `<option value="${escapeHtml(character.id)}">${escapeHtml(character.name)}</option>`
    ).join("");
    elements.playerOneFaction.innerHTML = optionMarkup;
    elements.playerTwoFaction.innerHTML = optionMarkup;
    elements.playerOneCharacter.innerHTML = definition.characters
      .filter((character) => account && account.collection.wizards.includes(character.id))
      .map((character) => `<option value="${escapeHtml(character.id)}">${escapeHtml(character.name)}</option>`)
      .join("");
    elements.playerTwoCharacter.innerHTML = characterMarkup;
    elements.playerTwoFaction.selectedIndex = Math.min(1, definition.factions.length - 1);
    elements.playerTwoCharacter.selectedIndex = Math.min(1, definition.characters.length - 1);
    if (account && account.deck) {
      elements.playerOneFaction.value = account.deck.faction;
      customDecks[0] = { factionId: account.deck.faction, cards: account.deck.cards.slice() };
    }
    updateFactionDetails();
  }

  function updateFactionDetails() {
    const firstCharacter = characterById.get(elements.playerOneCharacter.value);
    const secondCharacter = characterById.get(elements.playerTwoCharacter.value);
    if (!firstCharacter || !secondCharacter) {
      return;
    }
    const renderWizardPreview = (character) => {
      return character.art
        ? `<img class="character-choice-art" src="${escapeHtml(character.art)}" alt="">`
        : "";
    };
    elements.playerOneDetails.innerHTML = renderWizardPreview(firstCharacter);
    elements.playerTwoDetails.innerHTML = renderWizardPreview(secondCharacter);
    renderDeckSummaries();
  }

  function factionForPlayerIndex(playerIndex) {
    return playerIndex === 0 ? elements.playerOneFaction.value : elements.playerTwoFaction.value;
  }

  function characterForPlayerIndex(playerIndex) {
    return playerIndex === 0 ? elements.playerOneCharacter.value : elements.playerTwoCharacter.value;
  }

  function factionDeckList(factionId) {
    return factionById.get(factionId).deck.flatMap((entry) => Array(entry.count).fill(entry.card));
  }

  function factionCardPool(factionId, characterId, allowOtherFactionMonsters) {
    const character = characterById.get(characterId);
    const ignoresMonsterFactions = character &&
      character.passive.type === "ignoreMonsterFactions";
    return definition.cards.filter((card) =>
      card.faction === factionId || card.faction === "any" ||
      ((ignoresMonsterFactions || allowOtherFactionMonsters) && card.type === "monster")
    );
  }

  function selectedDeck(playerIndex) {
    const factionId = factionForPlayerIndex(playerIndex);
    const customDeck = customDecks[playerIndex];
    if (customDeck && customDeck.factionId === factionId) {
      return customDeck.cards.slice();
    }
    if (playerIndex === 0 && account && !account.isDev) {
      return account.deck && account.deck.faction === factionId ? account.deck.cards.slice() : [];
    }
    return factionDeckList(factionId);
  }

  function renderDeckSummaries() {
    [0, 1].forEach((playerIndex) => {
      const customDeck = customDecks[playerIndex];
      const factionId = factionForPlayerIndex(playerIndex);
      const hasCustomDeck = customDeck && customDeck.factionId === factionId;
      const deck = selectedDeck(playerIndex);
      const button = playerIndex === 0 ? elements.playerOneDeck : elements.playerTwoDeck;
      button.textContent = `Edit deck (${deck.length}/${definition.rules.deckSize})`;
      button.title = hasCustomDeck ? "Edit custom deck" : "Edit faction deck";
    });
  }

  function deckCountsFromList(cardIds) {
    const counts = new Map();
    cardIds.forEach((cardId) => counts.set(cardId, (counts.get(cardId) || 0) + 1));
    return counts;
  }

  function deckBuilderList() {
    return Array.from(deckBuilderCounts.entries())
      .flatMap(([cardId, count]) => Array(count).fill(cardId));
  }

  function renderDeckBuilder() {
    const playerIndex = deckBuilderPlayer;
    const factionId = factionForPlayerIndex(playerIndex);
    const characterId = characterForPlayerIndex(playerIndex);
    const character = characterById.get(characterId);
    const ignoresMonsterFactions = character.passive.type === "ignoreMonsterFactions";
    const faction = factionById.get(factionId);
    const hasTackleShop = deckBuilderCounts.has("building-tackle-shop");
    const cardsById = new Map(
      factionCardPool(factionId, characterId, hasTackleShop).map((card) => [card.id, card])
    );
    for (const cardId of deckBuilderCounts.keys()) {
      if (!cardsById.has(cardId) && cardById.has(cardId)) {
        cardsById.set(cardId, cardById.get(cardId));
      }
    }
    const cards = Array.from(cardsById.values()).filter((card) =>
      playerIndex !== 0 || !account || account.isDev || (account.collection.cards[card.id] || 0) > 0
    );
    const total = deckBuilderList().length;
    const maxCopies = cardsById.size < definition.rules.deckSize
      ? definition.rules.deckSize
      : definition.rules.maxCopies;
    const maxed = total >= definition.rules.deckSize;
    elements.deckBuilderTitle.textContent = net.mode === "online" ? "Your deck" : `Player ${playerIndex + 1}'s deck`;
    elements.deckBuilderFaction.textContent = faction.name;
    elements.deckBuilderCounter.textContent = `${total} / ${definition.rules.deckSize}`;
    elements.deckBuilderCounter.classList.toggle("complete", total === definition.rules.deckSize);
    elements.deckBuilderCards.innerHTML = cards.map((card) => {
      const count = deckBuilderCounts.get(card.id) || 0;
      const owned = playerIndex === 0 && account && !account.isDev
        ? account.collection.cards[card.id] || 0 : Infinity;
      const needsTackleShop = card.type === "monster" && card.faction !== factionId &&
        card.faction !== "any" && !ignoresMonsterFactions && !hasTackleShop;
      const factionLocked = card.faction !== factionId && card.faction !== "any" &&
        !(card.type === "monster" && (ignoresMonsterFactions || hasTackleShop));
      const artwork = card.art
        ? `<img class="deck-builder-card-art" src="${escapeHtml(card.art)}" alt="">`
        : `<span class="deck-builder-card-placeholder" aria-hidden="true">${escapeHtml(card.type)}</span>`;
      return `<article class="deck-builder-card">
        <div class="deck-builder-card-preview">${artwork}</div>
        <div class="deck-quantity">
          <button type="button" data-deck-action="remove" data-card-id="${escapeHtml(card.id)}"
            aria-label="Remove one ${escapeHtml(card.name)}" ${count === 0 ? "disabled" : ""}>−</button>
          <output aria-label="${escapeHtml(card.name)} count">${count}</output>
          <button type="button" data-deck-action="add" data-card-id="${escapeHtml(card.id)}"
            aria-label="Add one ${escapeHtml(card.name)}" ${count >= owned || count >= maxCopies || maxed || factionLocked || needsTackleShop ? "disabled" : ""}>+</button>
        </div>
      </article>`;
    }).join("");
    elements.deckBuilderConfirm.disabled = total !== definition.rules.deckSize;
    elements.deckBuilderError.textContent = "";
  }

  function openDeckBuilder(playerIndex) {
    deckBuilderPlayer = playerIndex;
    deckBuilderCounts = deckCountsFromList(selectedDeck(playerIndex));
    renderDeckBuilder();
    elements.deckBuilderModal.hidden = false;
    elements.modalBackdrop.hidden = false;
  }

  function closeDeckBuilder() {
    elements.deckBuilderModal.hidden = true;
    elements.modalBackdrop.hidden = true;
    deckBuilderPlayer = null;
    deckBuilderCounts = new Map();
  }

  function showActionError(error) {
    elements.gameMessage.textContent = error instanceof Error ? error.message : String(error);
    elements.gameMessage.classList.add("show");
  }

  function startMatch() {
    elements.setupError.textContent = "";
    if (net.mode === "online") {
      submitOnlineSetup();
      return;
    }
    try {
      const factions = [elements.playerOneFaction.value, elements.playerTwoFaction.value];
      const characters = [elements.playerOneCharacter.value, elements.playerTwoCharacter.value];
      const decks = [selectedDeck(0), selectedDeck(1)];
      const ownershipError = validateOwnership(characters[0], decks[0]);
      if (ownershipError) {
        throw new Error(ownershipError);
      }
      for (let index = 0; index < factions.length; index += 1) {
        const errors = CardGame.validateDeckList(
          definition,
          factions[index],
          decks[index],
          characters[index]
        );
        if (errors.length) {
          throw new Error(`Player ${index + 1} deck: ${errors.join(" ")}`);
        }
      }
      state = CardGame.createMatch(definition, { factions, characters, decks });
      selectedHandIndex = null;
      draggedHandIndex = null;
      turnRevealed = false;
      isRolling = false;
      elements.setup.hidden = true;
      elements.match.hidden = false;
      elements.matchHud.hidden = false;
      elements.gameMessage.textContent = "";
      elements.gameMessage.classList.remove("show");
      render();
    } catch (error) {
      elements.setupError.textContent = error.message;
    }
  }

  function changeMatch() {
    if (net.mode === "online") {
      leaveOnlineRoom();
      return;
    }
    state = null;
    selectedHandIndex = null;
    draggedHandIndex = null;
    turnRevealed = false;
    elements.match.hidden = true;
    elements.matchHud.hidden = true;
    elements.setup.hidden = false;
    elements.setupError.textContent = "";
    elements.gameMessage.textContent = "";
    elements.gameMessage.classList.remove("show");
  }

  let sceneView = null;

  async function loadSceneView() {
    try {
      const { createSceneView } = await import("./scene-view.js");
      sceneView = await createSceneView(() => {
        elements.entryScreen.hidden = true;
        showLobby();
      }, openCollection, () => Boolean(definition && account && account.starterCompleted && !accountBusy));
      if (state) {
        sceneView.setOpponentCharacter(state.players[1 - state.currentPlayer].character.id);
      }
    } catch (error) {
      elements.loadError.textContent = `Could not load the 3D tabletop: ${error.message}`;
    }
  }

  function renderCardFace(card, player, laneIndex, slotType) {
    const definitionCard = cardById.get(card.cardId);
    const isMonster = definitionCard.type === "monster" || card.occupiesLane;
    const cardClass = isMonster ? "played-card monster-card" : "played-card building-card";
    const artMarkup = definitionCard.art
      ? `<img src="${escapeHtml(definitionCard.art)}" alt="">`
      : `<span class="played-art-label">${escapeHtml(definitionCard.type)}</span>`;
    return `<article class="${cardClass}">
      <div class="played-card-art">${artMarkup}</div>
    </article>`;
  }

  function closePreview() {
    if (!previewTarget) {
      return;
    }
    if (previewTarget.kind === "hand") {
      selectedHandIndex = null;
    }
    previewTarget = null;
    render();
  }

  function renderPreview() {
    const target = previewTarget;
    let card = null;
    let actions = "";
    if (target && state) {
      if (target.kind === "hand") {
        const cardId = selectedHandIndex === target.handIndex ? activePlayer().hand[target.handIndex] : null;
        card = cardId ? cardById.get(cardId) : null;
      } else {
        const boardCard = state.players[target.playerIndex].board[target.laneIndex][target.slotType];
        card = boardCard ? cardById.get(boardCard.cardId) : null;
        if (boardCard && target.playerIndex === state.currentPlayer && turnRevealed && !state.gameOver) {
          const { playerIndex, laneIndex, slotType } = target;
          if (boardCard.smack && boardCard.smack.effect && CardGame.canSmack(state, playerIndex, laneIndex, slotType)) {
            actions += `<button class="card-smack" type="button" data-smack-player="${playerIndex}" data-smack-lane="${laneIndex}" data-smack-slot="${slotType}">Smack · ${CardGame.getSmackCost(state, playerIndex, boardCard)} magic</button>`;
          }
          const buildingAction = slotType === "building"
            ? (card.effects || []).find((effect) =>
              ["rerollDie", "rearrangeLaneMonster", "damageAnyMonster"].includes(effect.type))
            : null;
          if (buildingAction && CardGame.canUseBuildingAction(state, playerIndex, laneIndex)) {
            const label = buildingAction.type === "rerollDie" ? "Reroll die"
              : buildingAction.type === "rearrangeLaneMonster" ? "Rearrange monsters" : "Deal 2 damage";
            actions += `<button class="card-smack card-building-action" type="button" data-building-player="${playerIndex}" data-building-lane="${laneIndex}" data-building-action="${escapeHtml(buildingAction.type)}">${label}</button>`;
          }
        }
      }
    }
    if (!card || !card.art) {
      previewTarget = null;
      elements.cardPreview.hidden = true;
      elements.cardPreview.innerHTML = "";
      return;
    }
    elements.cardPreview.innerHTML = `<img src="${escapeHtml(card.art)}" alt="${escapeHtml(card.name)}">${actions ? `<div class="card-preview-actions">${actions}</div>` : ""}`;
    elements.cardPreview.hidden = false;
    elements.cardPreview.querySelector("img").addEventListener("click", closePreview);
    elements.cardPreview.querySelectorAll(".card-smack").forEach((button) => {
      button.addEventListener("click", button.classList.contains("card-building-action")
        ? handleBuildingActionClick
        : handleSmackClick);
    });
  }

  function canDropToSlot(playerIndex, laneIndex, slotType, handIndex) {
    if (!state || !turnRevealed || state.gameOver || state.currentPlayer !== playerIndex) {
      return false;
    }
    const cardId = state.players[playerIndex].hand[handIndex];
    if (!cardId) {
      return false;
    }
    const card = cardById.get(cardId);
    return card && card.type === slotType &&
      CardGame.canPlayCard(state, playerIndex, handIndex, laneIndex);
  }

  function renderSlot(playerIndex, laneIndex, slotType) {
    const player = state.players[playerIndex];
    const card = player.board[laneIndex][slotType];
    const isActive = playerIndex === state.currentPlayer;
    const placeholder = slotType === "monster" ? "Monster" : "Building";
    const content = card
      ? renderCardFace(card, player, laneIndex, slotType)
      : `<span class="slot-label">${placeholder}</span>`;
    return `<div class="card-slot ${slotType}-slot${card ? " occupied" : " slot-label"}"
      data-player-index="${playerIndex}" data-lane-index="${laneIndex}" data-slot-type="${slotType}"
      data-player-side="${isActive ? "active" : "opponent"}" aria-label="${escapeHtml(player.name)} lane ${laneIndex + 1} ${slotType}">
      ${content}
    </div>`;
  }

  function renderLaneStats(playerIndex, laneIndex) {
    const monster = state.players[playerIndex].board[laneIndex].monster;
    if (!monster) {
      return "";
    }
    return `<div class="lane-stats" aria-label="Monster attack ${CardGame.getMonsterAttack(monster)}, health ${monster.health}">
      <span class="lane-stat attack-stat" title="Attack">${CardGame.getMonsterAttack(monster)}</span>
      <span class="lane-stat health-stat" title="Health">${Math.max(0, monster.health)}</span>
    </div>`;
  }

  function renderPlayerRow(playerIndex, side, laneIndex) {
    const player = state.players[playerIndex];
    return `<div class="player-area ${side}-area" data-player-index="${playerIndex}">
      <div class="row-label">${side === "opponent" ? "OPPONENT" : "YOU"}</div>
      <div class="lane-cards">
        ${renderSlot(playerIndex, laneIndex, "building")}
        ${renderSlot(playerIndex, laneIndex, "monster")}
        ${renderLaneStats(playerIndex, laneIndex)}
      </div>
    </div>`;
  }

  function renderBoard() {
    const currentIndex = state.currentPlayer;
    const opponentIndex = 1 - currentIndex;
    elements.board.innerHTML = state.players[0].board.map((_, laneIndex) => `
      <section class="lane" data-lane-index="${laneIndex}">
        <h3 class="lane-header">Lane ${laneIndex + 1}</h3>
        ${renderPlayerRow(opponentIndex, "opponent", laneIndex)}
        <div class="lane-divider"><span>VS</span></div>
        ${renderPlayerRow(currentIndex, "active", laneIndex)}
      </section>
    `).join("");
    elements.board.querySelectorAll(".card-slot").forEach((slot) => {
      slot.addEventListener("dragover", handleSlotDragOver);
      slot.addEventListener("dragleave", handleSlotDragLeave);
      slot.addEventListener("drop", handleSlotDrop);
      slot.addEventListener("click", handleSlotClick);
    });
    elements.board.querySelectorAll(".player-area").forEach((row) => {
      row.addEventListener("dragover", handleSpellTargetDragOver);
      row.addEventListener("dragleave", handleSpellTargetDragLeave);
      row.addEventListener("drop", handleSpellTargetDrop);
    });
    elements.board.querySelectorAll(".card-smack").forEach((button) => {
      if (button.classList.contains("card-building-action")) {
        button.addEventListener("click", handleBuildingActionClick);
      } else {
        button.addEventListener("click", handleSmackClick);
      }
    });
  }

  function renderPlayerInfo(playerIndex, isActive) {
    const player = state.players[playerIndex];
    const magicCount = isActive && !turnRevealed ? 0 : Math.max(0, Math.floor(player.magic));
    const magic = magicCount
      ? `<span class="magic-icons">${'<img src="assets/PNG/magic.png" alt="">'.repeat(magicCount)}</span>`
      : "<strong>—</strong>";
    return `<div class="player-info ${isActive ? "player1-info" : "player2-info"}" style="--wiz-hue:${wizardHue(player.character.id)}">
      ${player.character.art ? `<img class="player-avatar" src="${escapeHtml(player.character.art)}" alt="">` : ""}
      <div class="player-info-content">
        <div class="player-info-title">${escapeHtml(player.name)}</div>
        <div class="wizard-stats">
          <div class="stat health"><span>Wiz Health</span><span class="health-blocks" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.ceil(Math.max(0, player.health) / 3) ? "full" : ""}"></i>`).join("")}</span><strong>${Math.max(0, player.health)}</strong></div>
          <div class="stat magic" role="img" aria-label="Magic: ${magicCount}">${magic}</div>
          <div class="stat hand-count"><span>Cards</span><strong>${player.hand.length}</strong></div>
        </div>
      </div>
      ${!isActive ? `<div class="opponent-card-count" aria-label="Opponent cards: ${player.hand.length}">
        <img src="art/card-back.png" alt="">
        <span>${player.hand.length}</span>
      </div>` : ""}
    </div>`;
  }

  function renderRightPanel() {
    const player = activePlayer();
    const opponentIndex = 1 - state.currentPlayer;
    elements.opponentInfo.dataset.playerIndex = String(opponentIndex);
    elements.activePlayerInfo.dataset.playerIndex = String(state.currentPlayer);
    elements.opponentInfo.innerHTML = renderPlayerInfo(opponentIndex, false);
    if (sceneView) {
      sceneView.setOpponentCharacter(state.players[opponentIndex].character.id);
    }
    elements.activePlayerInfo.innerHTML = renderPlayerInfo(state.currentPlayer, true);
    elements.characterPanel.innerHTML = `
      ${player.character.art
        ? `<img class="character-panel-art" src="${escapeHtml(player.character.art)}" alt="Wizard card">`
        : ""}
      `;
    elements.deckCount.textContent = player.deck.length;
    elements.discardCount.textContent = player.discard.length;
    const canDraw = turnRevealed && CardGame.canDrawTurnCard(state, state.currentPlayer);
    elements.drawDeck.disabled = state.gameOver || !canDraw;
    elements.drawDeck.setAttribute("aria-label", canDraw
      ? `Draw a card, ${player.deck.length} cards in deck`
      : `Draw pile, ${player.deck.length} cards`);
    elements.drawHint.textContent = state.turnNumber === 1
      ? "No draw"
      : !isMyTurn()
        ? "Opponent's turn"
        : !turnRevealed
        ? "Roll first"
        : player.hasDrawnThisTurn
          ? "Drawn"
          : "Draw one";
    const canSmack = turnRevealed && player.board.some((lane, index) =>
      (lane.monster && CardGame.canSmack(state, state.currentPlayer, index, "monster")) ||
      (lane.building && CardGame.canSmack(state, state.currentPlayer, index, "building"))
    );
    elements.useSmack.disabled = state.gameOver || !turnRevealed || !canSmack;
    elements.rollDice.disabled = state.gameOver || turnRevealed || isRolling || !isMyTurn();
    const needsDraw = state.turnNumber > 1 && !player.hasDrawnThisTurn;
    elements.endTurn.disabled = state.gameOver || !turnRevealed || isRolling || needsDraw;
  }

  function renderCard(card, index) {
    const cost = CardGame.getCardCost(state, state.currentPlayer, card);
    const selected = index === selectedHandIndex;
    const artMarkup = card.art
      ? `<img src="${escapeHtml(card.art)}" alt="">`
      : `<span class="hand-card-placeholder">${escapeHtml(card.type)}</span>`;
    return `<button class="card hand-card${selected ? " selected" : ""}" type="button"
      draggable="${turnRevealed && !state.gameOver}" data-hand-index="${index}"
    aria-label="${escapeHtml(card.name)}, ${card.type}, ${cost} magic">
      <span class="hand-card-art">${artMarkup}</span>
    </button>`;
  }

  function renderHand() {
    const player = activePlayer();
    elements.handTitle.textContent = "Hand";
    elements.handCount.textContent = String(player.hand.length);
    elements.hand.innerHTML = player.hand.length
      ? player.hand.map((cardId, index) => renderCard(cardById.get(cardId), index)).join("")
      : `<p class="empty-hand">Your hand is empty.</p>`;
    elements.hand.querySelectorAll("[data-hand-index]").forEach((card) => {
      card.addEventListener("dragstart", handleCardDragStart);
      card.addEventListener("dragend", handleCardDragEnd);
      card.addEventListener("click", handleHandCardClick);
    });
  }

  function renderLog() {
    elements.battleLog.innerHTML = state.log.slice(-8).reverse()
      .map((entry) => `<li>${escapeHtml(entry)}</li>`)
      .join("");
  }

  function render() {
    if (!state) {
      return;
    }
    const player = activePlayer();
    const turnPlayer = state.players[turnPlayerIndex()];
    elements.turnLabel.textContent = `TURN ${state.turnNumber}`;
    elements.activePlayer.textContent = net.mode === "online"
      ? (isMyTurn() ? "Your Turn" : "Opponent's Turn")
      : `${player.name}'s Turn`;
    elements.turnInstruction.textContent = !isMyTurn()
      ? `${turnPlayer.name} is taking their turn`
      : !turnRevealed
      ? "Roll for magic"
      : state.turnNumber === 1
        ? "First turn · no combat"
        : !player.hasDrawnThisTurn
          ? "Draw a card"
          : "Play cards or end turn";
    elements.winnerBanner.hidden = !state.gameOver;
    if (state.gameOver) {
      elements.winnerBanner.textContent = `${state.players[state.winner].name} wins! ${state.endReason}`;
      selectedHandIndex = null;
    }
    renderBoard();
    renderRightPanel();
    renderHand();
    renderLog();
    renderPreview();
  }

  function canPlaySelectedOnLane(laneIndex, slotType) {
    if (selectedHandIndex === null || !turnRevealed) {
      return false;
    }
    return canDropToSlot(state.currentPlayer, laneIndex, slotType, selectedHandIndex);
  }

  function playCardOnLane(handIndex, laneIndex, slotType) {
    const playerIndex = state.currentPlayer;
    if (!canDropToSlot(playerIndex, laneIndex, slotType, handIndex)) {
      throw new Error("That card does not fit this lane slot or you need more magic.");
    }
    CardGame.playCard(state, playerIndex, handIndex, laneIndex);
    selectedHandIndex = null;
    clearGameMessage();
  }

  function clearGameMessage() {
    elements.gameMessage.textContent = "";
    elements.gameMessage.classList.remove("show");
  }

  function clearDropTargets() {
    elements.board.querySelectorAll(".card-slot, .player-area").forEach((target) => {
      target.classList.remove("valid-drop-target", "invalid-drop-target");
    });
  }

  function spellTargetMatches(card, playerIndex, targetPlayerIndex, targetKind) {
    if (card.type !== "spell") {
      return false;
    }
    switch (card.effect.type) {
      case "damageEnemyHero":
        return targetKind === "hero" && targetPlayerIndex !== playerIndex;
      case "healHero":
        return targetKind === "hero" && targetPlayerIndex === playerIndex;
      case "damageEnemyAll":
        return targetKind === "board" && targetPlayerIndex !== playerIndex;
      case "healAll":
        return targetKind === "board" && targetPlayerIndex === playerIndex;
      default:
        return false;
    }
  }

  function getSpellMode(card) {
    const type = card.effect.type;
    if (["damageEnemyHero", "healHero", "damageEnemyAll", "healAll"].includes(type)) {
      return "legacy";
    }
    if (["searchDeckOnCoinFlip", "searchDeckForTierTwoMonster", "returnDiscardCardToDeck",
      "discardCardsForHeroHealth"].includes(type)) {
      return "choice";
    }
    if (["halveEnemyMonsterStats", "returnEnemyMonsterToHand", "killEnemyMonster",
      "resetEnemyMonster", "buffFriendlyMonsterStats", "buffFriendlyMonsterAttack",
      "protectFriendlyMonsterFromLethal", "destroyEnemyBuilding", "createLaneBlocker"].includes(type)) {
      return "single-target";
    }
    if (["rearrangeFriendlyMonsters", "sacrificeFriendlyMonsterForStats",
      "swapEnemyMonsters", "copyFriendlyMonsterSmack"].includes(type)) {
      return "two-target";
    }
    return "automatic";
  }

  function spellTargetSide(type, stage) {
    if (["halveEnemyMonsterStats", "returnEnemyMonsterToHand", "killEnemyMonster",
      "resetEnemyMonster", "destroyEnemyBuilding"].includes(type)) {
      return "opponent";
    }
    if (type === "createLaneBlocker" || type === "rearrangeFriendlyMonsters" ||
        type === "sacrificeFriendlyMonsterForStats" || type === "copyFriendlyMonsterSmack") {
      return "active";
    }
    if (type === "swapEnemyMonsters") {
      return "opponent";
    }
    return stage === 0 ? "active" : "active";
  }

  function spellSlotMatches(type, stage, playerIndex, laneIndex, slotType) {
    const expectedPlayer = spellTargetSide(type, stage) === "active"
      ? state.currentPlayer
      : 1 - state.currentPlayer;
    if (playerIndex !== expectedPlayer) {
      return false;
    }
    const lane = state.players[playerIndex].board[laneIndex];
    if (!lane) {
      return false;
    }
    if (type === "destroyEnemyBuilding") {
      return slotType === "building" && Boolean(lane.building);
    }
    if (type === "createLaneBlocker") {
      return slotType === "monster" && !lane.monster;
    }
    if (type === "rearrangeFriendlyMonsters" && stage === 1) {
      return slotType === "monster";
    }
    if (["sacrificeFriendlyMonsterForStats", "swapEnemyMonsters",
      "copyFriendlyMonsterSmack"].includes(type)) {
      if (slotType !== "monster" || !lane.monster) {
        return false;
      }
      if (type === "copyFriendlyMonsterSmack" && stage === 0) {
        return Boolean(lane.monster.smack);
      }
      return true;
    }
    return slotType === "monster" && Boolean(lane.monster);
  }

  function spellTargetPrompt(type, stage) {
    const prompts = {
      halveEnemyMonsterStats: "Choose an opposing monster to halve.",
      returnEnemyMonsterToHand: "Choose an opposing monster to return to hand.",
      killEnemyMonster: "Choose an opposing monster to destroy.",
      resetEnemyMonster: "Choose an opposing monster to reset.",
      buffFriendlyMonsterStats: "Choose one of your monsters to gain +5/+5.",
      buffFriendlyMonsterAttack: "Choose one of your monsters to gain +5 attack.",
      protectFriendlyMonsterFromLethal: "Choose one of your monsters to protect.",
      destroyEnemyBuilding: "Choose an opposing building to destroy.",
      createLaneBlocker: "Choose one of your empty monster lanes for Gravitational Pull.",
      rearrangeFriendlyMonsters: stage === 0
        ? "Choose one of your monsters to move."
        : "Choose its destination lane; an occupied lane will swap.",
      sacrificeFriendlyMonsterForStats: stage === 0
        ? "Choose the friendly monster to sacrifice."
        : "Choose a different friendly monster to receive its stats.",
      swapEnemyMonsters: stage === 0
        ? "Choose the first opposing monster."
        : "Choose a different opposing monster to swap with.",
      copyFriendlyMonsterSmack: stage === 0
        ? "Choose the friendly monster whose Smack will be copied."
        : "Choose a different friendly monster to receive the Smack."
    };
    return prompts[type] || "Choose a valid target.";
  }

  function playSpell(handIndex, target) {
    const playerIndex = state.currentPlayer;
    const cardId = state.players[playerIndex].hand[handIndex];
    const card = cardById.get(cardId);
    if (!turnRevealed ||
        !CardGame.canPlayCard(state, playerIndex, handIndex, null)) {
      throw new Error("This spell cannot be played now or you do not have enough magic.");
    }
    CardGame.playCard(state, playerIndex, handIndex, null, target || {});
    selectedHandIndex = null;
    pendingSpell = null;
    elements.gameMessage.textContent = "Spell effect resolved.";
    elements.gameMessage.classList.add("show");
  }

  function startSpellAction(handIndex) {
    const card = cardById.get(activePlayer().hand[handIndex]);
    if (!card || card.type !== "spell") {
      return;
    }
    const mode = getSpellMode(card);
    if (mode === "legacy") {
      selectedHandIndex = handIndex;
      elements.gameMessage.textContent = "Spell selected. Drag it to a valid target.";
      elements.gameMessage.classList.add("show");
      return;
    }
    if (mode === "automatic") {
      playSpell(handIndex);
      return;
    }
    pendingSpell = { handIndex, card, stage: 0, firstTarget: null };
    selectedHandIndex = handIndex;
    if (mode === "choice") {
      openSpellChoice(card);
    } else {
      elements.gameMessage.textContent = spellTargetPrompt(card.effect.type, 0);
      elements.gameMessage.classList.add("show");
    }
  }

  function handleSpellBoardSelection(playerIndex, laneIndex, slotType) {
    if (!pendingSpell) {
      return false;
    }
    const type = pendingSpell.card.effect.type;
    if (!spellSlotMatches(type, pendingSpell.stage, playerIndex, laneIndex, slotType)) {
      showActionError(new Error(spellTargetPrompt(type, pendingSpell.stage)));
      return true;
    }
    if (pendingSpell.stage === 0 && getSpellMode(pendingSpell.card) === "two-target") {
      pendingSpell.firstTarget = { playerIndex, laneIndex };
      pendingSpell.stage = 1;
      elements.gameMessage.textContent = spellTargetPrompt(type, 1);
      elements.gameMessage.classList.add("show");
      return true;
    }
    const target = {
      playerIndex,
      laneIndex
    };
    if (pendingSpell.firstTarget) {
      target.playerIndex = pendingSpell.firstTarget.playerIndex;
      target.laneIndex = pendingSpell.firstTarget.laneIndex;
      target.secondPlayerIndex = playerIndex;
      target.secondLaneIndex = laneIndex;
    }
    const handIndex = pendingSpell.handIndex;
    try {
      playSpell(handIndex, target);
    } catch (error) {
      showActionError(error);
    }
    render();
    return true;
  }

  function openSpellChoice(card) {
    const effectType = card.effect.type;
    const player = activePlayer();
    let choices = [];
    let multi = false;
    if (effectType === "searchDeckOnCoinFlip" ||
        effectType === "searchDeckForTierTwoMonster") {
      choices = Array.from(new Set(player.deck)).filter((cardId) => {
        const selected = cardById.get(cardId);
        return effectType !== "searchDeckForTierTwoMonster" ||
          selected.type === "monster" && CardGame.getCardTier(selected) >= 2;
      });
    } else if (effectType === "returnDiscardCardToDeck") {
      choices = Array.from(new Set(player.discard));
    } else {
      multi = true;
      choices = player.hand
        .map((cardId, index) => ({ cardId, index }))
        .filter((entry) => entry.index !== pendingSpell.handIndex);
    }
    spellChoiceMode = multi ? "multi" : "single";
    elements.spellModalTitle.textContent = "Choose a card";
    elements.spellModalHint.textContent = effectType === "discardCardsForHeroHealth"
      ? "Select any number of other cards to discard. You may select none."
      : "Choose one card.";
    elements.spellOptions.innerHTML = choices.length
      ? multi
        ? choices.map(({ cardId, index }) => {
          const choice = cardById.get(cardId);
          const artwork = choice.art
            ? `<img class="spell-choice-art" src="${escapeHtml(choice.art)}" alt="">`
            : "";
          return `<label class="spell-choice">
            <input type="checkbox" data-spell-hand-index="${index}" aria-label="Select card">
            ${artwork}
          </label>`;
        }).join("")
        : choices.map((cardId) => {
          const choice = cardById.get(cardId);
          const artwork = choice.art
            ? `<img class="spell-choice-art" src="${escapeHtml(choice.art)}" alt="">`
            : "";
          return `<button class="spell-choice" type="button" data-spell-card-id="${escapeHtml(cardId)}"
            aria-label="Select ${escapeHtml(choice.name)}">
            ${artwork}
          </button>`;
        }).join("")
      : `<p>No eligible cards are available.</p>`;
    elements.confirmSpellChoice.disabled = !multi && choices.length === 0;
    elements.spellModal.hidden = false;
    elements.modalBackdrop.hidden = false;
  }

  function closeSpellChoice() {
    elements.spellModal.hidden = true;
    elements.modalBackdrop.hidden = elements.smackModal.hidden &&
      elements.deckBuilderModal.hidden;
    pendingSpell = null;
    selectedHandIndex = null;
    spellChoiceMode = null;
  }

  function confirmSpellChoice() {
    if (!pendingSpell) {
      return;
    }
    const target = {};
    if (spellChoiceMode === "single") {
      const selected = elements.spellOptions.querySelector(".spell-choice.selected");
      if (!selected) {
        return;
      }
      target.cardId = selected.dataset.spellCardId;
    } else {
      target.discardCardIds = Array.from(
        elements.spellOptions.querySelectorAll("[data-spell-hand-index]:checked")
      ).map((input) => activePlayer().hand[Number(input.dataset.spellHandIndex)]);
    }
    try {
      playSpell(pendingSpell.handIndex, target);
      closeSpellChoice();
    } catch (error) {
      showActionError(error);
      return;
    }
    render();
  }

  function handleSpellChoiceClick(event) {
    const option = event.target.closest("[data-spell-card-id]");
    if (!option) {
      return;
    }
    elements.spellOptions.querySelectorAll("[data-spell-card-id]")
      .forEach((item) => item.classList.toggle("selected", item === option));
    elements.confirmSpellChoice.disabled = false;
  }

  function handleCardDragStart(event) {
    if (!turnRevealed || state.gameOver) {
      event.preventDefault();
      return;
    }
    draggedHandIndex = Number(event.currentTarget.dataset.handIndex);
    selectedHandIndex = draggedHandIndex;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(draggedHandIndex));
    event.currentTarget.classList.add("dragging");
    updateDropZoneVisuals();
  }

  function handleCardDragEnd(event) {
    event.currentTarget.classList.remove("dragging");
    draggedHandIndex = null;
    clearDropTargets();
  }

  function getDraggedHandIndex(event) {
    const transferValue = event.dataTransfer.getData("text/plain");
    const fromTransfer = Number(transferValue);
    if (transferValue !== "" && Number.isInteger(fromTransfer) && fromTransfer >= 0 && fromTransfer < activePlayer().hand.length) {
      return fromTransfer;
    }
    return draggedHandIndex;
  }

  function updateDropZoneVisuals() {
    clearDropTargets();
    const handIndex = draggedHandIndex;
    if (handIndex === null) {
      return;
    }
    const card = cardById.get(activePlayer().hand[handIndex]);
    if (!card) {
      return;
    }
    elements.board.querySelectorAll(".card-slot").forEach((slot) => {
      const canPlace = canDropToSlot(
        Number(slot.dataset.playerIndex),
        Number(slot.dataset.laneIndex),
        card.type,
        handIndex
      );
      slot.classList.add(canPlace ? "valid-drop-target" : "invalid-drop-target");
    });
    if (card.type === "spell" && getSpellMode(card) === "legacy") {
      const targetKind = card.effect.type === "damageEnemyAll" || card.effect.type === "healAll" ? "board" : "hero";
      elements.board.querySelectorAll(".player-area").forEach((row) => {
        const matches = spellTargetMatches(
          card,
          state.currentPlayer,
          Number(row.dataset.playerIndex),
          targetKind
        );
        row.classList.add(matches ? "valid-drop-target" : "invalid-drop-target");
      });
    }
  }

  function handleSlotDragOver(event) {
    event.preventDefault();
    const slot = event.currentTarget;
    const handIndex = getDraggedHandIndex(event);
    if (handIndex === null) {
      return;
    }
    const card = cardById.get(activePlayer().hand[handIndex]);
    if (!card || card.type === "spell") {
      return;
    }
    const canPlace = canDropToSlot(
      Number(slot.dataset.playerIndex),
      Number(slot.dataset.laneIndex),
      card.type,
      handIndex
    );
    slot.classList.toggle("valid-drop-target", canPlace);
    slot.classList.toggle("invalid-drop-target", !canPlace);
  }

  function handleSlotDragLeave(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      event.currentTarget.classList.remove("valid-drop-target", "invalid-drop-target");
    }
  }

  function handleSlotDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    const handIndex = getDraggedHandIndex(event);
    const slot = event.currentTarget;
    try {
      if (handIndex === null) {
        throw new Error("Select or drag a card from your hand first.");
      }
      const playerIndex = Number(slot.dataset.playerIndex);
      const laneIndex = Number(slot.dataset.laneIndex);
      const card = cardById.get(activePlayer().hand[handIndex]);
      if (!card) {
        throw new Error("That card is no longer in your hand.");
      }
      if (card.type === "spell") {
        if (getSpellMode(card) === "legacy") {
          const targetPlayerIndex = Number(slot.dataset.playerIndex);
          const targetKind = card.effect.type === "damageEnemyAll" || card.effect.type === "healAll" ? "board" : "hero";
          if (!spellTargetMatches(card, state.currentPlayer, targetPlayerIndex, targetKind)) {
            throw new Error("Drop that spell on the matching character or board row.");
          }
          playSpell(handIndex, { playerIndex: targetPlayerIndex });
        } else {
          startSpellAction(handIndex);
          if (pendingSpell && getSpellMode(card) !== "choice") {
            handleSpellBoardSelection(
              Number(slot.dataset.playerIndex),
              Number(slot.dataset.laneIndex),
              slot.dataset.slotType
            );
          }
        }
      } else {
        playCardOnLane(handIndex, laneIndex, card.type);
      }
    } catch (error) {
      showActionError(error);
    }
    draggedHandIndex = null;
    render();
  }

  function handleSpellTargetDragOver(event) {
    if (draggedHandIndex === null) {
      return;
    }
    const card = cardById.get(activePlayer().hand[draggedHandIndex]);
    if (!card || card.type !== "spell" || getSpellMode(card) !== "legacy") {
      return;
    }
    event.preventDefault();
    const targetKind = card.effect.type === "damageEnemyAll" || card.effect.type === "healAll" ? "board" : "hero";
    const canTarget = spellTargetMatches(
      card,
      state.currentPlayer,
      Number(event.currentTarget.dataset.playerIndex),
      targetKind
    );
    event.currentTarget.classList.toggle("valid-drop-target", canTarget);
    event.currentTarget.classList.toggle("invalid-drop-target", !canTarget);
  }

  function handleSpellTargetDragLeave(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      event.currentTarget.classList.remove("valid-drop-target", "invalid-drop-target");
    }
  }

  function handleHeroDragOver(event) {
    if (draggedHandIndex === null) {
      return;
    }
    const card = cardById.get(activePlayer().hand[draggedHandIndex]);
    if (!card || card.type !== "spell" ||
        (card.effect.type !== "damageEnemyHero" && card.effect.type !== "healHero")) {
      return;
    }
    event.preventDefault();
    const canTarget = spellTargetMatches(
      card,
      state.currentPlayer,
      Number(event.currentTarget.dataset.playerIndex),
      "hero"
    );
    event.currentTarget.classList.toggle("valid-drop-target", canTarget);
    event.currentTarget.classList.toggle("invalid-drop-target", !canTarget);
  }

  function handleHeroDrop(event) {
    const handIndex = getDraggedHandIndex(event);
    if (handIndex === null) {
      return;
    }
    const card = cardById.get(activePlayer().hand[handIndex]);
    if (!card || card.type !== "spell" ||
        (card.effect.type !== "damageEnemyHero" && card.effect.type !== "healHero")) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    try {
      playSpell(handIndex, { playerIndex: Number(event.currentTarget.dataset.playerIndex) });
    } catch (error) {
      showActionError(error);
    }
    draggedHandIndex = null;
    render();
  }

  function handleSpellTargetDrop(event) {
    const handIndex = getDraggedHandIndex(event);
    if (handIndex === null) {
      return;
    }
    const card = cardById.get(activePlayer().hand[handIndex]);
    if (!card || card.type !== "spell" || getSpellMode(card) !== "legacy") {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    try {
      const targetKind = card.effect.type === "damageEnemyAll" || card.effect.type === "healAll" ? "board" : "hero";
      playSpell(handIndex, { playerIndex: Number(event.currentTarget.dataset.playerIndex) });
    } catch (error) {
      showActionError(error);
    }
    draggedHandIndex = null;
    render();
  }

  function handleSlotClick(event) {
    if (event.target.closest(".card-smack") || !turnRevealed || state.gameOver) {
      return;
    }
    if (pendingSpell) {
      const slot = event.currentTarget;
      handleSpellBoardSelection(
        Number(slot.dataset.playerIndex),
        Number(slot.dataset.laneIndex),
        slot.dataset.slotType
      );
      render();
      return;
    }
    if (pendingBuildingAction) {
      const slot = event.currentTarget;
      try {
        const targetPlayerIndex = Number(slot.dataset.playerIndex);
        const targetLaneIndex = Number(slot.dataset.laneIndex);
        if (pendingBuildingAction.type === "rearrangeLaneMonster" &&
            (targetPlayerIndex !== state.currentPlayer || slot.dataset.slotType !== "monster")) {
          throw new Error("Choose one of your monster lanes for Box.");
        }
        if (pendingBuildingAction.type === "damageAnyMonster" &&
            slot.dataset.slotType !== "monster") {
          throw new Error("Choose a monster to target with Windmill.");
        }
        CardGame.useBuildingAction(
          state,
          pendingBuildingAction.playerIndex,
          pendingBuildingAction.laneIndex,
          targetPlayerIndex,
          targetLaneIndex
        );
        elements.gameMessage.textContent = pendingBuildingAction.type === "rearrangeLaneMonster"
          ? "Box rearranges the monsters."
          : "Windmill deals 2 damage.";
        elements.gameMessage.classList.add("show");
        pendingBuildingAction = null;
      } catch (error) {
        showActionError(error);
      }
      render();
      return;
    }
    if (selectedHandIndex === null) {
      const slot = event.currentTarget;
      const target = {
        kind: "board",
        playerIndex: Number(slot.dataset.playerIndex),
        laneIndex: Number(slot.dataset.laneIndex),
        slotType: slot.dataset.slotType
      };
      const same = previewTarget && previewTarget.kind === "board" &&
        previewTarget.playerIndex === target.playerIndex &&
        previewTarget.laneIndex === target.laneIndex && previewTarget.slotType === target.slotType;
      previewTarget = same || !slot.classList.contains("occupied") ? null : target;
      render();
      return;
    }
    const slot = event.currentTarget;
    try {
      const handIndex = selectedHandIndex;
      const card = cardById.get(activePlayer().hand[handIndex]);
      if (card.type === "spell") {
        if (getSpellMode(card) === "legacy") {
          const targetKind = card.effect.type === "damageEnemyAll" || card.effect.type === "healAll" ? "board" : "hero";
          playSpell(handIndex, { playerIndex: Number(slot.dataset.playerIndex) });
        } else {
          startSpellAction(handIndex);
          if (pendingSpell && getSpellMode(card) !== "choice") {
            handleSpellBoardSelection(
              Number(slot.dataset.playerIndex),
              Number(slot.dataset.laneIndex),
              slot.dataset.slotType
            );
          }
        }
      } else {
        playCardOnLane(handIndex, Number(slot.dataset.laneIndex), card.type);
      }
    } catch (error) {
      showActionError(error);
    }
    render();
  }

  function handleHandCardClick(event) {
    if (draggedHandIndex !== null || event.detail === 0 || !turnRevealed || state.gameOver) {
      return;
    }
    const handIndex = Number(event.currentTarget.dataset.handIndex);
    const card = cardById.get(activePlayer().hand[handIndex]);
    if (pendingSpell && pendingSpell.handIndex === handIndex) {
      pendingSpell = null;
      selectedHandIndex = null;
      elements.gameMessage.textContent = "Spell selection cancelled.";
      elements.gameMessage.classList.add("show");
      render();
      return;
    }
    if (card.type === "spell" && getSpellMode(card) !== "legacy") {
      try {
        startSpellAction(handIndex);
      } catch (error) {
        showActionError(error);
      }
      render();
      return;
    }
    selectedHandIndex = selectedHandIndex === handIndex ? null : handIndex;
    clearGameMessage();
    previewTarget = selectedHandIndex === null ? null : { kind: "hand", handIndex };
    render();
  }

  function handleSmackClick(event) {
    event.stopPropagation();
    previewTarget = null;
    const button = event.currentTarget;
    try {
      CardGame.activateSmack(
        state,
        Number(button.dataset.smackPlayer),
        Number(button.dataset.smackLane),
        button.dataset.smackSlot
      );
      clearGameMessage();
    } catch (error) {
      showActionError(error);
    }
    render();
  }

  function handleBuildingActionClick(event) {
    event.stopPropagation();
    previewTarget = null;
    const button = event.currentTarget;
    const playerIndex = Number(button.dataset.buildingPlayer);
    const laneIndex = Number(button.dataset.buildingLane);
    const action = button.dataset.buildingAction;
    if (action === "rerollDie") {
      try {
        CardGame.useBuildingAction(state, playerIndex, laneIndex);
        elements.gameMessage.textContent = net.mode === "online"
          ? "Rerolled the die."
          : `Rerolled the die: ${activePlayer().roll}.`;
        elements.gameMessage.classList.add("show");
      } catch (error) {
        showActionError(error);
      }
    } else {
      pendingBuildingAction = { playerIndex, laneIndex, type: action };
      elements.gameMessage.textContent = action === "rearrangeLaneMonster"
        ? "Choose another one of your monster lanes to rearrange with Box."
        : "Choose any monster for Windmill to damage.";
      elements.gameMessage.classList.add("show");
    }
    render();
  }

  function openSmackModal() {
    const player = activePlayer();
    const options = [];
    player.board.forEach((lane, laneIndex) => {
      for (const slotType of ["monster", "building"]) {
        const card = lane[slotType];
        if (card && card.smack && CardGame.canSmack(state, state.currentPlayer, laneIndex, slotType)) {
          options.push({ card, laneIndex, slotType });
        }
      }
    });
    elements.smackOptions.innerHTML = options.length
      ? options.map(({ card, laneIndex, slotType }) => {
        return `
          <button type="button" class="smack-option" data-smack-lane="${laneIndex}" data-smack-slot="${slotType}">
            <strong>${slotType === "monster" ? "Monster" : "Building"} · Lane ${laneIndex + 1}</strong>
            <span>Smack · ${CardGame.getSmackCost(state, state.currentPlayer, card)} Magic</span>
          </button>`;
      }).join("")
      : `<p>No Smacks are currently available.</p>`;
    elements.smackOptions.querySelectorAll(".smack-option").forEach((button) => {
      button.addEventListener("click", () => {
        try {
          CardGame.activateSmack(
            state,
            state.currentPlayer,
            Number(button.dataset.smackLane),
            button.dataset.smackSlot
          );
          elements.gameMessage.textContent = "Smack activated.";
          elements.gameMessage.classList.add("show");
          closeSmackModal();
          render();
        } catch (error) {
          showActionError(error);
        }
      });
    });
    elements.smackModal.hidden = false;
    elements.modalBackdrop.hidden = false;
  }

  function closeSmackModal() {
    elements.smackModal.hidden = true;
    elements.modalBackdrop.hidden = elements.deckBuilderModal.hidden;
  }

  function closeOpenModal() {
    if (!elements.spellModal.hidden) {
      closeSpellChoice();
    } else if (!elements.deckBuilderModal.hidden) {
      closeDeckBuilder();
    } else {
      closeSmackModal();
    }
    render();
  }

  function updateDeckBuilderCount(event) {
    const button = event.target.closest("[data-deck-action]");
    if (!button || button.disabled) {
      return;
    }
    const cardId = button.dataset.cardId;
    const currentCount = deckBuilderCounts.get(cardId) || 0;
    if (button.dataset.deckAction === "add") {
      deckBuilderCounts.set(cardId, currentCount + 1);
    } else if (currentCount <= 1) {
      deckBuilderCounts.delete(cardId);
    } else {
      deckBuilderCounts.set(cardId, currentCount - 1);
    }
    renderDeckBuilder();
  }

  function resetDeckBuilder() {
    const factionId = factionForPlayerIndex(deckBuilderPlayer);
    const cards = deckBuilderPlayer === 0 && account && !account.isDev
      ? (account.deck && account.deck.faction === factionId ? account.deck.cards : [])
      : factionDeckList(factionId);
    deckBuilderCounts = deckCountsFromList(cards);
    renderDeckBuilder();
  }

  function saveDeckBuilder() {
    const factionId = factionForPlayerIndex(deckBuilderPlayer);
    const characterId = characterForPlayerIndex(deckBuilderPlayer);
    const cardIds = deckBuilderList();
    const ownershipError = deckBuilderPlayer === 0 && validateOwnership(characterId, cardIds);
    if (ownershipError) {
      elements.deckBuilderError.textContent = ownershipError;
      return;
    }
    const errors = CardGame.validateDeckList(definition, factionId, cardIds, characterId);
    if (errors.length) {
      elements.deckBuilderError.textContent = errors.join(" ");
      return;
    }
    customDecks[deckBuilderPlayer] = { factionId, cards: cardIds };
    closeDeckBuilder();
    renderDeckSummaries();
  }

  function drawTurnCard() {
    try {
      const player = activePlayer();
      const drawn = CardGame.drawTurnCard(state, state.currentPlayer);
      if (drawn) {
        clearGameMessage();
      } else {
        elements.gameMessage.textContent = state.gameOver
          ? state.endReason
          : `${player.name} could not draw a card.`;
        elements.gameMessage.classList.add("show");
      }
    } catch (error) {
      showActionError(error);
    }
    render();
  }

  function rollDice() {
    if (!state || state.gameOver || turnRevealed || isRolling || !isMyTurn()) {
      return;
    }
    isRolling = true;
    selectedHandIndex = null;
    elements.rollDice.disabled = true;
    elements.diceContainer.hidden = false;
    elements.diceResult.textContent = "Rolling...";
    elements.dice.classList.remove("dice-rolling");
    elements.dice.style.transform = "rotateX(0deg) rotateY(0deg)";
    void elements.dice.offsetWidth;
    elements.dice.classList.add("dice-rolling");
    if (net.mode === "online") {
      netSend({ type: "action", name: "roll" });
    }

    const finishRoll = () => {
      const player = activePlayer();
      const roll = player.roll;
      if (net.mode === "online" && !roll) {
        if (isRolling) {
          window.setTimeout(finishRoll, 150);
        }
        return;
      }
      elements.dice.classList.remove("dice-rolling");
      elements.dice.style.transform = diceRotations[roll];
      elements.dice.setAttribute("aria-label", `Die shows ${roll}`);
      elements.diceResult.textContent = `Rolled ${roll} · ${player.magic} Magic`;
      turnRevealed = true;
      isRolling = false;
      clearGameMessage();
      render();
      window.setTimeout(() => {
        elements.diceContainer.hidden = true;
      }, 1300);
    };
    window.setTimeout(finishRoll, 1000);
  }

  function endTurn() {
    try {
      if (!turnRevealed) {
        throw new Error("Roll the die before ending your turn.");
      }
      if (pendingSpell) {
        throw new Error("Finish the spell selection or tap the spell again to cancel it.");
      }
      selectedHandIndex = null;
      if (net.mode === "online") {
        netSend({ type: "action", name: "endTurn" });
        clearGameMessage();
        return;
      }
      const endingPlayer = state.currentPlayer;
      CardGame.endTurn(state);
      turnRevealed = false;
      elements.gameMessage.textContent = state.gameOver
        ? state.endReason
        : state.currentPlayer === endingPlayer
          ? `${activePlayer().name} takes an extra turn. Roll the die.`
          : `${activePlayer().name} starts their turn. Pass the screen, then roll the die.`;
      elements.gameMessage.classList.add("show");
    } catch (error) {
      showActionError(error);
    }
    render();
  }

  function netUrl() {
    const scheme = window.location.protocol === "https:" ? "wss" : "ws";
    return `${scheme}://${window.location.host}`;
  }

  function netSend(message) {
    if (net.socket && net.socket.readyState === WebSocket.OPEN) {
      net.socket.send(JSON.stringify(message));
      return;
    }
    handleNetError({ message: "Not connected to the multiplayer server." });
  }

  function connectSocket() {
    return new Promise((resolve, reject) => {
      let socket;
      try {
        socket = new WebSocket(netUrl());
      } catch (error) {
        reject(new Error("Could not reach the multiplayer server."));
        return;
      }
      socket.addEventListener("open", () => {
        net.socket = socket;
        resolve(socket);
      }, { once: true });
      socket.addEventListener("error", () => {
        reject(new Error("Could not reach the multiplayer server. Start it with \"npm run server\"."));
      }, { once: true });
      socket.addEventListener("message", (event) => {
        try {
          handleNetMessage(JSON.parse(event.data));
        } catch (error) {
          showActionError(error);
        }
      });
      socket.addEventListener("close", () => handleSocketClose(socket));
    });
  }

  async function ensureConnected() {
    if (!net.socket || net.socket.readyState !== WebSocket.OPEN) {
      await connectSocket();
    }
  }

  function showBanner(text, autoHideMs) {
    window.clearTimeout(net.bannerTimer);
    elements.netBanner.textContent = text || "";
    elements.netBanner.hidden = !text;
    if (text && autoHideMs) {
      net.bannerTimer = window.setTimeout(() => {
        elements.netBanner.hidden = true;
      }, autoHideMs);
    }
  }

  function showLobby(message) {
    net.phase = "lobby";
    elements.lobby.hidden = false;
    elements.setup.hidden = true;
    elements.match.hidden = true;
    elements.matchHud.hidden = true;
    elements.lobbyMenu.hidden = Boolean(net.code);
    elements.lobbyRoom.hidden = !net.code;
    elements.lobbyError.textContent = message || "";
    showBanner("");
  }

  function showLocalSetup() {
    net.mode = "local";
    elements.lobby.hidden = true;
    elements.playerTwoCard.hidden = false;
    elements.playerOneTitle.textContent = "PLAYER ONE";
    elements.startMatch.textContent = "Start match";
    elements.startMatch.disabled = false;
    elements.setupStatus.textContent = "";
    elements.setup.hidden = false;
  }

  function enterOnlineSetup() {
    net.phase = "setup";
    elements.lobby.hidden = true;
    elements.playerTwoCard.hidden = true;
    elements.playerOneTitle.textContent = "YOU";
    elements.startMatch.textContent = "Ready";
    elements.startMatch.disabled = false;
    elements.setupError.textContent = "";
    elements.setupStatus.textContent = "Both players are connected. Pick your faction, wizard and deck.";
    elements.setup.hidden = false;
  }

  function resetOnline(message) {
    window.clearTimeout(net.reconnectTimer);
    net.mode = "local";
    net.code = null;
    net.token = null;
    net.reconnectAttempts = 0;
    state = null;
    selectedHandIndex = null;
    previewTarget = null;
    turnRevealed = false;
    isRolling = false;
    showLobby(message);
  }

  function leaveOnlineRoom() {
    net.leaving = true;
    if (net.socket) {
      netSend({ type: "leave" });
      net.socket.close();
      net.socket = null;
    }
    net.leaving = false;
    resetOnline("");
  }

  function submitOnlineSetup() {
    const faction = elements.playerOneFaction.value;
    const character = elements.playerOneCharacter.value;
    const deck = selectedDeck(0);
    const ownershipError = validateOwnership(character, deck);
    if (ownershipError) {
      elements.setupError.textContent = ownershipError;
      return;
    }
    const errors = CardGame.validateDeckList(definition, faction, deck, character);
    if (errors.length) {
      elements.setupError.textContent = errors.join(" ");
      return;
    }
    elements.startMatch.disabled = true;
    elements.setupStatus.textContent = "Waiting for your opponent to get ready…";
    netSend({ type: "setup", setup: { faction, character, deck } });
  }

  function handleSocketClose(socket) {
    if (socket !== net.socket) {
      return;
    }
    net.socket = null;
    if (net.leaving || !net.code) {
      return;
    }
    showBanner("Connection lost. Reconnecting…");
    scheduleReconnect();
  }

  function scheduleReconnect() {
    window.clearTimeout(net.reconnectTimer);
    if (net.reconnectAttempts >= 20) {
      resetOnline("Lost connection to the multiplayer server.");
      return;
    }
    net.reconnectAttempts += 1;
    net.reconnectTimer = window.setTimeout(async () => {
      try {
        await connectSocket();
        netSend({ type: "rejoin", code: net.code, token: net.token });
      } catch (error) {
        scheduleReconnect();
      }
    }, 2000);
  }

  function handleNetError(message) {
    if (message.code === "rejoin-failed") {
      resetOnline("Your session expired. Please create or join a room again.");
      return;
    }
    if (net.phase === "match" && state) {
      if (isRolling && !turnRevealed) {
        isRolling = false;
        elements.diceContainer.hidden = true;
      }
      showActionError(new Error(message.message));
      render();
    } else if (net.phase === "setup") {
      elements.setupError.textContent = message.message;
      elements.startMatch.disabled = false;
      elements.setupStatus.textContent = "";
    } else {
      elements.lobbyError.textContent = message.message;
    }
  }

  function applySnapshot(snapshot) {
    const previousTurn = state ? state.turnPlayer : null;
    const wasInMatch = net.phase === "match";
    state = {
      definition,
      players: snapshot.players,
      turnNumber: snapshot.turnNumber,
      gameOver: snapshot.gameOver,
      winner: snapshot.winner,
      endReason: snapshot.endReason,
      log: snapshot.log,
      currentPlayer: snapshot.seat,
      turnPlayer: snapshot.currentPlayer
    };
    if (!wasInMatch) {
      net.phase = "match";
      elements.lobby.hidden = true;
      elements.setup.hidden = true;
      elements.match.hidden = false;
      elements.matchHud.hidden = false;
      isRolling = false;
      clearGameMessage();
    }
    if (!wasInMatch || previousTurn !== snapshot.currentPlayer) {
      selectedHandIndex = null;
      pendingSpell = null;
      previewTarget = null;
      if (snapshot.currentPlayer === snapshot.seat && !snapshot.gameOver) {
        elements.gameMessage.textContent = "Your turn. Roll the die.";
        elements.gameMessage.classList.add("show");
      }
    }
    if (!isRolling) {
      turnRevealed = snapshot.currentPlayer === snapshot.seat && snapshot.revealed;
    }
    render();
  }

  function initializeAnimatedTitle() {
    const letterSequence = ['L', 'i', 'l', 'G', 'u', 'y', 's'];
    const frameCounts = {
      'L': 6,
      'i': 8,
      'l': 6,
      'G': 7,
      'u': 6,
      'y': 6,
      's': 8
    };
    
    const slots = document.querySelectorAll('.letter-slot');
    const frameStates = letterSequence.map(() => 1);
    
    // Staggered update intervals - each letter updates at different times (much much slower now)
    const updateIntervals = [1200, 1400, 950, 1300, 1150, 1050, 1250];
    
    function createUpdateFunction(index) {
      return function updateFrame() {
        const slot = slots[index];
        const letter = letterSequence[index];
        const frameCount = frameCounts[letter];
        const currentFrame = frameStates[index];
        
        // Clear existing images
        const oldImg = slot.querySelector('img');
        if (oldImg) {
          oldImg.remove();
        }
        
        // Create new image with current frame
        const img = document.createElement('img');
        const letterLower = letter.toLowerCase();
        img.src = `./assets/PNG/Letters/${letter}/${letterLower}${currentFrame}.png`;
        img.alt = letter;
        
        // Add active class
        img.classList.add('active');
        
        slot.appendChild(img);
        
        // Increment frame counter, loop back to 1 when reaching max
        frameStates[index]++;
        if (frameStates[index] > frameCount) {
          frameStates[index] = 1;
        }
        
        // Schedule next update with staggered timing
        setTimeout(updateFrame, updateIntervals[index]);
      };
    }
    
    // Start each letter's animation with its own timing
    letterSequence.forEach((_, index) => {
      const updateFrame = createUpdateFunction(index);
      // Initial delay to stagger the starts
      setTimeout(updateFrame, updateIntervals[index] * 0.5);
    });
  }

  function handleNetMessage(message) {
    switch (message.type) {
      case "joined":
        net.mode = "online";
        net.code = message.code;
        net.token = message.token;
        net.seat = message.seat;
        net.reconnectAttempts = 0;
        elements.roomCodeDisplay.textContent = message.code;
        if (message.rejoined) {
          showBanner("Reconnected.", 2500);
        } else {
          showLobby();
          elements.lobbyStatus.textContent = "Waiting for an opponent to join…";
        }
        break;
      case "room":
        if (net.phase === "lobby") {
          elements.lobbyStatus.textContent = message.opponentPresent
            ? "Opponent connected!"
            : "Waiting for an opponent to join…";
          if (message.opponentPresent) {
            enterOnlineSetup();
          }
        } else if (net.phase === "setup") {
          elements.setupStatus.textContent = message.selfReady
            ? (message.opponentReady ? "Starting match…" : "Waiting for your opponent to get ready…")
            : (message.opponentReady ? "Your opponent is ready. Choose your deck." : "Pick your faction, wizard and deck.");
        }
        break;
      case "opponent-left":
        if (net.phase === "match") {
          showBanner(message.reason === "timeout"
            ? "Your opponent did not reconnect and forfeited the match."
            : "Your opponent left the match.");
        } else {
          showLobby("Your opponent left the room. Waiting for a new opponent…");
          elements.lobbyStatus.textContent = "Waiting for an opponent to join…";
        }
        break;
      case "opponent-disconnected":
        showBanner(`Your opponent disconnected. Waiting ${message.graceSeconds}s for them to reconnect…`);
        break;
      case "opponent-reconnected":
        showBanner("Your opponent reconnected.", 3000);
        break;
      case "state":
        applySnapshot(message.state);
        break;
      case "error":
        handleNetError(message);
        break;
      default:
        break;
    }
  }

  elements.createRoom.addEventListener("click", async () => {
    elements.lobbyError.textContent = "";
    try {
      await ensureConnected();
      netSend({ type: "create" });
    } catch (error) {
      elements.lobbyError.textContent = error.message;
    }
  });
  elements.joinRoom.addEventListener("click", async () => {
    const code = elements.roomCodeInput.value.trim().toUpperCase();
    elements.lobbyError.textContent = "";
    if (!code) {
      elements.lobbyError.textContent = "Enter a room code to join.";
      return;
    }
    try {
      await ensureConnected();
      netSend({ type: "join", code });
    } catch (error) {
      elements.lobbyError.textContent = error.message;
    }
  });
  elements.roomCodeInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      elements.joinRoom.click();
    }
  });
  elements.leaveRoom.addEventListener("click", leaveOnlineRoom);
  elements.playLocal.addEventListener("click", showLocalSetup);

  elements.accountForm.addEventListener("submit", (event) => {
    event.preventDefault();
    performAccountAction("/api/login", {
      username: elements.accountUsername.value,
      password: elements.accountPassword.value
    });
  });
  elements.accountRegister.addEventListener("click", () => {
    if (!elements.accountUsername.reportValidity() || !elements.accountPassword.reportValidity()) {
      return;
    }
    performAccountAction("/api/register", {
      username: elements.accountUsername.value,
      password: elements.accountPassword.value
    });
  });
  elements.accountStarter.addEventListener("click", (event) => {
    const button = event.target.closest("[data-starter]");
    if (button) {
      performAccountAction("/api/starter", { faction: button.dataset.starter });
    }
  });
  elements.accountLogout.addEventListener("click", () => performAccountAction("/api/logout", {}));
  document.getElementById("lobby-logout").addEventListener("click", async () => {
    try {
      await accountRequest("/api/logout", {});
      window.location.reload();
    } catch (error) {
      elements.lobbyError.textContent = error.message;
    }
  });
  elements.collectionClose.addEventListener("click", closeCollection);

  async function loadCardData() {
    try {
      const paths = [
        "cards.json",
        "data/monster-cards-batch-001.json",
        "data/monster-cards-batch-002.json",
        "data/building-cards.json",
        "data/spell-cards.json"
      ];
      const responses = await Promise.all(paths.map((path) => fetch(path)));
      const failedResponse = responses.find((response) => !response.ok);
      if (failedResponse) {
        const path = paths[responses.indexOf(failedResponse)];
        throw new Error(`Could not load ${path} (HTTP ${failedResponse.status}).`);
      }
      const [base, ...catalogs] = await Promise.all(responses.map((response) => response.json()));
      definition = CardCatalog.mergeDefinition(base, catalogs.slice(0, 2), catalogs[2], catalogs[3]);
      for (const faction of definition.factions) {
        factionById.set(faction.id, faction);
      }
      for (const character of definition.characters) {
        if (characterById.has(character.id)) {
          throw new Error(`Duplicate character id "${character.id}" in card data.`);
        }
        characterById.set(character.id, character);
      }
      for (const card of definition.cards) {
        if (cardById.has(card.id)) {
          throw new Error(`Duplicate card id "${card.id}" in cards.json.`);
        }
        cardById.set(card.id, card);
      }
      renderFactionChoices();
    } catch (error) {
      elements.startMatch.disabled = true;
      elements.loadError.textContent = `${error.message} Start a local server as described in PlaytestPrototype/README.md.`;
    }
  }

  elements.playerOneFaction.addEventListener("change", updateFactionDetails);
  elements.playerTwoFaction.addEventListener("change", updateFactionDetails);
  elements.playerOneCharacter.addEventListener("change", updateFactionDetails);
  elements.playerTwoCharacter.addEventListener("change", updateFactionDetails);
  elements.playerOneDeck.addEventListener("click", () => openDeckBuilder(0));
  elements.playerTwoDeck.addEventListener("click", () => openDeckBuilder(1));
  elements.startMatch.addEventListener("click", startMatch);
  elements.newMatch.addEventListener("click", changeMatch);
  elements.rollDice.addEventListener("click", rollDice);
  elements.drawDeck.addEventListener("click", drawTurnCard);
  elements.endTurn.addEventListener("click", endTurn);
  elements.useSmack.addEventListener("click", openSmackModal);
  elements.closeSmack.addEventListener("click", closeSmackModal);
  elements.spellOptions.addEventListener("click", handleSpellChoiceClick);
  elements.confirmSpellChoice.addEventListener("click", confirmSpellChoice);
  elements.cancelSpellChoice.addEventListener("click", () => {
    closeSpellChoice();
    render();
  });
  elements.modalBackdrop.addEventListener("click", closeOpenModal);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!elements.collectionModal.hidden) {
        closeCollection();
      } else {
        closePreview();
      }
    }
  });
  elements.deckBuilderCards.addEventListener("click", updateDeckBuilderCount);
  elements.deckBuilderReset.addEventListener("click", resetDeckBuilder);
  elements.deckBuilderCancel.addEventListener("click", closeDeckBuilder);
  elements.deckBuilderConfirm.addEventListener("click", saveDeckBuilder);
  elements.activePlayerInfo.addEventListener("dragover", handleHeroDragOver);
  elements.activePlayerInfo.addEventListener("drop", handleHeroDrop);
  elements.opponentInfo.addEventListener("dragover", handleHeroDragOver);
  elements.opponentInfo.addEventListener("drop", handleHeroDrop);

  initializeAnimatedTitle();
  (async () => {
    await loadCardData();
    try {
      const result = await accountRequest("/api/session");
      displayAccount(result.user);
    } catch (error) {
      elements.accountError.textContent = `Could not check your account: ${error.message}`;
    }
    await loadSceneView();
  })();
})();
