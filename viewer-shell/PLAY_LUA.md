# Lua mods in Play

What an OpenMW Lua mod asks for that the Preview could not answer without a player, and what in Play answers it now.
Read from OpenMW 0.52's own API pages (`resources/lua_api`, and the published reference at openmw.readthedocs.io) and
from the calls its built-in scripts make; facts only, no code taken. The Preview without Play answers as before.

The parts: `viewcore/src/luarun.lua` (the API), `viewcore/src/luaplay.lua` (what Play adds to it), `ui/src/74_wg_lua.js`
(the scene, a frame at a time), `ui/src/74_wg_luaplay.js` (Play's player, menus and input, both ways).

The order is by how many kinds of mod stop without it. That is a judgment, not a count: no mod was counted for it.

State: **in** works in Play; **part** works with the difference named; **left** is open.

## 1. The player's own numbers (HUD, leveling, perks, needs and combat mods)

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `types.Actor.stats.attributes`, `NPC.stats.skills` (base, modified, modifier, damage, progress) | 50 and 30, writes lost | `A.attr`, `A.pcSkills`, `A.skillXp` | left |
| `types.Actor.stats.level` (current, progress, skillIncreasesForAttribute, ...ForSpecialization) | 1 and 0 | `A.level`, `levelProgress`, `attrCount`, `specCount` | left |
| `types.Player.record`, `NPC.record` of the player (name, race, class, isMale, head, hair) | an id only | `A.name`, `race`, `cls`, `sex`, `head`, `hair` | left |
| `NPC.classes` (majorSkills, minorSkills), `core.stats.Skill` (skillGain) | the class's; every use worth 1 | the load order's SKIL (`play_data`) | left |
| `getEncumbrance`, `getCapacity`, `getWalkSpeed`, `getRunSpeed`, `getCurrentSpeed`, `isSwimming`, `isOnGround` | fixed | `WgMenus.burden`, `capacity`, the walking body | left |
| `getBirthSign`, `getCrimeLevel`, `isCharGenFinished` | kept in the Lua, or true | `A.sign`, the bounty, `CharGenState` | left |
| Factions (`getFactions`, rank, reputation, expelled) | the record's, kept in the Lua | `A.factions` | left |

## 2. What the player carries and wears

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `inventory(o):getAll(type)`, `find`, `findAll` as objects (`type`, `recordId`, `count`, `parentContainer`) | an id and a count | every actor's and container's `items` | left |
| `item:remove(n)`, `split(n)`, `moveInto`, `teleport` out of an inventory | not on an item | `items`, `WgMenus.applyGear`, a dropped reference | left |
| `getEquipment`, `setEquipment`, `hasEquipped` | empty, nothing | `A.equipped`, `WgMenus.equip` | left |
| `itemData` (condition), `ModifyItemCondition` | kept in the Lua | Play's condition (`WgPlaySvc.setCondition`) | left |
| `UseItem` (`world._runStandardUseAction`), `onConsume` | missing | equip, drink, the item used | left |
| `onActivated` and `onActivate` for what the player activates, `onTeleported`, `onQuestUpdate` | not sent | `WgPlay.activate`, `goDoor`, the journal | left |

## 3. Keys, the mouse and the controls

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `onInputAction`, `isActionPressed`, `input.registerActionHandler` | OpenMW's default keys | Play's key map, the mouse buttons included | left |
| `onMouseButtonPress`, `onMouseButtonRelease`, `onMouseWheel`, `isMouseButtonPressed`, `getMouseMoveX/Y` | never | the window's events while Play has it | left |
| `I.Controls.override...Controls`, `self.controls` of the player | kept | the walking body, the fight and the menus' keys | left |
| `getControlSwitch`, `setControlSwitch` | kept | `WgChargen.off`, `controlsOff` | left |
| `getStance`, `setStance`, `getSelectedSpell`, `setSelectedSpell`, `getSelectedEnchantedItem` | fixed | the fight's state, `readyMagic` | left |

## 4. Menus and windows

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `I.UI.getMode`, `modes`, `UiModeChanged`, `isWindowVisible` | no modes | `WgMenus`, `WgTalk`, `WgPlaySvc`, `WgPlayRest`, `WgChargen` | left |
| `I.UI.setMode`, `addMode`, `removeMode` (with a target) | nothing | the same windows opened and closed | left |
| `I.UI.registerWindow` (a mod's window in place of the game's) | nothing | the game's window left out | left |
| `I.UI.setPauseOnMode`, `world.pause`, `setSimulationTimeScale` | the Lua's clock only | the Scripts' frame | left |
| `ui.showMessage`, `showInteractiveMessage` | a toast | Play's message boxes | left |
| `core.l10n` | the key | the mod's `l10n/<context>/*.yaml` | left |

## 5. Skills, fights, crimes and magic

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `I.SkillProgression` (skillUsed and skillLevelUp handlers) | never called | `WgPlayFight.used` | left |
| `I.Combat.addOnHitHandler`, the `Hit` event | never called | the fight's blow (`WgCombat.resolve`) | left |
| `I.Crimes.commitCrime`, `setCrimeLevel` | missing | `WgScripts.commitCrime`, the bounty | left |
| `activeEffects`, `activeSpells`, `spells` | empty | the effects in force, the spells known | left |

## 6. The camera, saves, what a mod stores

| API | Without Play | Behind it in Play | State |
| --- | --- | --- | --- |
| `camera.getMode`, `setMode`, `getPosition`, `setYaw`, `setPitch`, `setFieldOfView` | kept, not applied | Play's camera | left |
| `onSave`, `onLoad` | never called | the Play session kept in the browser | left |
| `storage.playerSection`, `globalSection` written by a mod | gone when the Lua stops | the same | left |
| `actor:teleport` of the player | said, not done | `WgPlay.scriptMove` | left |

## MWSE mods: what running them would take

Not built. This is for Static to decide.

**The size.** MWSE's autocomplete definitions (`viewcore/src/lua_api/mwse.json`) document 410 types with 2702 fields
and 1436 calls (223 of them in `tes3`, 54 in `tes3ui`, 40 in `mwscript`, 29 in `mge`), 191 events and 75
enumerations. 101 of the types are NetImmerse's (`ni...`): the scene graph itself.

**What is there.** The Preview runs `main.lua` files with events, timers, configs, JSON and TOML, records
(`tes3.getObject`), references, inventories and a mobile's bars. It fires 12 of the 191 events: `initialized`,
`modConfigReady`, `loaded`, `cellChanged`, `referenceActivated`, `activate`, `keyDown` / `keyUp` / `key`,
`combatStarted`, `combatStopped`, `enterFrame`, `simulate` and one `uiActivated`.

**What Play already does and MWSE would only need told** (a small job each, the same hooks as OpenMW's above): the
player's attributes, skills and level (`tes3mobilePlayer`), equipping, consuming, `skillRaised` and `exerciseSkill`,
`damage` and `damaged`, `attack`, `spellCasted`, `journal`, `crimeWitnessed`, `menuEnter` and `menuExit`, mouse
events, `barterOffer`, `lockPick`, `trapDisarm`, `death`.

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
1. The player and the plain "it happened" events (above). Small, since Play's hooks for OpenMW Lua exist.
2. Events that change or block one action: damage, activate, equip, skills, crime, barter offers. Medium.
3. `tes3ui` for a mod's own windows (`createMenu`, blocks, labels, buttons, sliders) and the Mod Config Menu, drawn by
   the shell the OpenMW windows use. Large.
4. `tes3ui` over Play's own menus (tooltips, the inventory, dialogue). Very large, menu by menu.
5. A little of `ni...`. Open-ended; only for a mod Static names.

Steps 1 and 2 would let gameplay mods with no windows of their own run. Mods with menus wait for 3.
