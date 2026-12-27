# Lua mods in Play

What an OpenMW Lua mod asks for that the Preview could not answer without a player, and what in Play answers it now.
Read from OpenMW 0.52's own API pages (`resources/lua_api`, and the published reference at openmw.readthedocs.io) and
from the calls its built-in scripts make; facts only, no code taken. The Preview without Play answers as before.

The parts: `viewcore/src/luarun.lua` (the API), `viewcore/src/luaplay.lua` (what Play adds to it), `ui/src/74_wg_lua.js`
(the scene, a frame at a time), `ui/src/75_wg_luaui.js` (a mod's own windows), `ui/src/95_wg_play_lua.js` (Play's
player, menus and input, both ways, and the Lua mods panel). The windows the modes open are Play's own
(`95_wg_play_menus.js`, `95_wg_play_books.js` for Book, Scroll and Journal, `95_wg_play_rest.js`, `95_wg_play_talk.js`
and `95_wg_play_services.js`).

The order is by how many kinds of mod stop without it. That is a judgment, not a count: no mod was counted for it.

Every Lua mod of the load order runs in Play from the start, as the game runs them, with Play's own switches (apart from
the Preview's, which start off) and one box that turns them all on or off (2026-12-25, stack 56). A lock a script
changes reaches the mods' `types.Lockable` the next frame (stack 78), and the prelude's JSON reader refuses what is not
JSON (stack 77), so a broken config file gives a mod its defaults.

State: **in** works in Play; **part** works with the difference named; **left** is open.

## 1. The player's own numbers (HUD, leveling, perks, needs and combat mods)

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `stats.attributes`, `stats.skills` (base, modifier, damage, modified, progress), of NPCs too | 50 and 30, writes lost | the player's sheet and skills (`A.stat`, the fight's own), `A.skillXp`; worn enchantments, absorbs and a script's own part are the modifier | in |
| `stats.dynamic` (health, magicka, fatigue) | kept in the Lua | the player's bars; a mod's change lands as the difference since the last frame, so Play's own changes in that frame stay | in |
| `stats.level` (current, progress, skillIncreasesForAttribute, ...ForSpecialization), `stats.reputation` | 1 and 0 | `A.level`, `levelProgress`, `attrCount`, `specCount` | in |
| `types.Player.record`, `NPC.record` of the player | an id only | `A.name`, `race`, `cls`, `sex`, `head`, `hair` | in |
| `NPC.classes` of a custom class; `core.stats.Skill` `skillGain` | missing; every use worth 1 | the character's class; the load order's SKIL | in |
| `getEncumbrance`, `getCapacity`, `getWalkSpeed`, `getRunSpeed`, `getCurrentSpeed`, `isSwimming`, `isOnGround`, `canMove`, `getKnockedDown` | fixed | `WgMenus.burden`, `capacity`, the walking body | in |
| `getBirthSign`, `getCrimeLevel`, `isCharGenFinished`, and `setBirthSign`, `setCrimeLevel`, `setKnockedDown` | kept in the Lua, or true | `A.sign`, the bounty, `CharGenState` | in |
| `isWerewolf`, `types.Player.addTopic`, `quests` (stage, `finished`) | kept in the Lua | the werewolf state, the topics the player knows, the journal; `finished` is kept with the session | in |
| Factions (`getFactions`, rank, reputation, expelled; join, leave, set and modify rank and reputation, expel, clear) | the record's, kept in the Lua | `A.factions`, `facRep`, `facOut`, which the stats window, ownership and dialogue read | in |
| `getBarterGold`, `setBarterGold` | 0 | what the merchant has left to trade with, else its record's | in |
| `NPC.getDisposition`, `setBaseDisposition`, `modifyBaseDisposition` | the record's | the disposition Play works out | in |

## 2. What the player carries and wears

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `inventory(o)` as objects (`type`, `recordId`, `count`, `parentContainer`), containers and NPCs too; `isResolved`, `resolve` | an id and a count | `items`; `resolve` rolls the leveled lists; the player's copies that differ (`WgCopies`: the one in use, each other condition or charge, those as new) an object each | part: a container's or an NPC's copies are one object a kind; a copy is known by its place among the others, so a load gives back the kind's object |
| `item:remove`, `split`, `moveInto`, `teleport` | not on an item | `items`, a dropped reference; a copy's object takes that copy, and `moveInto` moves it with its condition and charge | part: a copy split off or put in the world comes as new |
| `getEquipment`, `setEquipment`, `hasEquipped` | empty, nothing | `A.equipped`; an NPC's weapon and armor read; of the player's copies, the one worn | part: only the player's is changed |
| `itemData` (condition, charge) | kept in the Lua | each copy's own (`WgCopies`): set on a stack of like copies, all of them; a tool's uses as its condition | in |
| `UseItem`, `I.ItemUsage`, `onConsume` | missing | equip, drink, eat, a repair tool (`95_wg_play_items.js`: as from the pack, `onConsume` for a potion drunk and an ingredient eaten, from the pack or a script) | part: no book or scroll use from the Lua (Play opens a book from the pack, but `UseItem` does not reach it yet) |
| `onActivated`, `onActivate`, `I.Activation`, `onTeleported`, `onQuestUpdate`, `onPlayerAdded`, `onNewGame`, `Died` | not sent | the Activate key (through `WgLua.activate`), doors, the journal | in |

## 3. Keys, the mouse and the controls

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `onInputAction`, `isActionPressed`, triggers and actions | OpenMW's default keys | Play's key map, the mouse buttons included | in |
| Mouse buttons, wheel and movement (`onMouse...`, `isMouseButtonPressed`, `getMouseMoveX/Y`) | never | the window's events | in |
| `I.Controls` overrides, `self.controls` of the player | kept | the walking body, the fight's and the menus' keys | part: movement is all or nothing, as keys are |
| Control switches | kept | the same ones scripts turn off; Magic stops casting | part: Looking and VanityMode are kept only |
| `isTeleportingEnabled`, `setTeleportingEnabled`; `input.isIdle` | kept | Play's teleport spells honour the switch | in |
| Stance, selected spell and enchanted item | fixed | the fight's state, `readyMagic` | in |

## 4. Menus and windows

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `I.UI` modes read, `UiModeChanged`, `isWindowVisible`, `getWindowsForMode` | no modes | every window of Play, by OpenMW's window ids (`WaitDialog`, `LevelUpDialog`, `Trade`...); Jail while a sentence is served, Loading under a door's bar, LoadingWallpaper under a splash picture | in (the windows of each mode are a guess until read in OpenMW's `ui.lua`: `TODO.md`) |
| `setMode`, `addMode`, `removeMode`, with `windows` and `target` | nothing | Interface, Container, Dialogue, Journal, Book, Scroll, Rest, LevelUp, Alchemy, Enchanting (one's own too), and the services inside a conversation (SpellCreation among them) | part: QuickKeysMenu and the rest have no window in Play; the mode opens for the scripts |
| `registerWindow` | nothing | the game's Stats, Map, Inventory, Magic or Container left out for the mod's | part: not yet for Book, Scroll, Journal, Dialogue, Trade and the services |
| `setPauseOnMode`, `world.pause`, `isWorldPaused`, `setSimulationTimeScale` | the Lua's clock only | the scripts' world; paused while a menu holds the world | part: the player's own step keeps its pace |
| `setGameTimeScale` | the Lua's clock only | the game's `timescale` | in |
| `Debug.toggleGodMode`, `Debug.reloadLua` | kept; started as new | no blow takes the player's health; started again with what was saved | in |
| `showMessage`, `showInteractiveMessage`, `#{sGMST}` | a toast | Play's message boxes | in |
| `core.l10n` | the key | the mod's `l10n` files | part: English, and plain ICU (plural, select, number) |

## 5. Skills, fights, crimes and magic

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `I.SkillProgression` | never called | each skill use: in a fight, in casting, with locks, eating, pickpocketing, a repair tool's Armorer, persuasion's Speechcraft and a bribe's and barter's Mercantile (with OpenMW's use types); a raise with its source (`_onSkillLevelUp`): a trainer's, a skill book's, each day of a sentence. With OpenMW's own scripts on, they count it and raise it | in |
| `I.Combat.addOnHitHandler`, the `Hit` event (weapon, ammo, sourceType, strength) | never called | melee blows and arrows on an actor a mod watches | part: armor and difficulty are already in the numbers; spells do not send it |
| `I.Crimes.commitCrime` | missing | the witnesses, the bounty | part: `wasCrimeSeen` is an estimate, as the answer comes a frame later |
| `activeEffects`, `activeSpells`, `spells` (add, remove, modify), `canUsePower` | empty | the effects in force, the spells known | part: Play works out the effects its magic does; adding or removing an NPC's spells is not passed on, only the player's |

## 6. The camera, saves, what a mod stores

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| Mode, position, yaw, pitch, field of view, crosshair | kept, not applied | Play's camera | part: first and third person; no static, preview or vanity view, no roll or offsets, `setPreferredThirdPersonDistance` not passed on |
| `onSave`, `onLoad`, named timers | never called | kept in the browser with Play's session: on leaving, every two minutes and when a switch changes | part: Play has no save file of its own |
| `storage` written by a mod | gone when the Lua stops | saved with the scripts; OpenMW's own files are never written | in |
| `player:teleport` | said, not done | at once in a drawn square, else through the fade | in |

## What is left, by what it would unlock

1. A static camera (cutscene and photo mods), and `openmw.postprocessing`.
2. MENU scripts drawn while Play runs (they run once, for their settings), and OpenMW's settings menu itself.
3. A container's and an NPC's copies as objects of their own (the player's are), and a copy keeping its condition when a
   script puts it in the world.

## Tried with

Four small scripts of our own (stats, a key, a UI mode, a save) and two real mods read from Static's folders, on OpenMW
0.52's own built-in scripts, over a stand-in page: Heroic Vigor (health and magicka come back, and stop after a hit)
and InventoryExtender (its inventory and container windows take the place of Play's). The tests:
`ui/tests/editor/play_lua.test.js` (raises, the windows and modes, copies too) and the `play_*` cases in
`viewcore/src/luarun.rs` (`play_gives_each_copy_its_object`, `play_raises_with_their_source_and_names_openmw_s_windows`,
and the raises' default options on OpenMW's own scripts in `play_on_openmw_s_own_scripts`); `luacheck.rs` checks mods with
Play's player too. Not yet in the program on a real load order.

## MWSE mods: what running them would take

Partly built for Play. The Lua mods panel has an MWSE switch: MWSE mods get what the Preview answers (events, timers,
the simplest `tes3` calls) and, since 2026-12-26, Play's report-only events (below), still with little of Play's player
on `tes3mobilePlayer`. The rest is for Static to decide.

**The size.** MWSE's autocomplete definitions (`viewcore/src/lua_api/mwse.json`) document 410 types with 2702 fields
and 1436 calls (223 of them in `tes3`, 54 in `tes3ui`, 40 in `mwscript`, 29 in `mge`), 191 events and 75
enumerations. 101 of the types are NetImmerse's (`ni...`): the scene graph itself.

**What is there.** The Preview runs `main.lua` files with events, timers, configs, JSON and TOML, records
(`tes3.getObject`), references, inventories and a mobile's bars. It fires 14 of the 191 events: `initialized`,
`modConfigReady`, `loaded`, `cellChanged`, `referenceActivated`, `activate`, `keyDown`, `keyUp`, `key`,
`combatStarted`, `combatStopped`, `enterFrame`, `simulate` and `uiActivated` (for the HUD's MenuMulti only), and a mod's
own `event.trigger`.

**In Play since 2026-12-26 (Static's ask), report-only** (`95_wg_play_lua.js` `mw`, `luaplay.lua` `MW_BUILD`): what
Play did, told after it happened to the MWSE mods that registered for it, with MWSE's field names: `exerciseSkill`,
`skillRaised` (sources `progress`, `training`, `book`, `jail`), `equip` (a potion drunk), `equipped` and `unequipped`
(the player's, from the inventory), `attack`, `damaged` and `death`, `spellCasted`, `crimeWitnessed` (each witness that
reacts), `barterOffer`, `lockPick`, `trapDisarm`, `journal`, `menuEnter` and `menuExit`. The page sends only the names
the status lists as registered. Nothing in them can block or change the action (`e.block`, a changed `e.damage`).
Left of the small ones: the player's attributes, skills and level on `tes3mobilePlayer` from Play's sheet; the
unequip of an NPC and the equip of what a script wears.

**What is missing.**
1. *Answers that change what happens.* Most of the useful events let a mod alter or block the action (`e.damage`,
   `e.block`, `calcHitChance`). The Lua runs in another process and answers a frame later, so Play must hold the
   action for a frame, as the OpenMW hits do. About 30 `calc...` events are asked in the middle of a formula, and
   those need the formula to wait, or Lua in the page.
2. *`tes3ui`.* Many MWSE mods add to or rebuild the game's menus by element id. Play's menus carry the game's element
   names but are HTML with their own layout, so a `tes3uiElement` tree over them is a layout engine of its own.
3. *`ni...`.* Mods that move bones, swap materials or attach meshes reach into the scene graph. Only a few shapes of
   it (attach a mesh, hide a node, a light) have something behind them here.
4. *`mwse.memory`, `mge`, the exe's addresses.* Never: there is no Morrowind.exe here. A mod that patches the game
   cannot run.

**A rough order,** each useful alone:
1. The player and the plain "it happened" events (above): in, but for the player's numbers on its mobile.
2. Events that change or block one action: damage, activate, equip, skills, crime, barter offers. Medium.
3. `tes3ui` for a mod's own windows (`createMenu`, blocks, labels, buttons, sliders) and the Mod Config Menu, drawn by
   the shell the OpenMW windows use. Large.
4. `tes3ui` over Play's own menus (tooltips, the inventory, dialogue). Very large, menu by menu.
5. A little of `ni...`. Open-ended; only for a mod Static names.

Steps 1 and 2 would let gameplay mods with no windows of their own run. Mods with menus wait for 3.
