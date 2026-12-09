# Monster batch 002 review

The catalog is data-only. Smack handlers have not been added. Descriptions and printed IDs are preserved independently from image filenames; the repeated ID 046 row was deduplicated.

## Proposed interpretations

| Card(s) | Proposed reading |
|---|---|
| 045 | Roll a d6 and permanently add the result to this monster's Attack. |
| 046 | Reduce the opponent's next rolled magic by 2, to a minimum of 0; this follows the previously confirmed ID 038 interpretation. |
| 047, 066 | Add 2 bonus magic to the owner's next turn, following the previously confirmed ID 012 interpretation. |
| 048 | At the end of the opponent's next turn, destroy the opposing monster in this monster's lane if it is still there. |
| 049 | Friendly monsters currently in play gain +5 maximum and current Health. |
| 050| Reduce each opposing monster's Luck by 1 for the opponent's next turn. The Luck mechanic itself is not defined yet. |
| 052 | This monster permanently gains +3 Attack and +3 maximum/current Health, using the previously confirmed meaning of “stats.” |
| 053 | Choose new lanes for the opponent's monsters; only destinations without monsters are valid. Whether the effect moves one or all monsters needs confirmation. |
| 054 | Shuffle the owner's entire hand into their deck, shuffle, then draw 3 cards. |
| 055 | This monster skips its attack for this turn, then has double Attack and Health permanently.
| 056 | Draw 1 card and give this monster +3 maximum/current Health. |
| 057 | this monster permanently gains +2 Attack and +2 maximum/current Health. |
| 058 | This monster permanently gains +10 maximum/current Health. |
| 059 | Fully restore the owner's wizard to starting maximum Health; the owner skips this turn.  |
| 060 | Set the opposing wizard's current Health exactly to the owner's current Health, even if that restores Health to the opponent; this follows the supplied bracketed clarification. |
| 062 | Deal 2 damage to an opposing monster in a chosen lane. 
| 063 | Each friendly monster currently in play permanently gains +1 Attack and +1 maximum/current Health. |
| 064 | The opponent chooses one card in their hand to discard, following the previously confirmed ID 032 rule. |
| 065 | This monster permanently gains +3 Attack. |
| 067 | Search your deck for the stated card type (monster here), put a chosen match into your hand, then shuffle. |
| 068 | Draw 2 cards and gain +1 bonus magic on the owner's next turn. |
| 069 | Choose any monster and set this monster's Attack and Health to match it. Whether to copy printed or current modified stats, and whether either side is a valid target, need confirmation. |
| 070 | This monster permanently gains +1 Attack and +1 maximum/current Health for each of its owner's current empty lanes. |
| 071 | Move your Buildings to different lanes; whether to move one or all and whether occupied lanes can be swapped needs confirmation. |
| 072 | Choose any monster, friendly or opposing, and permanently give it +2 Attack; this follows the previously confirmed “any monster” targeting for ID 037. |
| 073 | “Tier 2” means `evo`, following the previously confirmed ID 022 interpretation; search for an evo monster, add it to hand, then shuffle. |
| 074 | Deal 5 damage to the opposing wizard. |
| 075 | Restore 5 Health to the owner's wizard, up to its maximum printed. |
| 078 | Choose a monster in your hand and set this monster's Attack and Health to its printed stats. Confirm whether this replaces its stats or copies modified stats from a source in hand. |
| 079 | This monster permanently gains +1 Attack and +1 maximum/current Health. |
| 081 | Choose a card in the opponent's hand, place it into their deck, then shuffle their deck. |
| 082 | Draw 1 card. |
| 083 | This monster does not attack this turn; restore 5 Health to the owner's wizard. |
| 084 | Flip a coin: on heads, choose a card in your discard pile to return to hand; on tails, draw the top card of your deck. Confirm whether heads should instead draw randomly and what happens if the chosen pile is empty. |
| 085, 086 | Give friendly monsters +2 / +1 Luck during the opponent's next attack phase. Luck rules are not defined yet. |
| 087 | Destroy one monster chosen from either side; this uses the previously confirmed meaning of “any monster.” |

## Open questions

Please confirm or correct the proposed readings for IDs 045, 048–053, 055–063, 069–071, 078, and 084. In particular:

- **Health/stat buffs:** should the listed Health bonuses increase both maximum and current Health, as proposed? Are effects that say only “health” intended as buffs or healing?
- **048:** is the target the opposing monster in the same lane, and does it die at the end of the opponent's next turn?
- **049:** does “all monsters” mean friendly monsters or monsters on both sides?
- **Luck (050, 051, 085, 086):** what does a monster's Luck value affect, and how should “opponent's Luck” be selected/reduced?
- **053 / 071:** should rearranging move all units/buildings or one at a time; may they swap occupied lanes?
- **055 / 059:** does “skip damage” mean skip attacking or become immune to incoming damage? Which player's turn does 059 skip? Does doubled stat value last just this turn?
- **062:** if the chosen opposing lane has no monster, does the damage go to the wizard or do nothing?
- **069 / 078:** which stats are copied (printed or current modified), and are they replaced or added?
- **084:** on heads, choose or randomly draw from discard? What if the relevant pile is empty?

## Reference-script matches

- **Attack/Health based on empty lanes:** [`EmptyLaneATKBonus.cs`](../../Assets/Scripts/Assembly-CSharp/EmptyLaneATKBonus.cs) applies an Attack bonus based on the owner's empty lanes. [`ATKDEFBonusEmptyLanes.cs`](../../Assets/Scripts/Assembly-CSharp/ATKDEFBonusEmptyLanes.cs) applies Attack and Defense modifiers based on that count. These are close precedents for ID 070, though they do not implement a permanent Smack buff.
- **Moving Buildings:** [`MoveBuildingSelf.cs`](../../Assets/Scripts/Assembly-CSharp/MoveBuildingSelf.cs) and [`MoveBuildingOpponent.cs`](../../Assets/Scripts/Assembly-CSharp/MoveBuildingOpponent.cs) move one Building to an empty lane. They are close precedents for ID 071, but do not rearrange multiple Buildings or swap occupied lanes.
- **Shuffle hand and draw:** [`ShuffleHand.cs`](../../Assets/Scripts/Assembly-CSharp/ShuffleHand.cs), [`ShuffleAndDraw.cs`](../../Assets/Scripts/Assembly-CSharp/ShuffleAndDraw.cs), and [`ReturnHandsDrawCardsAddMP.cs`](../../Assets/Scripts/Assembly-CSharp/ReturnHandsDrawCardsAddMP.cs) return the hand to the deck, shuffle, and draw. [`DrawCards.cs`](../../Assets/Scripts/Assembly-CSharp/DrawCards.cs) is a direct draw precedent.
- **Targeted damage/destruction:** [`DamageTarget.cs`](../../Assets/Scripts/Assembly-CSharp/DamageTarget.cs) damages a selected opposing creature; [`KillLoneOpponent.cs`](../../Assets/Scripts/Assembly-CSharp/KillLoneOpponent.cs) destroys an opposing creature only when it is the opponent's sole creature. No exact unconditional “kill any monster” match was found.
- **Next-turn magic:** [`ReturnHandsDrawCardsAddMP.cs`](../../Assets/Scripts/Assembly-CSharp/ReturnHandsDrawCardsAddMP.cs) stores bonus Magic Points and applies them at the owner's next turn.
- **Stat copying:** [`Polymorph.cs`](../../Assets/Scripts/Assembly-CSharp/Polymorph.cs) resets a chosen opposing creature to 1/1 and disables its ability; it does not copy another creature's stats.
- **Luck, arbitrary monster rearrangement, and skipping a player turn:** no matching card-effect script was found in the inspected Unity scripts.
- **Deck search, opponent hand-to-deck reshuffle, and card selection from discard:** no exact matching script was found. The reference has draw/return-from-discard patterns, but not these same operations.

The reference creature data uses `ID`, `Name`, `Faction`, `Cost`, `ATK`, `DEF`, `FloopCost`, `ScriptName`, `val1`, and `val2`; it has no `Luck` or `evo` field. This catalog keeps `luck` and `evo` as prototype-specific metadata.