(function (root, factory) {
  const catalog = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = catalog;
  }
  root.CardCatalog = catalog;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  function toGameCard(card) {
    if (!card || !card.catalogId || !card.printedId || !card.smack ||
        !Number.isInteger(card.health) || !Number.isInteger(card.attack) ||
        !Number.isInteger(card.cost) || !Number.isInteger(card.smack.cost)) {
      throw new Error("A monster catalog entry is missing required card fields.");
    }
    return {
      id: card.catalogId,
      printedId: card.printedId,
      name: card.name,
      rarity: card.rarity,
      faction: card.faction.toLowerCase() === "any" ? "any" : card.faction.toLowerCase(),
      type: "monster",
      cost: card.cost,
      attack: card.attack,
      health: card.health,
      luck: card.luck,
      evo: card.evo,
      tier: Number.isInteger(card.tier) ? card.tier : card.evo ? 2 : 1,
      description: `Smack (${card.smack.cost} magic): ${card.smack.description}`,
      art: card.art,
      smack: {
        cost: card.smack.cost,
        effect: card.smack.effect,
        implementationStatus: card.smack.implementationStatus
      }
    };
  }

  function toGameBuilding(card) {
    if (!card || !card.id || !card.name || card.type !== "building" ||
        card.faction !== "any" || !Number.isInteger(card.cost) ||
        !Array.isArray(card.effects)) {
      throw new Error("A building catalog entry is missing required card fields.");
    }
    return JSON.parse(JSON.stringify(card));
  }

  function toGameSpell(card) {
    if (!card || !card.id || !card.name || card.type !== "spell" ||
        card.faction !== "any" || !Number.isInteger(card.cost) ||
        !card.effect || typeof card.effect.type !== "string") {
      throw new Error("A spell catalog entry is missing required card fields.");
    }
    return JSON.parse(JSON.stringify(card));
  }

  function mergeDefinition(base, batches, buildingBatch, spellBatch) {
    if (!base || !Array.isArray(base.factions) || !Array.isArray(base.cards) ||
        !Array.isArray(base.characters) || !Array.isArray(batches)) {
      throw new Error("Card data must include factions, characters, cards, and catalog batches.");
    }
    const buildings = buildingBatch || { cards: [] };
    if (!Array.isArray(buildings.cards)) {
      throw new Error("A building catalog batch is missing its cards list.");
    }
    const spells = spellBatch || { cards: [] };
    if (!Array.isArray(spells.cards)) {
      throw new Error("A spell catalog batch is missing its cards list.");
    }
    const definition = JSON.parse(JSON.stringify(base));
    const ids = new Set(definition.cards.map((card) => card.id));
    const factionIds = new Set(definition.factions.map((faction) => faction.id));
    for (const batch of batches) {
      if (!batch || !Array.isArray(batch.cards)) {
        throw new Error("A monster catalog batch is missing its cards list.");
      }
      for (const [index, catalogCard] of batch.cards.entries()) {
        const card = toGameCard(catalogCard);
        const previous = batch.cards[index - 1];
        // Evolutions default to the card listed just before them; set "evolvesFrom" (a catalogId) to override.
        const evolvesFrom = catalogCard.evolvesFrom || (card.evo && previous ? previous.catalogId : null);
        if (evolvesFrom) {
          card.evolvesFrom = evolvesFrom;
        }
        if (ids.has(card.id)) {
          throw new Error(`Duplicate card id "${card.id}" in catalog data.`);
        }
        if (card.faction !== "any" && !factionIds.has(card.faction)) {
          throw new Error(`Unknown faction "${card.faction}" on card ${card.printedId}.`);
        }
        ids.add(card.id);
        definition.cards.push(card);
      }
    }
    for (const building of buildings.cards) {
      const card = toGameBuilding(building);
      if (ids.has(card.id)) {
        throw new Error(`Duplicate card id "${card.id}" in catalog data.`);
      }
      ids.add(card.id);
      definition.cards.push(card);
    }
    for (const spell of spells.cards) {
      const card = toGameSpell(spell);
      if (ids.has(card.id)) {
        throw new Error(`Duplicate card id "${card.id}" in catalog data.`);
      }
      ids.add(card.id);
      definition.cards.push(card);
    }
    return definition;
  }

  return { mergeDefinition };
});
