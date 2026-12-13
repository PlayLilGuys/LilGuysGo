# Lil' Guys

A browser card game with online and local hot-seat play and persistent accounts.

## Run it

From PowerShell:

```powershell
Set-Location "C:\Users\Jackson C\Downloads\CardWarsOriginal-latest\CardWarsOriginal-latest\PlaytestPrototype"
npm install
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST:5432/DATABASE"
npm start
```

Use a persistent PostgreSQL database, such as Render Postgres, and set `DATABASE_URL` to its connection string on Render. Render's `RENDER_EXTERNAL_URL` supplies the public origin; set `PUBLIC_ORIGIN` instead if using a custom domain. Configure a verified proxy or edge rate limiter as described in the deployment notes below. Open <http://localhost:8001> locally and keep the server running while you play. The game server supplies both the account API and the website; a static-only server cannot log players in. The older `tools\serve.py` preview re-exports the Blender scene, but does not provide accounts.

**Security:** the two requested development accounts have publicly known passwords and can be accessed by anyone. They have no administrative privileges, but should not be treated as private accounts. See [account deployment notes](./server/ACCOUNTS.md) for session, proxy, rate-limiting, and testing details.

The browser presentation uses Three.js while the game engine remains unchanged. The browser cannot load `.blend` files directly. After editing a Blender scene, regenerate the GLBs and placement metadata with:

```powershell
& "C:\Program Files\Blender Foundation\Blender 4.4\blender.exe" --background --python tools\export-scene.py
```

The exporter reads `assets\Blender\scene.blend` by default, plus `person.blend` and `die.blend` from the same folder. Set `LIL_GUYS_SCENE_PATH` before starting the preview server to use a different scene file. It hides the `Plane.007` board marker from the rendered scene, places two player models at opposite table ends, and writes the scene, roll-die GLBs, and placement metadata under `assets\web`. It also exports each wizard model (`banana`, `duck`, `dunce`, `gourd`, `trucker`, `wiz` as `wizard`, `worm`) to `assets\web\wizards\<id>.glb`; the browser swaps the across-the-table stand-in for the model matching the opponent's selected wizard. The saved Blender `Light` object's position drives the browser's warm point light; exported meshes cast and receive soft shadows from it. The browser applies a Three.js toon material to the exported 3D objects; the supplied Blender shader uses Eevee-only `Shader to RGB` nodes, so its appearance is approximated rather than exported directly. The opening camera starts 55% of the way from the board center toward the active Blender camera, is clamped inside the floor bounds, and aims at the board; `Empty` guides the elevated board-view destination, and `Cube.011` is the coffee table raycast target.

The 3D room uses ambient occlusion for contact shadows and an ordered dithering post-processing shader. Their settings can be adjusted in `scene-view.js`; the separate card interface and die overlay stay crisp.

## Play

1. Choose a faction and wizard independently for each player. Use **Edit deck** to customize a faction's deck, then start the match.
2. The active player clicks **Roll Magic** to roll a D6 and reveal that turn's magic (plus any character passive). Initial hands contain five cards. There is no draw on turn one; on later turns, click the deck once to draw before ending your turn. There is no hand-size limit.
3. Drag a monster or building from the hand onto an open matching slot in one of the four lanes. You can also tap a card, then tap a valid slot. Drag direct-damage and healing spells onto the matching character panel, or area spells onto the appropriate board row. Other spells either resolve immediately, ask you to choose a card, or prompt you to select one or more lanes. Each lane can hold one monster and one building per player.
4. Use each available **Smack** at most once per card per turn. A Smack spends its listed magic cost; one playable-character passive discounts the first Smack each turn.
5. End the turn to attack down each lane. Combat is held on the first turn so the other player can set up. Later, a monster damages the opposing monster in its lane, or contributes its current attack to the opposing character's combined damage if that lane has no monster. The other player then begins their turn.
6. Reduce the opposing character to 0 health to win. A player also loses if they must draw but have no cards in either deck or discard pile. The discard pile is shuffled back into the deck when a draw is needed.

The match is local hot-seat unless you play online (below): pass the screen after ending a turn. After the first turn, each monster contributes its current attack at end of turn: it damages the opposing monster in its lane, or contributes to one combined wizard-damage total if that lane is empty. This includes monsters played that turn and temporary attack bonuses. Character and monster health are current HP only; there is no maximum-health cap.

## Online multiplayer

After signing in and choosing a starter deck, click the table to open the lobby. It offers **Create Room** (shows a 5-character code to share), **Join Room**, and **Play locally (hot-seat)**. Invalid codes, full rooms, and an opponent leaving the lobby all show a message. Once both players are in the room, each picks only their own faction, wizard and deck and clicks **Ready**; the match starts when both are ready. Online sessions and game connections use the same origin.

- **Authority:** `server/game-room.js` runs the same `game-engine.js` rules on the server, as the single source of truth (mirroring the reference game's server-held state). Clients only send actions (roll, draw, play, Smack, building action, end turn); the server checks seat, turn and roll, then broadcasts new snapshots.
- **Hidden information:** each client receives its own hand and a sorted copy of its own deck; the opponent's hand and both deck orders are sent as counts only. The turn roll and magic stay hidden until the active player rolls.
- **Same view for both:** each client always sees itself on the near side with its hand face-up, and the opponent on the far lanes. The opponent's chosen wizard card is shown at the far side with a per-wizard accent colour until dedicated models exist.
- **Disconnects:** an opponent leaving the lobby or match shows a banner. During a match the server holds the seat for 60 seconds (`RECONNECT_GRACE_MS`); the client auto-reconnects with its session token, and an opponent who does not return forfeits. **End Game** leaves the room.

## Decks, cards, and artwork

Create an account or log in before entering the game. New accounts receive Banana and Gourd, then choose one permanent 25-card starter deck; its cards and the deck are saved to the account. Click the card box in the opening scene to browse your collection and card details. Rarity is shown as unspecified where the catalog does not provide it. Future card grants can use the persisted collection without implementing pack openings now.

Use **Edit deck** during match setup to build a custom 25-card deck from the selected faction's card pool. The signed-in player's wizard and card quantities are restricted to their collection; online submissions are also checked by the server. In local hot-seat play the second player uses the unrestricted local setup. The starter deck persists across logins; custom edits currently remain for the browser session only. Cards marked **Any faction** are available to every faction. Trucker also allows monsters from any faction in the deck; those off-faction monsters still need Tackle Shop's lane permission to be played. Other card types remain faction-restricted. Factions with fewer than 25 eligible unique cards allow duplicates up to the deck size; otherwise the copy limit is four. For the signed-in player, **Reset deck** restores their saved starter deck for its faction.

Edit [`cards.json`](./cards.json) to change the rules, faction presets, and the wizard roster. Card definitions are kept in the monster, building, and spell catalogs; the base `cards` list is empty. Wizard passives are selected separately from factions and are not included in a deck. The seven supplied wizards are Gourd, Worm, Wizard, Banana, Dunce, Duck, and Trucker; the three generic sample choices have been removed. Banana permanently gives friendly monsters +1 attack at each of your turn starts; Dunce gives each played monster +1 Luck; Trucker allows off-faction monsters during deck building. Luck-based combat remains deferred, and a cross-faction monster still needs Tackle Shop to be played. Card names remain in the data for identification but are not repeated as visible text; the artwork carries the printed name and rules. Each card has an `id`, `name`, `faction`, `type`, `cost`, `description`, and `art` path. Monsters also use `attack` and `health`; buildings may define a lane `aura`; cards may have a `smack`; monsters may have an `onPlay` effect; spells have an `effect`. Artwork is optional. Add PNGs under [`art/`](./art/README.md), then point `art` to a path relative to this folder. The supplied deck and discard back is [`art/card-back.png`](./art/card-back.png); player stats use text labels for Wiz Health, Magic, and Cards.

Wizard portraits are in [`art/wizards/`](./art/wizards/); building and spell images are in [`art/buildings/`](./art/buildings/) and [`art/spells/`](./art/spells/). Their JSON `art` fields use relative paths. The supplied `chud (4).png`, labeled “Disguise” in the source folder, is assigned to Worm as confirmed.

Supported data-driven effects are `damageEnemyHero`, `healHero`, `buffSelfAttack`, `buffSelfHealth`, `healSelf`, `buffLaneAttack`, `healLane`, `damageEnemyAll`, `healAll`, `buffAllAttack`, and `buffOtherMonstersAttack`. A `buffSelfAttack` with `"duration": "turn"` expires at the start of its owner's next turn.

### Incoming monster batch

[`data/monster-cards-batch-001.json`](./data/monster-cards-batch-001.json) contains 44 corrected records with stats, costs, Luck values, evolution flags, Smack text, and image paths. The PNGs are in [`art/monsters/`](./art/monsters/). `catalogId` is the unique import key; `printedId` contains the corrected ID.

[`data/monster-cards-batch-002.json`](./data/monster-cards-batch-002.json) adds 40 records with their supplied IDs and independently named image files. The repeated 046 row was deduplicated; omitted IDs and malformed source text are flagged. Both catalog files are loaded into the deck builder and gameplay by [`card-catalog.js`](./card-catalog.js), separate from the rules and faction preset data. Their Smack descriptions and interpretations are documented in the batch review files. Imported cards can be built into decks and played; their Smack effects are not implemented yet, so the Smack controls are disabled. Luck values are preserved as data, and Luck-based abilities remain deferred until the rule is specified.

[`data/building-cards.json`](./data/building-cards.json) contains the supplied buildings as a separate editable catalog. All are Any-faction because individual factions were not provided; their images are in [`art/buildings/`](./art/buildings/). Automatic recurring effects resolve at the start of their owner's turn. Castle, lane stat bonuses, Headstone, To-ji, Scarecrow, Willow, Door, Stasis Tube, Cauldron, Palm, Obelisk, Potion Stall, Pyramid, and Well are active. Igloo, Box, and Windmill have in-game controls. Tackle Shop allows a deck containing it to include other-faction monsters and permits those monsters to be played into its lane. Furnace distributes damage from its empty lane across adjacent lanes; UFO redirects otherwise-unblocked damage to its monster. Luck-dependent building text is retained as deferred data only; the Luck mechanic is not enabled yet.

[`data/spell-cards.json`](./data/spell-cards.json) adds the 36 supplied spells as a separate, editable Any-faction catalog. Their images are in [`art/spells/`](./art/spells/). Their effects are wired into the engine: buffs and damage, card searches and discard recovery, spell blocks, monster movement/removal, extra turns, passive changes, and lane-occupying Gravitational Pull. Search effects use a choice dialog; targeted spells ask you to select the required lane(s). Card? lets you choose any number of other cards in your hand to discard.

Spell text was normalized to make target and timing assumptions explicit:

- Sprout and Bruised affect your monsters; Avatar, Enhanced Limb, and Iron Maiden target a friendly monster. Sardines counts the cards left in your hand after casting.
- Double grants the extra turn after the current turn ends, if you have fewer than two monsters when it is cast. Die Alien rerolls the caster's current magic die and recalculates unspent magic.
- Coin Flip resolves the coin immediately and, on heads, arms a one-spell block; Crystal Ball guarantees a block of the opponent's next spell. A blocked spell still spends its cost and goes to discard.
- Theft discards a random opponent hand card. Teru Teru Bōzu returns the selected monster to its owner's hand. Abduction swaps/moves one friendly monster; Snatched swaps two enemy monsters.
- Two Guys in a Trench Coat transfers the sacrificed monster's current attack and health to a different friendly monster. Iron Maiden prevents lethal damage, but explicit kill effects such as Trapped still remove the protected monster.
- `evo: true` is treated as tier 2 because the imported monster catalogs have an evolution flag but no separate tier field. Tiered searches for one such monster; Spider Web blocks playing them. This mapping can be revised if you provide distinct tier data.
- An evolution can only be played while its base monster is on your board (any lane). It costs its normal price and goes into an empty monster slot. The base is the card listed immediately before it in the batch; set `"evolvesFrom": "<catalogId>"` on an entry to override.
- Archery changes opposing monsters' displayed Luck; Blindfolded records a turn-long Luck suppression. Luck-based combat itself remains inactive until its rules are specified.
- Gravitational Pull occupies an empty monster slot as a 0/10 pseudo-monster. It cannot gain or change stats (other than losing health) and is discarded when removed.

The reference project's [`SpellScript.cs`](../Assets/Scripts/Assembly-CSharp/SpellScript.cs) routes casts through the shared effect manager; [`DrawCardsSpell.cs`](../Assets/Scripts/Assembly-CSharp/DrawCardsSpell.cs), [`ShuffleAndDraw.cs`](../Assets/Scripts/Assembly-CSharp/ShuffleAndDraw.cs), [`BlockCardSpell.cs`](../Assets/Scripts/Assembly-CSharp/BlockCardSpell.cs), [`ReturnOpponentCreature.cs`](../Assets/Scripts/Assembly-CSharp/ReturnOpponentCreature.cs), [`ReduceATK.cs`](../Assets/Scripts/Assembly-CSharp/ReduceATK.cs), [`DestroyBuilding.cs`](../Assets/Scripts/Assembly-CSharp/DestroyBuilding.cs), [`DestroyBuildings.cs`](../Assets/Scripts/Assembly-CSharp/DestroyBuildings.cs), and [`DamageHeroCards.cs`](../Assets/Scripts/Assembly-CSharp/DamageHeroCards.cs) provide related effect precedents. Building interactions are informed by [`BuildingScript.cs`](../Assets/Scripts/Assembly-CSharp/BuildingScript.cs), [`ATKDEFBonusBuilding.cs`](../Assets/Scripts/Assembly-CSharp/ATKDEFBonusBuilding.cs), [`FloopCostMod.cs`](../Assets/Scripts/Assembly-CSharp/FloopCostMod.cs), and [`DamageOpponentAdjacents.cs`](../Assets/Scripts/Assembly-CSharp/DamageOpponentAdjacents.cs).

## Reference game extraction

Notes below summarize the inspected Unity scripts and data; they are not a copy of the reference game's implementation or content.

### Loop and outcomes

- [`BattlePhase.cs`](../Assets/Scripts/Assembly-CSharp/BattlePhase.cs) separates player setup/actions from each player's battle phase, with optional post-battle loot and game-over/result phases. At a high level, the first player sets up and acts, attacks, then the second player sets up and acts and attacks; the loop repeats.
- [`GameState.cs`](../Assets/Scripts/Assembly-CSharp/GameState.cs) resets per-turn action/status state, invokes start-turn hooks on cards, applies ongoing opponent-turn effects, and draws a card when available. End-turn processing resets temporary restrictions and prepares the next turn.
- [`BattleManagerScript.cs`](../Assets/Scripts/Assembly-CSharp/BattleManagerScript.cs) advances from one player's battle phase to the other player's setup. [`CreatureBattleScript.cs`](../Assets/Scripts/Assembly-CSharp/CreatureBattleScript.cs) resolves attacks against the opposing creature in the matching lane, or against the opposing player's health when no creature blocks that lane.
- [`GameDataScript.cs`](../Assets/Scripts/Assembly-CSharp/GameDataScript.cs) routes zero player health into the result flow. The source also has explicit out-of-cards and reshuffling phases.

### Card types

- **Creatures** have attack and defense/health stats, can take damage, heal, gain modifiers, and be removed when defeated.
- **Buildings** occupy a lane and support its creature through stat bonuses and event hooks such as a creature using an ability or winning a lane battle.
- **Spells** resolve a one-shot effect when cast.
- The reference also has **landscape** cards and uses landscape types in play restrictions and deck/card data. This prototype deliberately removes landscapes and their placement limits.

### Ability and effect flow

- [`CardScript.cs`](../Assets/Scripts/Assembly-CSharp/CardScript.cs) centralizes card cost, play validation, ability eligibility, and shared targeting/effect entry points. Play checks include whether the player may act, whether that card type is enabled, lane restrictions, faction compatibility, and available magic.
- Creature ability scripts override eligibility and activation methods. They choose or collect targets, then invoke a shared effect handler. [`CWFloopActionManager.cs`](../Assets/Scripts/Assembly-CSharp/CWFloopActionManager.cs) and the `FloopActions` data drive effect execution and presentation.
- [`CreatureScript.cs`](../Assets/Scripts/Assembly-CSharp/CreatureScript.cs) computes attack, defense, and remaining health from base stats, modifiers, damage, and multipliers. [`BuildingScript.cs`](../Assets/Scripts/Assembly-CSharp/BuildingScript.cs) exposes building triggers and stat-modification helpers. [`SpellScript.cs`](../Assets/Scripts/Assembly-CSharp/SpellScript.cs) routes a cast through the shared effect manager.
- The implementation renames the activated action to **Smack**, charges magic per use, and keeps effects as editable data entries instead of requiring a new script class for each card.

## Checks

Run the focused engine tests with Node.js:

```powershell
node --test tests\game-engine.test.js
```
