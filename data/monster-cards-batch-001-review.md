# Monster batch 001 review

The JSON catalog is a data-only draft. The user confirmed the interpretations below and supplied the corrections noted here. Smack rule handlers have not been implemented yet.

## Confirmed interpretations

| Card | Confirmed interpretation |
|---|---|
| 001 | Roll a d6; add the result to this monster's Attack and Health permanently. |
| 002 | The opposing monster in this lane gets -1 Attack and -1 Health. |
| 004 | Roll a d6; only a 6 doubles this monster's Attack and Health permanently. |
| 005 | All friendly monsters can use their Smacks twice this turn. |
| 006 | Draw one card, then give this monster +3 Attack permanently. |
| 007 | If this monster is killed on the next turn, kill the opposing monster in its lane, not the wizard. |
| 009 | Search your deck, put one chosen card into your hand, shuffle, and give this monster +3 Attack permanently. |
| 010 | This monster permanently gains +1 Attack for each card in its owner's discard pile at activation. |
| 011 | Friendly monsters each gain +1 Attack permanently. |
| 015 | Search your deck, choose any card, put it into your hand, then shuffle. The supplied ID is corrected to 015. |
| 016 | Deal 3 damage to the opposing monster in this lane; do nothing if there is no opposing monster. |
| 019 | Flip a coin; on heads, friendly Smacks can each be reused once this turn. Tails has no effect. |
| 020 | Choose any monster, friendly or opposing; restore its printed stats and heal its damage. |
| 021 | Choose any monster; add 2 to its current Health only, without increasing maximum Health. |
| 022 | Tier 2 means a card marked `evo`; your evo-tagged monsters cost 0 this turn. |
| 023 | Your monster cards cost 0 for the rest of the game, including cards drawn later. |
| 024, 031 | This monster is immune to hostile effects, including spells, attacks, and Building effects, during the opponent's next turn. |
| 025 | Friendly monsters currently in play, including this one, gain +5 maximum and current Health permanently. |
| 026 | Flip three coins; each head deals 1 damage to each opposing monster. Heads stack; the wizard is not damaged. |
| 027 | The opponent cannot play Spell cards during their next turn; other card types remain playable. |
| 028 | Search your deck, choose a Building, put it into your hand, then shuffle. |
| 029 | Swap this monster's lane with another friendly monster; Buildings stay in their lanes. Opposing monsters are not valid targets. |
| 030 | This monster permanently gains +2 Attack and its owner heals 2 wizard Health. |
| 032 | The opponent chooses up to two cards in their hand to discard. |
| 033 | The opponent cannot play Monster cards during their next turn, in any lane; Buildings and Spells remain playable. |
| 034 | At the start of your next turn, gain +1 magic; friendly monsters currently in play gain +1 maximum and current Health permanently. |
| 035 | Choose one card from your discard pile and return it to your hand; there is no hand-size limit. |
| 036 | Friendly monsters in lanes immediately to either side of this monster gain +2 maximum and current Health. |
| 037 | Choose any monster, friendly or opposing; it permanently gains +5 Attack and +5 Health. |
| 038 | Reduce the opponent's rolled magic by 2 on their next turn, with a minimum of 0. |
| 039 | Destroy the opposing Building in this monster's lane. |
| 040 | Return this monster to its owner's hand, then draw 3 cards; there is no hand-size limit. |
| 041 | Immediately add a second Building slot in this monster's lane. |
| 042 | On the opponent's next turn, prevent every source of bonus magic except their d6 roll. |
| 043 | This monster gains +3 maximum and current Health. |
| 044 evo | Deal 3 damage to every opposing monster; the opposing wizard is not damaged. The supplied ID/art are corrected to 044 / `cctv (44).png`. |

Other straightforward effects are: 003 and 014 draw two cards; 008 heals the owner's wizard by 1; 012 adds 2 magic on the owner's next turn; 013 deals 5 damage to the opposing wizard (the source typo `t0` is preserved in the catalog); 017 and 018 deal 5 and 10 damage to the opposing wizard.

## Source data issues

- The original list repeated IDs 031 and 037; those duplicate lines were removed after confirmation. The corrected catalog contains 44 cards, IDs 001-044, with 44 distinct image files copied to `art/monsters/`.
- No separate card names were supplied, so the numeric printed ID is used as the temporary display name.
- `cctv (15).png` is corrected to ID 015.
- The evolution record formerly labeled 043 is corrected to ID 044 and `cctv (44).png`.
- Lines 14 and 32 have unmatched closing quotation marks around the Smack text. The text was parsed, with those formatting issues flagged.
- Faction capitalization was normalized to `Aquatic`, `Forest`, and `Spirit`; the labels themselves were not changed.

## Reference-script matches

The Unity reference loads creature data from JSON. [`CardDataManager.cs`](../../Assets/Scripts/Assembly-CSharp/CardDataManager.cs) reads fields such as `ID`, `Name`, `Faction`, `Cost`, `ATK`, `DEF`, `FloopCost`, `ScriptName`, `val1`, and `val2`. The prototype catalog keeps the same data/code separation, but uses its current names (`health`, `attack`, `cost`, `smack`) and adds `luck` and `evo`.

Close precedents found in the Unity scripts:

- Drawing: [`DrawCards.cs`](../../Assets/Scripts/Assembly-CSharp/DrawCards.cs) draws a count from `val1` and respects its hand limit.
- Wizard damage/healing: [`DamageHeroFloop.cs`](../../Assets/Scripts/Assembly-CSharp/DamageHeroFloop.cs) and [`HealHeroFloop.cs`](../../Assets/Scripts/Assembly-CSharp/HealHeroFloop.cs).
- Same-lane enemy creature damage and stat reduction: [`DamageOpponent.cs`](../../Assets/Scripts/Assembly-CSharp/DamageOpponent.cs) and [`LowerDEFOpponent.cs`](../../Assets/Scripts/Assembly-CSharp/LowerDEFOpponent.cs).
- Attack and combined Attack/Health buffs: [`ATKBonus.cs`](../../Assets/Scripts/Assembly-CSharp/ATKBonus.cs), [`ATKBonusAll.cs`](../../Assets/Scripts/Assembly-CSharp/ATKBonusAll.cs), and [`ATKDEFBonus.cs`](../../Assets/Scripts/Assembly-CSharp/ATKDEFBonus.cs).
- Adjacent Health/DEF bonus and reset: [`AdjacentDEFBonus.cs`](../../Assets/Scripts/Assembly-CSharp/AdjacentDEFBonus.cs) and [`ResetTarget.cs`](../../Assets/Scripts/Assembly-CSharp/ResetTarget.cs). The reference reset selects a friendly creature, clears its modifiers, and heals damage.
- Recover from discard, damage all enemy creatures, and destroy a same-lane opposing Building: [`ReturnDiscardCard.cs`](../../Assets/Scripts/Assembly-CSharp/ReturnDiscardCard.cs), [`DamageAll.cs`](../../Assets/Scripts/Assembly-CSharp/DamageAll.cs), and [`DestroyOpponentBuilding.cs`](../../Assets/Scripts/Assembly-CSharp/DestroyOpponentBuilding.cs).
- Restriction/protection precedents: [`ProtectTarget.cs`](../../Assets/Scripts/Assembly-CSharp/ProtectTarget.cs), [`BlockCardType.cs`](../../Assets/Scripts/Assembly-CSharp/BlockCardType.cs), and [`BlockSummon.cs`](../../Assets/Scripts/Assembly-CSharp/BlockSummon.cs). These do not directly implement the proposed timed, global versions.
- Magic and cost changes: [`LowerMP.cs`](../../Assets/Scripts/Assembly-CSharp/LowerMP.cs) reduces current opponent magic, while [`ReduceCost.cs`](../../Assets/Scripts/Assembly-CSharp/ReduceCost.cs) applies a discount. Neither directly implements the submitted next-turn or free-for-the-game rules.
- [`DamageHeroOnDeath.cs`](../../Assets/Scripts/Assembly-CSharp/DamageHeroOnDeath.cs) is a Building death-trigger precedent, not a creature-death effect.

No card-script implementation for d6 rolls, coin flips, or deck searching was found in the inspected scripts. The Unity random-stat precedent [`RandomDEFBonus.cs`](../../Assets/Scripts/Assembly-CSharp/RandomDEFBonus.cs) randomizes DEF in a configured range, which is not the same as the submitted die/coin effects. `Luck` and `evo` are not fields in the reference creature JSON schema, so they are retained as prototype-specific metadata.
