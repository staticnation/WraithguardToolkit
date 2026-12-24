# R52: services in the game (barter, persuasion, training, travel, spells, repair, enchanting)

Read in `Morrowind.Original.exe` (Astra names). Confidence: H = read instruction by instruction, M = read in the decompiler, L = inferred. GMSTs are named only; take their values from the load order.

Shared terms: `fp = max(0, fFatigueBase - fFatigueMult * (1 - fatigue/maxFatigue))`, computed for each side from its own fatigue. `disp` is the computed disposition (r52_dialogue.md section 2). `trunc` drops the fraction.

## 1. Price of any trade or service (`determineBarterPrice` 0x52aa50) [H]

A creature charges the base price. For an NPC:

- `pc = (disp - 50 + Mercantile + 0.1*Luck + 0.2*Personality) * fp_pc`
- `npc = (Mercantile + 0.1*Luck + 0.2*Personality) * fp_npc`
- Mercantile is capped at 100, each attribute term at 10, on both sides.
- `buy = 0.01 * (100 - 0.5*(pc - npc))`, `sell = 0.01 * (50 - 0.5*(npc - pc))`
- When the player pays, the multiplier is `buy`. When the player is paid, it is `min(buy, sell)`.
- Price: multiplier below 1: `trunc(base*mult)`; otherwise `base + trunc((mult-1)*base)`. At least 1.

Callers: barter tiles, training, travel, spells, repair, spellmaking, enchanting.

## 2. Haggling (`game_barterOffer` 0x5a66c0, `barterBargainAdjust` 0x52ad30) [H]

- An offer no worse for the merchant than the asking total is accepted without a roll.
- Otherwise `percent` is: buying, `trunc(100*(asked - offered)/asked)`; selling, `trunc(100*(offered - asked)/offered)`.
- Accepted when `rand 0..99 <= fBargainOfferBase + fBargainOfferMulti*percent + |trunc(pcH - npcH)|`, where `pcH = (fDispositionMod*(disp-50) + Mercantile + 0.1*Luck + 0.2*Personality) * fp_pc` and `npcH` is the same without the disposition part. No caps here. Buying and selling give the same chance (the difference is taken as an absolute value).
- A creature accepts only a percent of 0 (0x52ad30): the asking total, or less than one percent off it.
- On a rolled success the player's Mercantile gets `percent * use value 0`.
- After the offer (`ui_onBarter` 0x5a6f90) [M]: accepted and refused offers change disposition by `iBarterSuccessDisposition` / `iBarterFailDisposition`, recorded as temporary (undone at Goodbye). The merchant must have the barter gold, the player the gold.
- Barter gold (`game_checkBarterGoldReset` 0x5a2f10, `resetBarterGold` 0x521af0) [M]: once it differs from the record's value, it returns to it when `fBarterGoldResetDelay` hours have passed since the stamp; checked when the barter window opens.

- Restocking (`ui_MenuBarter_sub_5A6170` 0x5a6170, `Inventory::addItem` 0x498530; read 2026-12-23) [H]: a bought item is taken off
  the seller's stack only when its count is above 0. **A negative (restocking) stack is never lowered**, so there is no moment
  of restocking. The stack may be the merchant's own or its container's. Something sold onto a negative stack makes it
  more negative: the stock is larger for good.
- The barter window closes after an accepted offer. A merchant without the gold only refuses (`sBarterDialog2`); no lower offer of
  its own was found.
- The gold's stamp (0x5a2f10) [H]: set when the window opens with the record's gold and no stamp yet, and at a reset; reset
  when `trunc(stamp + delay) <= trunc(24 * DaysPassed + GameHour)`. Spells and travel (0x616690, 0x6195f0) add their price to the gold
  and set no stamp: paid before the first barter, it is lost at that window's opening. Ours stamps each payment.

## 3. Persuasion (`persuade` 0x529d10, `ui_onPersuade` 0x600230) [H for the arithmetic]

Player: `P = Personality/fPersonalityMod`, `L = Luck/fLuckMod`, `R = reputation*fReputationMod`, `V = level*fLevelMod`. NPC the same with its own values. Skills are not capped here.

| | player | NPC |
|---|---|---|
| r1 | (R+L+P+Speechcraft)*fp | (R+L+P+Speechcraft)*fp |
| r2 | r1 + V (level not scaled by fp) | (V+R+L+P+Speechcraft)*fp |
| r3 | (Mercantile+L+P)*fp | (Mercantile+R+L+P)*fp |

`d = 1 - 0.02*|disp - 50|`. Targets, each raised to `iPerMinChance` if lower:

- admire and taunt: `d*(pc.r1 - npc.r1 + 50)`
- intimidate: `d*(pc.r2 - npc.r2 + 50)`
- bribe: `d*(pc.r3 - npc.r3 + 50) + fBribe10Mod / fBribe100Mod / fBribe1000Mod`

Success when `rand 0..99 <= target`. Effects, with `temp` the disposition change shown during the talk and `perm` what stays after Goodbye:

- Admire and bribe: `c = trunc(fPerDieRollMult*(target - roll))`; on success `c` is at least `iPerMinChange` (no floor on failure, c <= 0). `temp = trunc(c*fPerTempMult)`; `perm = trunc(applied temp / fPerTempMult)`, where "applied" is after disposition is held to 0..100.
- Intimidate: `m = trunc(target - roll)` (1 if equal), `f = m*fPerDieRollMult*fPerTempMult`, `c = -|trunc(m*fPerDieRollMult)|`. Success: flee rises by `trunc(f)`, fight falls by the same, each at least `iPerMinChange`; disposition rises now by `|trunc(c*fPerTempMult)|` and the same divided by `fPerTempMult` is subtracted permanently. If `|c| < iPerMinChange` on success, disposition does not change at all. Failure: `temp = trunc(c*fPerTempMult)`, `perm = c`.
- Taunt: `m = |trunc(target - roll)|`, `f` as above. Success: fight rises, flee falls, each at least `iPerMinChange`. `c = trunc(-m*fPerDieRollMult)` (on success at least `iPerMinChange` in size, negative). `temp = trunc(c*fPerTempMult)`, `perm = trunc(applied / fPerTempMult)`. A failed taunt also lowers disposition. When roll equals target exactly, `m` is a leftover value [L].
- Fight and flee are held to 0..100 and are not undone at Goodbye.
- Practice: success gives Speechcraft use 0, failure use 1. A successful bribe gives Speechcraft use 0, then Mercantile receives Speechcraft's use-1 amount (not a Mercantile value). Gold moves only when the bribe succeeds.
- The reply is the Persuasion-type dialogue for that outcome, and its result script runs.

## 4. Service refusal [M]

Each service button first filters the "service refusal" persuasion dialogue (index 7) for the speaker. A passing response with text is shown, its script runs, and the window does not open.

## 5. Training (`ui_showTrainingWindow` 0x617b20, `onTrain` 0x618190) [H price and checks]

- Offered: the trainer's three highest skills.
- Price: section 1 (paying) applied to `trunc(iTrainingMod * player's current skill)`. Too dear: greyed, and a click does nothing.
- Refused in this order: player's skill above the trainer's (equal is allowed); not enough gold; player's skill not below the governing attribute.
- Effect (corrected, R53, 0x618190): base skill +1; level progress and the attribute's counter rise by the class settings **swapped**: `iLevelupMajorMult` for the class's minor skills (first of a pair), `iLevelupMinorMult` for its major ones; misc adds only `iLevelupMiscMultAttriubte` to the counter. No specialization count, experience kept (`r52_rest_level.md` 0). Gold goes to the trainer's barter gold. Dialogue closes, fade, 2 hours pass as waiting, level-up message if progress reached `iLevelupTotal`.

## 6. Travel (`ui_showTravelService` 0x619170, `onClickDestination` 0x6195f0) [H]

- Destinations: the NPC record's travel list.
- Player outside an interior: `distance` is straight-line to the destination's position; price = section 1 (paying) on `trunc(distance / fTravelMult)`; hours = `trunc(distance / fTravelTimeMult)`.
- Interior (the test is exterior grid X and Y both 0, so exterior cell 0,0 counts too): price `trunc(fMagesGuildTravel)` with no barter, no time passes. The same price applies if the base price comes to 0.
- Followers: active, enabled followers not on an escort package, within `512 + 128*n` units (n = size of the friendly list); if the count is above 0 the price is multiplied by it (one follower costs the same as none) [M on who counts].
- Order: the hours pass first (world hour by hour, actors recover), then the follower price and the gold check. Then gold moves and the player and followers are placed.
- Read again 2026-12-22 [H unless noted]: each listed price is `determineBarterPrice` of the base (guild fare or distance) x
  the follower count, and a row dearer than the player's gold is greyed (0x619170). On the click, an interior's fare is
  `fMagesGuildTravel` with no barter. `n` in the follower reach is the friendly list's size, the player in it. The gold
  goes to the travel NPC's barter gold. Each travel hour also calls `restRecoverStats(false)` on the actors after the
  hour's own waiting recovery, so health and magicka come back as in sleep. Which actors (read in assembly 2026-12-22):
  every entry with a reference in the world controller's list of mobile actors (+0x33c, the list `game_restOneHour` walks
  too; Ghidra's field name there is wrong) [H], so followers and bystanders recover as the player does. That the list is
  all simulated mobiles is [M].
- Followers are taken by `game_cellChangeWithCompanion` 0x45c9b0 (read 2026-12-22) [H]: the same test as the fare's
  (active, not disabled, not escorting, within `512 + 128*n`), placed at the arrival spot; into an interior that does not
  behave as an exterior, not one whose script has a short `stayoutside` at 1.
- Read again 2026-12-23 [H]: it is called from two places only, a load door's activation and the travel service. Who comes is
  taken from the player's friendly list as it stands, before the player moves; being in a fight makes no difference. The other
  cell changes use `game_cellChange` 0x45cef0, which moves the player alone: Recall, both Interventions, jail, a script's
  Position and PositionCell, a load.

## 7. Spells (`ui_showSpellsWindow` 0x616360, `onBuy` 0x616690)

Price: section 1 (paying) on `trunc(fSpellValueMult * spell's magicka cost)` [H]. Too dear: greyed. Spells already known are not listed, and there is no type filter: every entry of the NPC's spell list is offered [H, read 2026-12-22]. A purchase adds the spell, moves the gold to the NPC's barter gold, plays the gold sound and opens the window again.

## 8. Repair

- By an NPC (`ui_showRepairService` 0x615170, `ui_onRepairService` 0x6155c0) [H, read 2026-12-22]: `step = max(1, maxCondition / max(1, value))`,
  `base = trunc(fRepairMult * ((maxCondition - condition) / step))`, both divisions integer, then section 1 (paying). Restores
  full condition, moves the gold to the NPC's barter gold, sets the item script's `OnPCRepair`, plays `repair`.
- By the player with a tool (`game_attemptRepair` 0x60ecd0) [H]: `x = (Armorer + 0.1*Strength + 0.1*Luck) / fp`; success when `rand 0..99 < x`; restored = `max(1, trunc(fRepairAmountMult * tool quality * roll))`. The division by `fp` is what the code does (a tired player gets a higher number). Each attempt uses one tool charge. Success exercises Armorer's first use value. After every attempt, failed ones too, the item script's `OnPCRepair` is set (`ui_MenuRepair_onClickItemRepairRecharge` 0x60e260) [H, read 2026-12-22].

## 9. Spellmaking and enchanting prices [M; running sum read in assembly]

Per effect, with area A, duration D, magnitudes lo and hi (each 0 counts as 1) and `b` the effect's base cost:

- spellmaking: `add = (b*0.05*A + b*0.1*(lo+hi)*0.5*(D+1)) * fEffectCostMult`
- enchanting: the same with `D` instead of `D+1`. For constant effect, D is 100 when A, lo and hi are all 1, else `trunc(fEnchantmentConstantDurationMult)`.
- After adding each effect: the running total is at least 1, and if that effect's range is target (`sRangeTarget`) the whole running total is multiplied by 1.5.
- Spellmaking price: section 1 (paying) on `trunc(fSpellMakingValueMult * total)`.
- Enchanting by an NPC: section 1 (paying) on `trunc(fEnchantmentValueMult * total)`. Self-enchant shows `trunc(Enchant - fEnchantmentChanceMult * total)` as the chance.

## Unread

The enchanting and spell-creation success rolls; whether intimidate or taunt start combat on the spot.

## 10. The barter window (read in the decompiler, 2026-12-21) [H unless noted]

- What the merchant trades (`ui_MenuBarter_serviceActorCanTradeTile` 0x5a5f00): an item with an enchantment passes on
  the service bit 0x1000; otherwise (and for an enchanted item without that bit) its type's bit decides: WEAP and AMMO
  0x1, ARMO 0x2, CLOT 0x4, BOOK 0x8, INGR 0x10, LOCK 0x20, PROB 0x40, LIGH 0x80, APPA 0x100, REPA 0x200, MISC 0x400
  (never a key), ALCH 0x2000. Any other type does not.
- What is on sale (`UiInventoryController::addMerchantItems` 0x6337c0, read in assembly 2026-12-22) [H]: the merchant's
  inventory; then, in the player's current cell only, every container whose owner is the merchant's record (all of its
  contents), and every loose thing owned by it that is not the werewolf robe or a light that cannot be carried, weighs
  something (vtable +0x9c, read as the weight [M]), and passes the trade test below. Faction ownership does not count.
- The merchant's pane lists what passes (`ui_MenuBarter_updateTiles` 0x5a5620). Dropping one of the player's things the
  merchant does not trade says `sBarterDialog4` (`ui_MenuBarter_onDropFromCursor` 0x5a4820).
- A tile's price is `determineBarterPrice` of count x the tile's value, added to a running total (0x5a4820).
- Tile value (`ui_getInventoryTileBarterValue` 0x5a46e0, assembly read 2026-12-22) [H]: the object's value, then by type
  when the item has its own data: LIGH `trunc(time left / light time (+0x60) * value)`; LOCK, PROB, REPA
  `trunc(uses left / max uses * value)`; WEAP, ARMO `trunc(condition / max condition * value)`; MISC that is a soul gem
  with a creature soul: value x the creature's soul (+0xb0), in integers. ALCH takes the record's 16-bit value (+0x58).
  Without item data, the plain value.
- Offer (`ui_onBarter` 0x5a6f90): a total at or below 0 needs the player's gold (`sBarterDialog1`), above 0 the merchant's
  barter gold (`sBarterDialog2`); gold moves between the player and the barter gold.

## 11. Auto-calculated NPCs (read in the decompiler, 2026-12-22) [H unless noted]

`NPCBase::calcActorAutoSpells` 0x4d78f0 works out the numbers before it picks the spells; `resolveInternalIDs` 0x4d7120
calls it for a record with the auto-calculate flag. `L` is the level less 1.

- Attributes: the race's for the sex, +10 if the class favors it, plus for each skill it governs `L` (major), `L*0.5`
  (minor) or `L*0.2`. Held to at most 100, rounded halves to even, stored as a byte.
- Skills: `L+30` (major), `L+15` (minor) or `L*0.1+5`; in the class's specialization a further `L*0.5+5`; plus the race's
  bonus. Held to 100 and rounded the same way.
- Health: `(Strength + Endurance) >> 1` plus `L` x (4, or 5 with Endurance favored; +1 for a combat class, -1 for a magic
  one).
- Magicka: `trunc(Intelligence * fNPCbaseMagickaMult)` (`fPCbaseMagickaMult` for the player). Fatigue: Strength +
  Willpower + Agility + Endurance.
- Reputation: 0 without a faction, else `iAutoRepFacMod*(rank+1) + iAutoRepLevMod*L` in a byte [M on the two GMST names,
  by their place in the table]. It replaces the record's.
- Services: the class's.

In the program: `ordercore::autocalc`, used by the services windows and by the viewer's scene (the fight, AI, auto-equip).

The spells (0x4d78f0 from 0x4d7d52; 0x4aa850, 0x4aa910, 0x4aac00, 0x4acb90) [H]. The record's own list is emptied first. Then
every spell record in load order (not deleted, type 0), for an NPC:

- Auto-calculated (SPDT flag 1); cost x `iAutoSpellTimesCanCast` at most its magicka; not among the race's spells.
- Each effect about an attribute or a skill (the effect table's flags 2 and 1, 0x747d88): that value at least `iAutoSpellAttSkillMin`.
- Its school: that of the effect with the least 2 x skill - effect cost (0x4aa700), the first of equals.
- Chance: 2 x that school's skill - the spell's cost + Willpower / 5 + Luck / 10, at least `fAutoSpellChance`; 100 for "always succeeds".
- Up to `iAutoSpell<School>Max` a school. Then only one dearer than the school's cheapest is taken and that cheapest goes; the
  new cheapest is searched for in the whole list, not the school's.

The player's branch differs (start spells, `fAutoPCSpellChance`, one count `iAutoPCSpellMax`).
In the program: `ordercore::autocalc::spells`, for the scene (`world.rs`) and the services windows.
