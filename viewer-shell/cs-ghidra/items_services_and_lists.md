# Items, services and leveled lists

This file covers what the game does with items and the services NPCs sell: inventories and item stacks, equipment slots and the equip rules, the NPC auto-equip pass and NPC torches, the price of any trade or service, haggling and the barter window, persuasion, service refusal, training, travel, spell selling, repair, spellmaking and enchanting prices, locks, keys, traps, lockpicks and probes, leveled lists and leveled spawns, corpses, and containers filling again.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence, inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means /Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction Set.exe. Open questions are gathered in OPEN.md.

## 1. Inventories and item stacks

### 1.1 The inventory object
- Inventory object (ctor 0x497a20, debug string "container object List"): +0 byte flag (bit 0 set = stacks hold an ItemStack per record), +4 linked list header, +8 count. [open (M); r46_classes §2.4]
- ItemStack (class vtable 0x747a60, ctor 0x4974a0): +4 item record pointer (checked by `indexOfRecord` 0x497b10 and `containsRecord` 0x49a680), +8 pointer to the per-instance data array. Each ItemData entry holds count, condition, charge and soul. The array object: +4 pointer table, +8 capacity, +0xc length, +0x10 live count. [open (M); r46_classes §2.4]
- Methods: `Inventory_ctor` 0x497a20, dtor 0x497a50, clear 0x497ad0, `removeStack` 0x499040, `addStack` 0x498900, `InventoryAddItem` 0x497cd0 (the core add, with a signed count marker), `Inventory_AddItem` 0x498530, `Inventory_removeItemData` 0x4997f0, `InventoryRemoveItem` 0x499550, `copyFrom` 0x49a000, `sortPass` 0x49a0f0 with `compareStacks` 0x49a880 (orders by record tag), `resolveLeveledLists` 0x49a190, `ComputeInventoryBurden` 0x49a080 (uses record slot 39), `RunOwnedItemScripts` 0x49a4c0, `FindInventoryStackById` 0x49a6c0, `getGoldStackCount` 0x49a750. [open (M); r46_classes §2.4]
- Removing an apparatus item (0x499170, 0x499370) clears the MobilePlayer apparatus slots at +0x59c..+0x5ac. [open (M); r46_classes §2.4]

- The stored list is kept sorted (0x49a0f0, 0x49a880): weapons and ammunition by type, clothing by slot, armor by slot, then all else by tag, each highest first; equal ones keep their places. Done at the end of a load, after each add and leveled roll, and as a container closes. [settled; r119_stored_order_and_copies §1]
- Each copy with data is its own tile, even when two are alike (0x633400, 0x632fc0). Each copy of a scripted item has data, so scripted things never stack in the window, but for a restocking stack (0x497cd0). [settled; r119_stored_order_and_copies §4]

### 1.2 Restocking (negative) stacks
- A stack with a negative count is a restocking stack. Buying takes an item off the seller's stack only when its count is above 0 (`ui_MenuBarter_sub_5A6170` 0x5a6170, `Inventory::addItem` 0x498530). A negative stack is never lowered, so there is no moment of restocking: the stock simply never runs out. The stack may be the merchant's own or its container's. Selling onto a negative stack makes it more negative, so the stock grows for good. [settled; r52_services §2]
- Rolling leveled lists keeps a restocking count negative (see 14.3). [settled; r65_leveled_spawns §2]

Sources: [r46_classes](archive/r46_classes.md), [r52_services](archive/r52_services.md), [r65_leveled_spawns](archive/r65_leveled_spawns.md)

## 2. Equipment

### 2.1 Slots and the worn list
- Equip is `Actor_equipItem` 0x4958b0 (3330 bytes); unequip is 0x496710; the equipped lookups are 0x496d90-0x496eb0. [open (M); r46_classes §2.4]
- The actor's slot fields: +0x388 weapon, +0x38c ammo-side slot, +0x390 the equipped shield (armor type 8; filled by 0x52d5b0 and 0x496e60(8), cleared by 0x496710 when the item is unequipped or removed), +0x394 light. [settled; r39_settle §6]
- +0x58 on the actor is the worn list. 0x496710 finds the entry there, clears the weapon, shield, light or armor slot that points to it, resets the OnPCEquip local, marks body parts for refresh, and unlinks the entry. 0x4958b0 calls it to take off the worn piece of the same slot before wearing a new one (a swap does not destroy the old piece); 0x496680 loops it over every worn entry. [open (M-H); r39_wear]
- 0x4958b0 has no condition test: a weapon at 0 can be equipped. [settled; r70_open_rows §8]

### 2.2 Slot rules in 0x4958b0
- Boots and shoes unequip each other, and so do gauntlets and gloves: of two items of the other kind, the later one equipped replaces the earlier. [settled; r27 §2, r37 §3]
- Light against shield: both use the left hand. Equipping a LIGH first removes any equipped light, then the equipped shield (slot 8), and a weapon unless its animation group is 0x8c or 0x8d. Equipping a shield removes an equipped light. The last one equipped wins. These rules are the same in the unpatched game: the Code Patch's changes in 0x4958b0 (two jumps made unconditional at 0x495bb6 and 0x495c54, and the ring and gauntlet searches, slots 6 and 9) are the gauntlet-and-bracer and ring fixes. [settled; r30 §5, r34] The weapon clause is less certain. [open (M-L); r30 §5] r39_settle reads groups 0x8c and 0x8d as the thrown-weapon groups, in the rule that keeps the shield equipped (0x52d5b0). [settled; r39_settle §6]
- The shield is **in hand** (+0x390) only while a one-handed weapon, a thrown weapon or no weapon is drawn and no spell is ready (0x52d5b0). Equipping a two-handed weapon, bow or crossbow takes off a light only: the shield stays **worn**, counts for the armor rating (0x54d3b0) and cannot block (0x5557f0). [corrected; r109_autoequip_shields_disabled_lists §1, §2, r89_play_guesses §6 over r39_settle §6 and r37 §3 ("takes off the shield": fix 142's)]
- Rings: an actor wears two; putting on a third takes off the first of the two found on the worn list (0x495a48-0x495aa6). [settled; Play 2026-12-28 over r37 §3] Of two identical rings, taking one off finds the tile by the item alone, so the other can lose its mark. [open (M); Play 2026-12-28, r40_mcp_a fix 23]
  The auto-equip pass (section 3) puts a second ring on only when it is worth more than the first found. [settled; r109_autoequip_shields_disabled_lists §1] App (as of r109): `auto_equip` (commands.rs) always puts it on.
- Every equipped item whose enchantment is constant effect has its effects activated by 0x4958b0 (`ActiveMagicManager::activateMagic` 0x454a60, called at 0x4964ce). There is no combat or player test. Unequip (0x496710, 0x4968a1) removes them item by item. [settled; r52_followups §1, r39_settle §8]

### 2.3 Constant effects and the end of a fight
- An NPC's or creature's worn constant effects are on from load, because the NPC and creature clone code equips the best items (0x49ef60, 0x4d9a20) through the equip routine. [settled; r52_followups §1] The mobile is added in the same cell load, before the first magic pass. [open (M); r79_open_rows §6]
- `stopCombat` 0x558720 calls 0x52d010 (at 0x55888c), which drops the effects of every constant-effect item (enchantment type 3) on the actor's record entry list (reference +0x28, list at +0x58). It runs for every actor except the player (the test is the kind byte +0x228 != 2: 0 creature, 1 NPC, 2 player), once per end of combat, and also clears the friendly-fire counter +0x36e. `startCombat` 0x530470 / AddEnemy (0x530656) calls the mirror 0x52cf40, which adds them again; for the player it also shows a message. So NPCs and creatures carry their constant effects while peaceful, lose them when a fight ends, and get them back at the next fight. [corrected; r52_followups §1, r39_settle §8 over r37 §3, which said nothing puts them back until the item is equipped again and that the player was only probably excluded]
- 0x52d010 does not test "equipped", but the list it walks is the worn list (r69_open_rows §10); whether an unequipped item can be on it was not read (an unequipped one has no effect in normal play). [open (M); r39_settle §8]
- The Code Patch (fix 190) removes the 0x52d010 call. [settled; r37 §3, r39_settle §8]
  App (as of r37): the Preview keeps worn effects (the patched state).

### 2.4 Armor piece rating used when equipping
- `Armor::calcItemARWithNPCBase` 0x4a0fd0 (also called `ComputeArmorPieceRatingAlt`) and `calcActorARWithMACT` 0x4a1120: rating × the actor's skill for the piece's weight class ÷ iBaseArmorSkill. Weight classes are light (skill 0x15), medium (skill 2), heavy (skill 3); r27 read them as the NPC skill offsets Light +0x9b, Medium +0x88, Heavy +0x89. [settled; r52_misc §2, r27 §2]
- A piece of weight 0 returns the record's rating unscaled, whatever the skill; `getWeightClass` 0x4a0f30 gives light for weight 0. This is how bound armor is rated (a fresh bound piece is whole). [settled; r52_misc §2] Any condition scaling is the caller's. [settled; r69_open_rows §10]
  App (as of r52_misc): `92_wg_combat.js` `armorRating` and `boundPick` count a bound piece's record rating unscaled in its slot.

Sources: [r109_autoequip_shields_disabled_lists](archive/r109_autoequip_shields_disabled_lists.md), [r27](archive/r27.md), [r30](archive/r30.md), [r34](archive/r34.md), [r37](archive/r37.md), [r39_settle](archive/r39_settle.md), [r39_wear](archive/r39_wear.md), [r40_mcp_a](archive/r40_mcp_a.md), [r46_classes](archive/r46_classes.md), [r52_followups](archive/r52_followups.md), [r52_misc](archive/r52_misc.md), [r10](archive/r10.md),
[r69_open_rows](archive/r69_open_rows.md),
[r70_open_rows](archive/r70_open_rows.md)

## 3. The NPC auto-equip pass (0x4d9a20)

The NPC constructor (0x4d8300) calls the auto-equip pass 0x4d9a20 at load. It walks the inventory in order and equips as it goes: armor (ARMO 0x4f4d5241), then clothing (CLOT 0x544f4c43), then the weapon pick. [settled; r27 §2, r30 §5, r37 §3]

- Armor: rating by 0x4a0fd0 (section 2.4; weightless pieces use their raw rating). Equipped only if strictly greater than the armor already worn in that slot (0 if none) and greater than the Unarmored floor, Unarmored² × fUnarmoredBase1 × fUnarmoredBase2 (Unarmored at +0x97; GMSTs 0x3e6 = 998 and 0x3e7 = 999). A tie keeps the first. [corrected; r39_settle §6 over r39_backlog S6 and r37 §3, which said the two GMST terms were read but not named]
- The exe defaults of the floor GMSTs are fUnarmoredBase1 0.05 and fUnarmoredBase2 0.1. [settled; r39_wear, r10 §3]
- Clothing competes only with clothing of its slot (slot byte +0xa8). The compared quantity is the clothing object's virtual at vtable+0xa0 (class vtable 0x748634, built at 0x4a2c70; slot address 0x7486d4 -> 0x4adfb0), which returns the u16 at object +0xb0: the record's value (CLDT). It is worn only if no clothing is in that slot or its value is strictly greater. [settled; r39_backlog S6 over r27 §2 and r37 §3, which rated the value rule medium]
- Beast races (race flag +0xd8 bit 1) skip armor that lists a head part (0) or a foot part (0x0f or 0x10), and clothing that lists a foot part only (not a head part). Hair does not count; there is no fallback by type. [settled; r39_backlog S6, r37 §3, r27 §2]
- Weapon: the NPC's highest weapon skill above 0 among those it has a weapon for, in the order Long Blade, Axe, Spear, Short Blade, Marksman, Blunt; within it, the weapon with the highest single attack maximum (largest of the three damage maxima); a later weapon wins a tie. No arrows or bolts. [settled; r27 §2, r37 §3]
- Rings are compared like other clothing: the second goes on only when worth more than the first ring on the worn list, a third when worth more than that same ring, which it takes off. [settled; r109_autoequip_shields_disabled_lists §1]
- A bracer (9, 10) is compared with a worn bracer only, a gauntlet (6, 7) with a gauntlet; the one put on takes the other kind off. So the later wins, whatever the ratings: with the stored order (section 1) that is the gauntlet, and likewise boots over shoes and gauntlets over gloves. A weapon tie goes to the lowest type, then the later in the record. [corrected; r119_stored_order_and_copies §2 over r109_autoequip_shields_disabled_lists §1, which left the order out]
- There is no light branch: LIGH items (0x4847494c) are never touched in this pass. The mesh builder 0x4d9e10 draws whatever is in the equipped list, LIGH included (0x473930). [settled; r30 §5, r37 §3]
- App (as of r39_backlog): `src/cellviewer/commands.rs` `auto_equip` matches the beast parts ({0,15,16} for armor, {15,16} for clothing) and the strict clothing test. App (as of r109): it picks the weapon too, and differs in rings, bracers and the shield (below); `choose_kit` (npc.rs) differs more (raw rating, boots against shoes across armor and clothing, beasts by boots and shoes only, weapon by value, shield always; its clothing and first-light rules match).

Sources: [r109_autoequip_shields_disabled_lists](archive/r109_autoequip_shields_disabled_lists.md), [r27](archive/r27.md), [r30](archive/r30.md), [r37](archive/r37.md), [r39_backlog](archive/r39_backlog.md), [r39_settle](archive/r39_settle.md), [r39_wear](archive/r39_wear.md), [r10](archive/r10.md)

## 4. NPC torches (0x524e40)

Lights are equipped by the actor state machine: `RunActorStateMachine` 0x52eaa0 calls 0x524e40 (701 bytes) after the scan 0x558bc0, about once a second per actor (1.0 s plus a per-actor offset +0xac). [settled; r30 §5, r42_fight]

- Only when the base form allows it (virtual +0x16c; an NPC) and the "is dark" test 0x524d00 is true. [settled; r30 §5]
  - Exterior (no interior cell loaded): the weather's current ambient colour channels summed (floats at weather +0xac, +0xb0, +0xb4), minus 3 × a player-side float (0x56b8a0 = player +0x5c8), is below 0.6 when the hour is 20.0 or earlier, below 1.2 when later. [settled; r30 §5] The player float is the vision modifier: Night Eye (magnitude / 100, held to +-1) and SetPCVisionBonus. [settled; r69_open_rows §4]
  - Interior (cell flag 0x4 clear): the cell's ambient colour sum minus the same player term is below 0.8. [settled; r30 §5] Flag 0x4 is "sleeping is illegal": such an interior is never dark; an exterior cell's flag is not looked at [r72_guesses_and_rows §3]. An interior with the "behave like exterior" bit is tested the same way, and by the hour below as well. [corrected; r69_open_rows §4 over r30 §5 (not dark)] 0x524e40 is one of the 21 callers of the behave-like-exterior (0x80) test. [settled; r44_cells]
- Time gate, exterior only (no cell, or behave-like-exterior): the hour (GameSettings+0xa8 -> +0x34) must be below 6.0 or above 20.0, and a random 0-9 roll thins it after dusk: below 6 or above 20.24 passes on 90% of calls, above 20.18 on 70%, above 20.12 on 50%, above 20.06 on 30%, 20.0-20.06 on 10%; between 6.0 and 20.0 never. Retried every call. In an interior there is no hour gate: any hour, if dark by the ambient test. So the chance rises every 0.06 hour (3.6 game minutes) and is full from about 20:15. [settled; r30 §5, r72_guesses_and_rows §3]
- It takes the FIRST light in the inventory (list order), carriable or not: the unpatched test at 0x524fba is the type alone. It equips it through 0x52c770 -> 0x4958b0 and sets state bit 0x80000 ("torch out"); there is no value or time ranking. [corrected; r33, r40_mcp_a fix 134 over r30 §5, which read the Can Carry test (LIGH flags & 2) in the Code Patch build]
- The Code Patch (fix 134) adds the Can Carry test (+0x6c & 2). [settled; r33, r40_mcp_a fix 134]
- In combat (state 0x10000) it keeps a torch only with a one-handed weapon and no shield, else puts it away. None while swimming. [settled; r69_open_rows §4]
- When it is no longer dark, the torch is unequipped and the first shield (ARMO slot 8) in the inventory is equipped again, or the shield that was displaced (+0x390). [settled; r30 §5]
- There is no beast test: +0x16c is "walks", always true for an NPC (vtable 0x749f68), so beasts take torches. [settled; r69_open_rows §4]
- App (as of r72): `18_cellpreview.js` `npcTorchOut` gives none in a room where sleeping is illegal (`roomNoSleep`) and, out of doors after 20:00, one to each NPC whose own lasting roll (`npcRoll`) passes `npcNightTenths`, everyone after 20.24, where the game rolls again until it passes. `viewcore/src/npc.rs` `held_torch` has no race test and replaces the shield.

Sources: [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r30](archive/r30.md), [r33](archive/r33.md), [r40_mcp_a](archive/r40_mcp_a.md), [r42_fight](archive/r42_fight.md), [r44_cells](archive/r44_cells.md),
[r69_open_rows](archive/r69_open_rows.md)

## 5. Prices, haggling and the barter window

Read in the game with Astra names; GMSTs are named only and take their values from the load order. [settled; r52_services intro]

### 5.1 Shared terms
- `fp = max(0, fFatigueBase - fFatigueMult * (1 - fatigue/maxFatigue))`, computed for each side from its own fatigue. `disp` is the computed disposition (see the dialogue topic). `trunc` drops the fraction. [settled; r52_services intro]

### 5.2 The price of any trade or service (`determineBarterPrice` 0x52aa50)
- A creature charges the base price. For an NPC:
  - `pc = (disp - 50 + Mercantile + 0.1*Luck + 0.2*Personality) * fp_pc`
  - `npc = (Mercantile + 0.1*Luck + 0.2*Personality) * fp_npc`
  - Mercantile is capped at 100 and each attribute term at 10, on both sides.
  - `buy = 0.01 * (100 - 0.5*(pc - npc))`, `sell = 0.01 * (50 - 0.5*(npc - pc))`
  - When the player pays, the multiplier is `buy`; when the player is paid, `min(buy, sell)`.
  - Price: multiplier below 1, `trunc(base*mult)`; otherwise `base + trunc((mult-1)*base)`. At least 1.
  [settled; r52_services §1]
- Callers: barter tiles, training, travel, spells, repair, spellmaking, enchanting. [settled; r52_services §1]
- The Code Patch's Mercantile fix changes 0x52aa50 (0 for a 0-value item, modifiers halved, the cap branch removed). [settled; Play 2026-12-28, r40_mcp_a fix 2]

### 5.3 Haggling (`game_barterOffer` 0x5a66c0, `barterBargainAdjust` 0x52ad30)
- An offer no worse for the merchant than the asking total is accepted without a roll. [settled; r52_services §2]
- Otherwise `percent` is, buying, `trunc(100*(asked - offered)/asked)`; selling, `trunc(100*(offered - asked)/offered)`. [settled; r52_services §2]
- Accepted when `rand 0..99 <= fBargainOfferBase + fBargainOfferMulti*percent + |trunc(pcH - npcH)|`, where `pcH = (fDispositionMod*(disp-50) + Mercantile + 0.1*Luck + 0.2*Personality) * fp_pc` and `npcH` is the same without the disposition part. No caps here. Buying and selling give the same chance (the difference is taken as an absolute value). [settled; r52_services §2]
- A creature accepts only a percent of 0 (0x52ad30): the asking total, or less than one percent off it. [settled; r52_services §2]
- On a rolled success the player's Mercantile gets `percent * use value 0`; the exercise is at 0x5a6777. [settled; r52_services §2, r52_rest_level]
- After the offer (`ui_onBarter` 0x5a6f90): accepted and refused offers change disposition by `iBarterSuccessDisposition` / `iBarterFailDisposition`, recorded as temporary (undone at Goodbye, 0x5bf7c0). NPCs only. [settled; r83_open_rows §1]
- The barter window closes after an accepted offer. A merchant without the gold only refuses (`sBarterDialog2`); no lower counter-offer of its own was found. [settled; r52_services §2]

### 5.4 Barter gold
- Once the merchant's barter gold differs from the record's value, it returns to it when `fBarterGoldResetDelay` hours have passed since the stamp; checked when the barter window opens (`game_checkBarterGoldReset` 0x5a2f10, `resetBarterGold` 0x521af0). [settled; r52_services §2]
- The stamp (0x5a2f10): set when the window opens with the record's gold and no stamp yet, and at a reset. Reset when `trunc(stamp + delay) <= trunc(24 * DaysPassed + GameHour)`. [settled; r52_services §2]
- Spells and travel (0x616690, 0x6195f0) add their price to the barter gold and set no stamp: gold paid that way before the first barter is lost when that window opens. Training also pays into the barter gold. [settled; r52_services §2, §5, §6, §7]
  App (as of r52_services): stamps each payment.

### 5.5 The barter window
- What the merchant trades (`ui_MenuBarter_serviceActorCanTradeTile` 0x5a5f00): an item with an enchantment passes on the service bit 0x1000; otherwise (and for an enchanted item without that bit) its type's bit decides: WEAP and AMMO 0x1, ARMO 0x2, CLOT 0x4, BOOK 0x8, INGR 0x10, LOCK 0x20, PROB 0x40, LIGH 0x80, APPA 0x100, REPA 0x200, MISC 0x400 (never a key), ALCH 0x2000. Any other type does not trade. [settled; r52_services §10]
- What is on sale (`UiInventoryController::addMerchantItems` 0x6337c0): the merchant's inventory; then, in the player's current cell only, every container whose owner is the merchant's record (all of its contents), and every loose thing owned by it that is not the werewolf robe or a light that cannot be carried, weighs something, and passes the trade test. Faction ownership does not count. [settled; r52_services §10] The "weighs something" test reads vtable +0x9c, `getWeight` by the project's types. [open (M); r92_scripts_items_keys §3]
- The merchant's pane lists what passes (`ui_MenuBarter_updateTiles` 0x5a5620). Dropping one of the player's things the merchant does not trade gives `sBarterDialog4` (`ui_MenuBarter_onDropFromCursor` 0x5a4820). [settled; r52_services §10]
- A tile's price is `determineBarterPrice` of count × the tile's value, added to a running total (0x5a4820). [settled; r52_services §10]
- Tile value (`ui_getInventoryTileBarterValue` 0x5a46e0): the object's value, then by type when the item has its own data: LIGH `trunc(time left / light time (+0x60) * value)`; LOCK, PROB, REPA `trunc(uses left / max uses * value)`; WEAP, ARMO `trunc(condition / max condition * value)`; a MISC soul gem with a creature soul: value × the creature's soul (+0xb0), in integers. ALCH takes the record's 16-bit value (+0x58). Without item data, the plain value. [settled; r52_services §10]
- The offer (`ui_onBarter` 0x5a6f90): a total at or below 0 needs the player's gold (`sBarterDialog1`), above 0 the merchant's barter gold (`sBarterDialog2`); gold moves between the player and the barter gold. [settled; r52_services §10]

Sources: [r52_services](archive/r52_services.md), [r52_rest_level](archive/r52_rest_level.md), [r40_mcp_a](archive/r40_mcp_a.md)

## 6. Persuasion (`persuade` 0x529d10, `ui_onPersuade` 0x600230)

The arithmetic is read instruction by instruction. [settled; r52_services §3]

- Player: `P = Personality/fPersonalityMod`, `L = Luck/fLuckMod`, `R = reputation*fReputationMod`, `V = level*fLevelMod`. The NPC the same with its own values. Skills are not capped here. [settled; r52_services §3]

| | player | NPC |
|---|---|---|
| r1 | (R+L+P+Speechcraft)*fp | (R+L+P+Speechcraft)*fp |
| r2 | r1 + V (level not scaled by fp) | (V+R+L+P+Speechcraft)*fp |
| r3 | (Mercantile+L+P)*fp | (Mercantile+R+L+P)*fp |

[settled; r52_services §3]

- `d = 1 - 0.02*|disp - 50|`. Targets, each raised to `iPerMinChance` if lower: admire and taunt `d*(pc.r1 - npc.r1 + 50)`; intimidate `d*(pc.r2 - npc.r2 + 50)`; bribe `d*(pc.r3 - npc.r3 + 50) + fBribe10Mod / fBribe100Mod / fBribe1000Mod`. Success when `rand 0..99 <= target`, but Taunt needs `<`. [corrected; r72_guesses_and_rows §12 over r52_services §3 (`<=` for all)]
- `temp` is the disposition change shown during the talk, `perm` what stays after Goodbye. [settled; r52_services §3]
- Admire and bribe: `c = trunc(fPerDieRollMult*(target - roll))`; on success `c` is at least `iPerMinChange` (no floor on failure, c <= 0). `temp = trunc(c*fPerTempMult)`; `perm = trunc(applied temp / fPerTempMult)`, where "applied" is after disposition is held to 0..100. [settled; r52_services §3]
- Intimidate: `m = trunc(target - roll)` (1 if equal), `f = m*fPerDieRollMult*fPerTempMult`, `c = -|trunc(m*fPerDieRollMult)|`. Success: flee rises by `trunc(f)` and fight falls by the same, each at least `iPerMinChange`; disposition rises now by `|trunc(c*fPerTempMult)|` and the same divided by `fPerTempMult` is subtracted permanently. If `|c| < iPerMinChange` on success, disposition does not change at all. Failure: `temp = trunc(c*fPerTempMult)`, `perm = c`. [settled; r52_services §3]
- Taunt: `m = |trunc(target - roll)|`, `f` as above. Success: fight rises and flee falls, each at least `iPerMinChange`. `c = trunc(-m*fPerDieRollMult)` (on success at least `iPerMinChange` in size, negative). `temp = trunc(c*fPerTempMult)`, `perm = trunc(applied / fPerTempMult)`. A failed taunt also lowers disposition. [settled; r52_services §3] When the roll equals the target the taunt fails with `m` = 0: disposition, fight and flee do not change (0x52a62e-0x52a785). [corrected; r72_guesses_and_rows §12 over r52_services §3 (a leftover value)]
- Fight and flee are held to 0..100 and are not undone at Goodbye. [settled; r52_services §3]
- Practice: success gives Speechcraft use 0, failure use 1. A successful bribe gives Speechcraft use 0, then Mercantile receives Speechcraft's use-1 amount (not a Mercantile value). Gold moves only when the bribe succeeds. [settled; r52_services §3]
- The reply is the Persuasion-type dialogue for that outcome (persuasion table at 0x7932d0: Info Refusal, Admire Success/Fail, Intimidate S/F, Taunt S/F, Service Refusal, Bribe Success/Fail), and its result script runs. [settled; r52_services §3, r14]
- Neither intimidate nor taunt starts a fight on the spot: `persuade` 0x529d10 and `ui_onPersuade` 0x600230 change
  disposition, Flee and Fight only. A fight comes from the reply's result script or from the actor's next look round (once
  a second, ai_and_actors 5.2), after the window. [settled; Play 2026-12-28]

Sources: [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r52_services](archive/r52_services.md), [r14](archive/r14.md)

## 7. Service refusal
- Each service button first filters the "service refusal" persuasion dialogue (index 7) for the speaker. A passing response with text is shown, its script runs, and the window does not open. All seven service buttons do so, Persuasion does not. [settled; r52_services §4, r83_open_rows §2]
- The Code Patch (fix 84) changes the Service Refusal choice test in `TestInfoConditions` 0x4b0190 (site 0x4b1242) to take the service type as the choice. [settled; Play 2026-12-28, r40_mcp_a fix 84]

Sources: [r52_services](archive/r52_services.md), [r40_mcp_a](archive/r40_mcp_a.md)

## 8. Training (`ui_showTrainingWindow` 0x617b20, `onTrain` 0x618190)
- Offered: the trainer's three highest skills. [settled; r52_services §5]
- Price: section 5.2 (paying) applied to `trunc(iTrainingMod * player's current skill)`. Too dear: greyed, and a click does nothing. [settled; r52_services §5]
- Refused in this order: the player's skill above the trainer's (equal is allowed); not enough gold; the player's skill not below the governing attribute. [settled; r52_services §5]
- Every value in the three lines above is the CURRENT one, fortified and drained parts counted (0x617b20, 0x618213-0x61831a), the trainer's too; the Code Patch's fix 33 takes base ones. [settled; Play 2026-12-28]
- Effect: base skill +1. Level progress and the attribute's counter rise by the class settings swapped (test at 0x61835f): `iLevelupMajorMult` for the class's minor skills (the first of each pair), `iLevelupMinorMult` for its major ones; a misc skill adds only `iLevelupMiscMultAttriubte` to the counter. No specialization count, and the skill's experience is kept. With the exe defaults (2 and 1) a trained minor skill gives 2, a trained major 1; with both 1 (the usual data) nothing shows. [corrected; r52_rest_level §0 over the first reading of r52_services §5, which applied the class settings unswapped]
- Gold goes to the trainer's barter gold. The dialogue closes, the screen fades, 2 hours pass as waiting, and the level-up message shows if progress reached `iLevelupTotal`. [settled; r52_services §5, r52_rest_level]

Sources: [r52_services](archive/r52_services.md), [r52_rest_level](archive/r52_rest_level.md)

## 9. Travel (`ui_showTravelService` 0x619170, `onClickDestination` 0x6195f0)
- Destinations: the NPC record's travel list. [settled; r52_services §6]
- Player outside an interior: `distance` is straight-line to the destination's position; the base price is `trunc(distance / fTravelMult)`; hours = `trunc(distance / fTravelTimeMult)`. [settled; r52_services §6]
- Interior (the test is exterior grid X and Y both 0, so exterior cell 0,0 counts too): price `trunc(fMagesGuildTravel)` with no barter, and no time passes. The same price applies if the base price comes to 0. [settled; r52_services §6]
- Each listed price is `determineBarterPrice` of the base (guild fare or distance) × the follower count; a row dearer than the player's gold is greyed (0x619170). On the click, an interior's fare is `fMagesGuildTravel` with no barter. [settled; r52_services §6]
- Followers: active, enabled followers not on an escort package, within `512 + 128*n` units, n being the friendly list's size with the player in it. If the count is above 0 the price is multiplied by it (one follower costs the same as none). [settled; r52_services §6]
- Order: the hours pass first (world hour by hour, actors recover), then the follower price and the gold check; then gold moves to the travel NPC's barter gold, and the player and followers are placed. [settled; r52_services §6]
- Each travel hour also calls `restRecoverStats(false)` (0x52b610, called from travel at 0x619809) on the actors after the hour's own waiting recovery, so health and magicka come back as in sleep. The actors are every entry with a reference in the world controller's list of mobile actors (+0x33c, the list `game_restOneHour` walks too; Ghidra's field name there is wrong), so followers and bystanders recover as the player does. [settled; r52_services §6, r52_rest_level] That this list is all simulated mobiles is inferred. [open (M); r52_services §6]
- Followers are taken by `game_cellChangeWithCompanion` 0x45c9b0, with the same test as the fare (active, not disabled, not escorting, within `512 + 128*n`), placed at the arrival spot; not into an interior that does not behave as an exterior when the follower's script has a short `stayoutside` at 1. It is called from two places only, a load door's activation and the travel service. Who comes is taken from the player's friendly list as it stands, before the player moves; being in a fight makes no difference. [settled; r52_services §6]
- The other cell changes use `game_cellChange` 0x45cef0, which moves the player alone: Recall, both Interventions, jail, a script's Position and PositionCell, a load. [settled; r52_services §6]

Sources: [r52_services](archive/r52_services.md), [r52_rest_level](archive/r52_rest_level.md)

## 10. Spells sold (`ui_showSpellsWindow` 0x616360, `onBuy` 0x616690)
- Price: section 5.2 (paying) on `trunc(fSpellValueMult * spell's magicka cost)`. Too dear: greyed. [settled; r52_services §7]
- Spells already known are not listed, and there is no type filter: every entry of the NPC's spell list is offered. [settled; r52_services §7]
- A purchase adds the spell, moves the gold to the NPC's barter gold, plays the gold sound and opens the window again. [settled; r52_services §7]

Sources: [r52_services](archive/r52_services.md)

## 11. Repair
- By an NPC (`ui_showRepairService` 0x615170, `ui_onRepairService` 0x6155c0): `step = max(1, maxCondition / max(1, value))`, `base = trunc(fRepairMult * ((maxCondition - condition) / step))`, both divisions integer, then section 5.2 (paying). It restores full condition, moves the gold to the NPC's barter gold, sets the item script's `OnPCRepair` and plays `repair`. [settled; r52_services §8]
- By the player with a tool (`game_attemptRepair` 0x60ecd0): `x = (Armorer + 0.1*Strength + 0.1*Luck) / fp`; success when `rand 0..99 < x`; restored = `max(1, trunc(fRepairAmountMult * tool quality * roll))`. The division by `fp` is what the code does (a tired player gets a higher number). Each attempt uses one tool charge. Success exercises Armorer's first use value. After every attempt, failed ones too, the item script's `OnPCRepair` is set (`ui_MenuRepair_onClickItemRepairRecharge` 0x60e260). [settled; r52_services §8]

Sources: [r52_services](archive/r52_services.md)

## 12. Spellmaking and enchanting
Read in /Morrowind.Original.exe, the sums in the disassembly. Spellmaking 0x620b30-0x623350, enchanting 0x5c18d0-0x5c72e0,
the values window 0x61a690-0x61c830. [settled; Play 2026-12-28, over r52_services §9 where it was M]

- Effects offered (0x621ce0, 0x5c3500): every effect with MGEF flag 0x200 (spells) or 0x400 (enchantments) that a type-0
  spell of the player or its race has, once, sorted by name. At most eight chosen (sNotifyMessage28); an effect without a
  skill or attribute only once (sOnetypeEffectMessage), one with a skill or attribute again, even for the same one.
- Values (0x61a9c0): both magnitudes 0 to 100 x the effect's size (record +0x104), starting at 0; duration 1 to 1440,
  starting at 1; area 0 to 50, shown only for an effect that can be on Touch or Target. OK refuses a first magnitude above the
  second (sSetValueMessage01). Range starts on Touch unless the effect can only be on Self, and goes Self, Target, Touch by the
  effect's fixed flags; on Self the area goes to 0. For a constant enchantment the range is Self, whatever the effect allows,
  the duration is hidden and the area stays. The memory order of MEDT's last three floats is size (+0x104), speed (+0x108),
  size cap (+0x10c), as in the file (24, 28, 32: read whole into +0xec).
- The running sum R (0x622020, 0x5c3840), with area A, duration D, magnitudes lo and hi (each 0 counts as 1), b the base cost:
  - spellmaking: `R += (b*0.05*A + b*0.1*(lo+hi)*0.5*(D+1)) * fEffectCostMult`
  - enchanting: the same with `D`; constant effect: D is 100 when A, lo and hi are all 1, else
    `trunc(fEnchantmentConstantDurationMult)`.
  - then R at least 1, then R x 1.5 when that effect is on Target.
- A spell: cost trunc(R); price section 5.2 (paying) on trunc(fSpellMakingValueMult * R). Chance shown (0x6224e0): 2 x the lowest
  skill among its effects' schools - trunc(R) + 0.2 Willpower + 0.1 Luck; no fatigue, no limits.
- Buy (0x622740), checks in order: no effect sNotifyMessage30, no name sNotifyMessage10, cost or price 0 sEnchantmentMenu8,
  gold sNotifyMessage12. The speaker's gold grows by the price. The record: type 0, no flags, magnitudes 1 for an effect without
  one, duration 1 for one without. Sound `spellmake success`; the window closes.
- An enchantment's points are not R but the sum of R after each effect, cut to a whole number each time: an early effect counts
  once more for each one after it. They must fit the item: trunc(its enchantment points * fEnchantmentMult) (0x5c5490). The
  cast cost shown (0x5c6510) is max(1, trunc((110 - Enchant) * 0.01 * points)); the soul must hold that much.
- Cast types (0x5c6050): a scroll cast once; ammunition and thrown weapons on strike; other weapons on strike or when used;
  armor and clothing when used; constant after these with a soul of iSoulAmountForConstantEffect or more (not for a scroll,
  ammunition or a thrown weapon).
- Choosing an item writes its name in the name box; only scrolls of the books, nothing enchanted already (0x5c6b40).
  Worn things are offered too, with the worn mark (0x5d3e70, 0x5d46b0). [settled; r73_reading_list §2] The one used is removed with its own data
  (0x499550); nothing takes it off the worn list, a fault of the game [settled; r90_magic_and_player §1]. App: Play offers them
  with the worn mark, for one's own and a service alike, and by default leaves the worn entry of a worn piece made from, with
  nothing carried behind it, as the game does (`95_wg_play_craft.js` `enchantable`, `makeEnchantment`; `95_wg_play_menus.js`
  `WgCopies.leaveWorn`); Options > Wraithguard "Enchanting takes a worn piece off" is Play's fix, off at first. What the game
  does next with the entry left (figure, rating, weapon, condition, a save) is [open; r90_magic_and_player §1].
- Create or Buy (0x5c3d90), in order: at a service, an item or gem stolen from that NPC or its faction is kept, reported as a
  theft (sNotifyMessage49), and the talk ends (0x5c6ca0); no gem sNotifyMessage52; points over the item's (0 with no item)
  sNotifyMessage29; no effect sEnchantmentMenu11; no name sNotifyMessage10; no item sNotifyMessage11; cast cost 0
  sEnchantmentMenu8; the soul below the cast cost sEnchantmentMenu10; gold sNotifyMessage12, and the window starts over empty.
  Price at a service: section 5.2 on trunc(fEnchantmentValueMult * R).
- A service always succeeds. One's own rolls once for each effect (0x5c6280), the first failure ending it: rand % 100 below
  trunc((trunc(Enchant - fEnchantmentChanceMult * R at that effect) + trunc(0.2 Intelligence) + trunc(0.1 Luck)) * fatigue
  term), for a constant effect x fEnchantmentConstantChanceMult and cut again. The window does not show it. Failure
  (0x5c6390): sNotifyMessage34, sound `enchant fail`, the gem used, the item kept.
- The gem goes made or failed; Azura's Star only loses its soul (and then no success message comes). OnPCSoulGemUse in the
  gem's script is set to 1.
- The records: the enchantment has the type, cost = points, charge = the soul's value (a constant one too), duration 0 and
  range Self for a constant one, magnitudes 0 kept. The item is a copy of the old record with the new name, no script and the
  enchantment, its value unchanged; one of a stack; the old copy's condition and state are dropped, so it comes whole.
  Sound `enchant success`, sEnchantmentMenu12, Enchant use 2 (one's own only, call 0x5c4cb6). The window closes.
- The exe's own defaults: fSpellMakingValueMult 1, fEnchantmentValueMult 1, fEnchantmentMult 1, fEnchantmentChanceMult 3,
  fEnchantmentConstantDurationMult 100, fEnchantmentConstantChanceMult 0.5, iSoulAmountForConstantEffect 400, fSoulGemMult 3.

Sources: [r73_reading_list](archive/r73_reading_list.md), [r52_services](archive/r52_services.md)

## 13. Locks, keys and traps

### 13.1 A reference's lock
- The lock node: level +0x0, key +0x4, trap +0x8, flags +0xc (bit 0 = locked). [settled; r52_misc A reference's lock]
- Loading (`loadReference` 0x4de380, FLTV at 0x4e0509, KNAM at 0x4df673): FLTV above 0 locks at that level; FLTV 0 or less leaves it unlocked with the level kept as its size. A KNAM key that resolves also sets the locked bit, whatever the level. [settled; r52_misc A reference's lock] That step is skipped by one loader flag, the loading or saving byte +0xb375. [settled; r92_scripts_items_keys §3]
- Activating a scripted thing (`Reference::activate` 0x4e9610): the script is told first; when its `Activate` runs the default action, the lock, key and trap are tested then as for any other. A locked container sounds `LockedChest`, a door `LockedDoor`. [settled; r61_stolen_goods §5]

### 13.2 The Lock and Open effects
- Lock (0x45f9a0): a door or container, not an organic one. It locks at the magnitude when the object is unlocked or its level is lower; it never lowers a level. Refused, it shows no message (sMagicInvalidTarget is Soul Trap's alone); the effect's hit visual and sound still play (0x518460). Success plays "Open Lock" and shows sMagicLockSuccess. [settled; r52_followups §3, r69_open_rows §5, r72_guesses_and_rows §6]
- Open (0x45fb40): the same object kinds, and only one that already has lock or trap data. It unlocks when the lock level is at most the magnitude, plays "Open Lock" and shows `sMagicOpenSuccess`. It does not touch the trap. [settled; r52_followups §3]
- Open on an owned object the player may not use is a trespass, whether or not it unlocks, when someone notices and witnesses. Allowed: no owner; the player; an NPC's object whose global is set and not 0; a faction's object when the player is a member with the required rank. [settled; r52_followups §3]

### 13.3 Lockpicks and probes
- Gate (`canPickProbeObject` 0x4eb0d0): a lockpick needs lock data with a level over 0, the locked bit, and a use left; a probe needs a trap and a use left. Otherwise nothing happens: no wear, no message, no crime. [settled; r54_play_skills §4]
- Use (`playerGameInputHandler`): Invisibility ends, the attempt is made, then Trespass if the reference's owner is an NPC other than the player with no global, or a global at 0. [settled; r54_play_skills §4]
- The attempt (0x4eb160): one use off the tool. x = Security + 0.2 × Agility (float at 0x749544) + 0.1 × Luck (0x7475f4). [settled; r54_play_skills §4]
  - Lock: x = x × quality × fatigue term + `fPickLockMult` × level. Opens when x > 0 and rand%100 <= x (the locked bit flips, the level stays). Otherwise `sLockFail` when x > 0, else `sLockImpossible`.
  - Trap: x = (x + `fTrapCostMult` × the trap spell's magicka cost) × quality × fatigue term. Disarmed when x > 0 and rand%100 <= x (the trap is removed). Otherwise `sTrapFail` when x > 0, else `sTrapImpossible`.
  [settled; r54_play_skills §4]

Sources: [r72_guesses_and_rows](archive/r72_guesses_and_rows.md), [r52_misc](archive/r52_misc.md), [r52_followups](archive/r52_followups.md), [r54_play_skills](archive/r54_play_skills.md), [r61_stolen_goods](archive/r61_stolen_goods.md)

## 14. Leveled lists and leveled spawns

### 14.1 The placed creature list
- `LeveledCreature::spawnLeveledReference` 0x4cfa90 stands in the class's vtable (0x749a94) where other classes load their model, so it runs when the reference's 3D would be made. The reference gets an empty node named after the list; no marker mesh is ever loaded. [settled; r65_leveled_spawns §1]
- If it has a spawn already (`getLeveledBaseReference` 0x4e7ee0, attachment LeveledData), nothing more happens. Otherwise it picks. [settled; r65_leveled_spawns §1]
- The pick becomes a new reference at the placed one's position and rotation, with its scale, in its cell, with its script. The two are linked both ways (`resolveLeveledSource` 0x4e7f30) and marked modified, so a save keeps them. [settled; r65_leveled_spawns §1]
- `addReferenceToSceneGraph...` 0x486330 skips deleted references, and location markers of every type but lights and activators; it does not ask for disabled. Disabled references of every type get their 3D, then 0x485fe0 hides it. So a list that is disabled when its cell loads spawns at once. [corrected; r109_autoequip_shields_disabled_lists §3 over r65_leveled_spawns §1] App (as of r109): it waits until the list is enabled.
- The rest-interruption creature is also picked through `LeveledCreature::resolve` 0x4cf870 (called at 0x635236 in the hourly rest pass 0x6350b0) and placed by `Cell::insertReference` 0x4dc030 (0x635368). [settled; r52_rest_level]

### 14.2 The pick (creatures 0x4cf870, items 0x4d0bd0)
- An empty list gives nothing. Chance None: nothing when rand % 100 is below it. [settled; r65_leveled_spawns §2]
- The level is the player's. The list is walked in its order and the walk ends at the first entry over that level. Each higher level met starts the choice again from that entry, unless "calculate from all levels" is set (LEVC flag 1, LEVI flag 2). One of the entries since is taken, rand % their number. Entries of level 0 alone give nothing. [settled; r65_leveled_spawns §2]
- A list picked is rolled in turn, with its own Chance None. Nothing stops a list from holding itself. [settled; r65_leveled_spawns §2]

### 14.3 Leveled items in inventories
- `resolveLeveledLists` 0x49a190 runs when an NPC, creature or container gets its own copy of its record (an actor when it is made; a container when first opened), when a container's menu closes, and in `resurrect`. One roll for the whole count, or one each (LEVI flag 1). A restocking (negative) count stays negative. [settled; r65_leveled_spawns §2]
- A leveled item placed in the world is never rolled: the item pick is called by inventories only. [settled; r65_leveled_spawns §2] Its mesh path is empty, so it shows nothing. [settled; r109_autoequip_shields_disabled_lists §4]

### 14.4 When a placed list is rolled again
- `scanClearRespawnCorpses` 0x4e29b0 runs as a cell's 3D is made (0x486112, 0x48ff18), not while a game is saved or loaded (data handler +0xb375, set by saveGame, loadGameIngame, loadGameMainMenu). [settled; r65_leveled_spawns §3]
- For each list in the cell: a spawn whose body is past its time is deleted and the link cleared; a list with no spawn has its link cleared too. The 3D is made next, so both are rolled again. A living spawn is kept for good. [settled; r65_leveled_spawns §3]
- `resolveLeveledSource` with a new source frees the old spawn: destroyed when it is dead or within 8192 units of the list, else only marked deleted. While saving or loading it is only marked. [settled; r65_leveled_spawns §3]
- `expireCorpse` 0x4ebcf0 (a body cleared out of the loaded cells, or Dispose of Corpse) clears the link in the first case. Dispose of Corpse only deletes the body, whose time runs on, so the scan frees the list once it is up. [settled; r109_autoequip_shields_disabled_lists §5, r65_leveled_spawns §3]

Sources: [r109_autoequip_shields_disabled_lists](archive/r109_autoequip_shields_disabled_lists.md), [r65_leveled_spawns](archive/r65_leveled_spawns.md), [r52_rest_level](archive/r52_rest_level.md)

## 15. Corpses
- `checkCorpseDecay` 0x4e28f0: the actor is dead, its record not persistent (flag bit 10, 0x400), and strictly more hours than the delay have passed since its stamp: `fCorpseRespawnDelay` with the Respawn flag (result 2), else `fCorpseClearDelay` (result 1). Now = DaysPassed × 24 + GameHour. [settled; r65_leveled_spawns §4, r58_open §13]
- The stamp is +0xf4, a 16-bit whole number (the import calls it lastBarterHoursPassed), written by `onDeath` (0x523c97). [settled; r65_leveled_spawns §4]
- Result 1 deletes the body; 2 calls `resurrect`: vitals full, inventory made again from the record (lists rolled), back to the start spot. For a leveled spawn both delete it. [settled; r65_leveled_spawns §4]
- The exe's own fallback for both delays is 6 hours; the masters set 72. It counts game time and is looked at only as the cell comes in. [settled; r65_leveled_spawns §4]
- The Respawn flag is bit 0x4 of an NPC's FLAG and 0x2 of a creature's or container's. [settled; r65_leveled_spawns §4]
- Dispose of Corpse (`ui_showContentsMenu`, button 0x5b7b60): offered for a dead actor, not for a container, a companion or a pickpocketed one. It first takes everything (the same routine as Take All). Then the body is deleted, unless its record is persistent: `sDisposeCorpseFail` shows and the emptied body stays. [settled; r65_leveled_spawns §4] One that respawns still lives again when its time is up (the scan reads the same stamp). [open (M); r65_leveled_spawns §4]
- A companion's things (0x5b4220, 0x5b4d70, 0x5b5d00, 0x5b7830): worn gear is offered (0x5b67e0). The profit starts at the script's float `minimumProfit`, shown only
  when there is one; what is given adds its value x count, what is taken subtracts it. Closing (0x5b7330) writes it back; under 0 a box asks first
  (sCompanionWarningMessage, 0x5b7970): the first answer writes it and ends the talk, the second stays. [settled; r73_reading_list §2]
- Copies that differ in condition, charge or owner are separate tiles (0x632db0, 0x632fc0), so a sale takes the tile's own. [settled; r73_reading_list §2]

Sources: [r73_reading_list](archive/r73_reading_list.md), [r65_leveled_spawns](archive/r65_leveled_spawns.md), [r58_open](archive/r58_open.md)

## 16. Containers fill again
- When the month turns (`advanceDay` 0x40ff50, in play and in rest alike) the global `MonthsToRespawn` drops by one; at exactly 0 `respawnContainers` 0x4c3b00 runs and the count goes back to `iMonthsToRespawn` (4). [settled; r58_open §13, r65_leveled_spawns §5, r52_rest_level]
- The program creates `MonthsToRespawn` as a short of 1 when no plugin defines it (world init 0x40e920), so the first turn of a month fills them. [settled; r65_leveled_spawns §5, r18]
- It takes every container with the Respawns flag (0x2) that was changed since its record: the changed copy is thrown away and the reference goes back to the record's contents, so what was put in is lost, leveled lists roll again when it is next opened, and taken things return. It covers every cell, loaded or not. The Organic flag is not asked. [settled; r58_open §13]
- App: `95_wg_play_rest.js` (`respawnContainers` there, the count from MonthsToRespawn and iMonthsToRespawn). [App line checked 2026-12-28]

Sources: [r109_autoequip_shields_disabled_lists](archive/r109_autoequip_shields_disabled_lists.md), [r58_open](archive/r58_open.md), [r65_leveled_spawns](archive/r65_leveled_spawns.md), [r52_rest_level](archive/r52_rest_level.md), [r18](archive/r18.md)

- iAutoRepFacMod is 2 and iAutoRepLevMod 0 in Morrowind.esm. [settled; [r85_data_rows](archive/r85_data_rows.md) §7]
