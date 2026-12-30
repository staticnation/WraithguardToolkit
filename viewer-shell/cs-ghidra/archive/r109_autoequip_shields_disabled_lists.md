# r109: the auto-equip pass's rings, bracers and shields, disabled references, leveled items, loose names (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit a0b18f1. `commands.rs` is `viewer-shell/src/cellviewer/commands.rs`, `npc.rs` is `viewer-shell/viewcore/src/npc.rs`; `.js` files are in `viewer-shell/ui/src`.
Questions: OPEN.md's rows r37 §3, r65_leveled_spawns §1 to §4, r58_open §13, and the name rows for 0x4083d0, 0x4415e0, the animation byte +0x9a and the four small functions (r57_names).

## 1. The auto-equip pass (0x4d9a20) against `auto_equip`

The pass looks up what is worn with `findEquippedArmorBySlot` 0x496e60 or `findEquippedClothingBySlot` 0x496e00: the first item of exactly that type on the worn list. `equipItem` 0x4958b0 then takes off what cannot stay.

- H. **Rings.** The second ring is compared like any other clothing: it goes on only when it is worth strictly more than the first ring found. A third goes on when worth more than the first ring found, and takes that one off. `equipItem` adds to the end of the list (0x47e360), so without a robe or skirt
  the first found is the one worn longest. A skirt and then a robe are swapped to the end of the list after each equip, which can bring a newer ring to the front; the ring compared and the ring taken off are still the same one.
  - App: `auto_equip` (`commands.rs:4577`) always puts a second ring on, and a replaced ring stays "first", where the game's next comparison is with the older one left.
- H. **Bracers and gauntlets.** They are different types (9, 10 against 6, 7), so a bracer is compared with a worn bracer only. With a gauntlet on that hand and no bracer, a bracer over the Unarmored floor goes on whatever its rating, and `equipItem` takes the gauntlet off. The same the other way round. The later one in the inventory wins.
  - App: one slot for both (`commands.rs:4551-4554`), so the better rating wins.
- H. **A two-handed weapon, bow or crossbow leaves the shield worn.** The pass's weapon goes through the same `equipItem`, which takes off only a light (r89 §6, read again in the instructions 0x49606b to 0x49610b). r37 §3's "takes the shield off" is fix 142's.
  - App: `auto_equip` (`commands.rs:4642`) and `choose_kit` (`npc.rs:1104`) drop the shield.
- H. The rest matches: the strict tests, the floor, the beast parts, boots with shoes, gauntlets and bracers with gloves, the six weapon skills. The pass is not run for `player1stperson`, nor without bit 0 of the inventory's flags.
- `choose_kit` has its own simpler choice only when no result of the pass is given to it (`worn` = none).

## 2. A shield behind a two-hander

- H. `updateOffhandVisual` 0x52d5b0 clears the shield in hand (+0x390) while a two-hander, bow or crossbow is drawn, or a spell is ready. The shield stays on the worn list.
- H. The block test 0x5557f0 asks for +0x390: **no block** in those stances. A light in hand with no weapon drawn: the shield is not in hand either if the light was found first.
- H. The armor rating 0x54d3b0 asks the worn list (0x496e60 with slot 8): **the shield still counts, with its tenth**, and 0x54d820 still picks the shield slot for wear (30 to 39 of 100).
- H. With the weapon put away the shield is back in hand and shown.
- App: the shield is gone from the rating (`commands.rs:4114` and `4148`), and `gear.shield` is one flag for the whole fight (`92_wg_combat.js:365`, `95_wg_play_fight.js:549`), whatever is drawn.

## 3. Disabled references get their 3D; a disabled list spawns

- H. `addReferenceToSceneGraphAddScriptInstance` 0x486330 tests record flag bit 5, **deleted**, then for all but lights and activators `isLocationMarker` (vtable +0x108; r106 §6). It never tests bit 11, disabled. `getSceneGraphNode` 0x4e81a0 tests only deleted as well.
- H. Disabled is asked afterwards, in `setupReferenceMobileAndVisuals` 0x485fe0: the node made is hidden, and an actor leaves the simulation. That is for every type.
- H. So r65 §1's "disabled ones of every type but lights and activators are skipped" is wrong: it took the marker test for a disabled test.
- H for the code, M for the game seen: a leveled creature list's spawn is made in the same slot as other types' 3D (0x4cfa90), and nothing there asks for disabled either. **A list that is disabled when its cell loads spawns at once**, and the spawn is its own reference, not disabled. Enabling the list later adds nothing.
  - App: a disabled list waits until it is enabled (`95_wg_play_spawn.js` `lists`).

## 4. A leveled item placed in the world

- H. A leveled item list's class (vtable 0x749aa8) has the general 3D slot (0x4ef830, 0x4ef8d0), not one of its own: nothing is picked. H. Its mesh path getter (slot +0x48, 0x432d80) gives an empty string. M. So the load gives no node and nothing shows. As the app has it.

## 5. Corpses and containers

- H. `checkCorpseDecay` 0x4e28f0 looks at the death stamp and the record only, not at whether the body was disposed of. So after Dispose of Corpse the time runs on, as `dispose` and `scan` in `95_wg_play_spawn.js` have it.
- r58_open §13's "missing in Play" is out of date: `95_wg_play_rest.js:262-277` refills the Respawns containers at the month's turn.

## 6. Names

- H. 0x4083d0 is `CursorController::loadCursorNif`: one caller, `loadCursors`. Not the general NIF loader.
- H. 0x4415e0 hides the ash, blight and blizzard nodes, picks the current weather from the region, loads the cloud and moon textures and sets the first weather change's time. One caller, `updateEnvironmentLightingWeather` (0x410245). It never turns the weather off, so `EnterCellSetCurrentWeather` fits and `inactivateWeather` does not.
- H. Animation byte +0x9a has two readers. `selectActorAnim` 0x53f2d0 picks an idle only while it is 0. `cancelAnimGroupIdle2` 0x53e020 ends the idle's action, when one is running, and clears it. So it is "a chosen idle is playing", with the group's number.
- H. 0x650360 releases the two objects at +0x21c and +0x220 of the water (`CA_Water3`), called once from its `Initialize`. 0x6567a0 asks the object at +0x20 through its slot +0x18, for `configureWaterShaders`. 0x657c50 is a one-line method that sets byte +4, in the vtable 0x74b6b0 of the water's scene object. 0x53a1b0 empties a small record, and only exception clean-up calls it.
  M. What the byte of 0x657c50 is for, and which local 0x53a1b0 cleans, were not followed.

## 7. Older notes checked again for the ledger

- H. `checkAlarmRadius` 0x5704b0 (every active NPC but the victim within fAlarmRadius of it, in its cell when the player is indoors) and `detectAttack` 0x570c60 (the first active actor not in the attacker's group, within that radius, in the same cell indoors, with a line of sight and a sneak roll that notices):
  `commitCrime` (`73_wg_scripts.js:1960`) does both.
- H. The moon's alpha 0x445780 is the least of three: the glare, the hour's fade and the angle's fade. `moon` in `25_sky.js` has the same three and the same least. One difference, for changed ini hours only: when the hours do not cross midnight (fade in before fade out on one day), the game hides the moon only after the fade-out's end and before the fade-in's start **at once**, which never holds, so it shows at full outside them; the app hides it.
- H. Fortify Maximum Magicka (effect 84, 0x4626e0) adds 0.1 a point to the actor's magicka multiplier for as long as it runs, from any source, and works out the maximum again. App: only a race's or birthsign's ability at character creation counts (`95_wg_play_chargen.js:72`). A spell, a potion or a worn constant enchantment with it does nothing
  (`92_wg_combat.js` `effects` and `95_wg_play_fight.js` `constants` have no 84).

## Proposed names (`names.tsv` unchanged)

0x4083d0 `CursorController_loadCursorNif`; 0x4415e0 `WeatherController_enterCellSetCurrentWeather`; 0x650360 `CA_Water3_releaseSurfaces` (M: what the two objects are); 0x486330 `DataHandler_addReferenceToSceneGraphAddScriptInstance`.

## Recommended changes, ranked

1. H. Keep the shield worn under a two-hander, bow or crossbow, so its armor counts (`commands.rs:4642`, `npc.rs:1104`, `95_wg_play_menus.js:289`), and let it block only when it is in hand: a one-hander, a thrown weapon or nothing drawn, no spell ready (`92_wg_combat.js:365`, `95_wg_play_fight.js:549`). The two go together:
   the first alone would let a claymore bearer block. The drawn figure must hide it in those stances. Correct the test `the_auto_equip_pass_picks_a_weapon_by_skill_and_attack` (`commands.rs`).
2. H. A second ring only when worth more than the first (`commands.rs:4577`); after a third, the older one left is the next compared.
3. H. A bracer against a gauntlet: the later in the inventory, not the better (`commands.rs:4551`); correct the test `boots_and_shoes_and_gauntlets_and_gloves_take_each_other_off`.
4. H for the code, M for the result. A leveled creature list that starts disabled spawns when its cell loads (`95_wg_play_spawn.js` `lists`, the `S.disabled` test). Best checked in the game first.
5. H. Fortify Maximum Magicka from a spell, a potion or a worn enchantment raises the maximum while it lasts (`92_wg_combat.js:1705` `once`, `95_wg_play_fight.js` `constants`): 0.1 x magnitude x Intelligence.
