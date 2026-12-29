# r73: Static's reading list of open guesses (game, read 2026-12-28)

Asked by Static: guesses Play and the Preview made in dialogue, items, magic, controls, menus, saves and weather. H = read in the
code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched; every address below unless said). Where the Code Patch build
(`/CS-Ghidra/Morrowind.exe`) has other bytes in a function, it is said when it matters. Checked first: the CS
(`/CS-Ghidra/TES Construction Set.exe`) has its script function table at 0x6c1350 (12-byte entries, 445, opcodes 0x1000 to
0x11BC); the game's twin at 0x7a9540 is identical.

App lines are those of the working tree on 2026-12-28; the r68 to r72 patches may move them. `.js` files are in `viewer-shell/ui/src`.

## 1. Dialogue and factions

1. **A joined faction with no entry in the speaker's faction's list is skipped.** H. The lowest and highest (0x4ad5e0, 0x4ad650) walk
   the speaker's faction's reaction list, not the player's factions; none that counts gives 0. `modReaction` 0x4ad7c0 removes an entry
   that reaches 0, which is then skipped too. App: reaction 0 counted (`editcore/src/dialogue_game.rs:145-181`, `:205-210`). Change.
2. **The fallback tests the expelled flag.** H. Both walks want bit 0 (joined) set and bit 1 (expelled) clear in the faction's
   +0x29c. App matches (`sorted_standing`).
3. **Rank Requirement for a non-member looks at rank 0.** H (`checkAdvancementReqs` 0x4ad420). Skills: one favored skill at or above the
   first value, and three at or above the second, or all listed when fewer than three; none listed is never met. Both attributes at
   their minimums; the player's reputation in the faction. 0 when expelled, at rank 10, or for a rank with no name. App matches (`:224-262`).
4. **Base values.** H (`getBaseValue` 0x401030). A spell's, potion's or worn item's Fortify leaves the base alone and is not counted;
   an ability's changes the base (0x519850) and is. App: Play must hand over the base with abilities in (`95_wg_play_talk.js` `stateFor`); not checked.
5. **Ties: the first entry of the speaker's faction's list wins** (strictly lower replaces). H. The list is in file order (loader
   0x4aceb0; the append is M). In the speaker's own faction and not expelled: that faction's entry for itself, 0 without one, and
   the rank there. No entry found: reaction 0, rank 0. App sorts by id (`sorted_standing`). Change.
6. **A new game adds no topics.** H. The known list (player +0x674) is made empty and written only by `dialogueAddTopic` 0x56a470,
   whose callers are links in shown text, AddTopic, dialogue and a save's load. App matches.
7. **Guild commands** (0x5086ab to 0x508b4f, PCJoinFaction 0x50b30b). H.
   - Faction: the ID given, else that of the **script's own reference** when it is an NPC, else nothing happens. App falls back on the
     speaker for `player->` too (`73_wg_scripts.js` `factionOf`, near :1742). Change.
   - PCExpell sets the bit with no test of membership and shows sExpelledMessage with the faction's name (0x4ad2e0). App matches.
   - PCRaiseRank only joins an outsider, else one up while under 9 and the next rank has a name (0x4ad360). PCLowerRank stops at 0; leaving
     at 0 is the Code Patch's fix 100 (0x4ad400). App matches the unpatched game.
   - RaiseRank and LowerRank act on NPCs only: the rank byte up while under 9 (no name test), down while above 0 (0x508932, 0x508992).
8. **Extra: an INFO with a PC rank and no PC faction** tests the player's rank in the **speaker's** faction (-1 when not in it), for NPC
   speakers. H (0x4b0190). With a PC faction, only the joined bit is tested, not the expelled one. App ignores the rank with no
   faction (`editcore/src/dialogue_graph.rs:1181-1199`). Change.

## 2. Items

1. **sActorInCombat** (`activate` 0x4e9610, 0x4eab3b-0x4eabbc). H. A living actor refuses, to talk as well as to a pickpocket, when it is
   fighting and not knocked out, **or its fight score toward the player (0x530a20) is not 0**, which means 100 or more: already its
   enemy, an ally's fight, the guard rules (bounty, known werewolf), or Fight, distance and disposition together. App tests only a fight
   or an enemy (`95_wg_play_items.js:106` `fighting`). Change.
2. **RemoveItem** (0x508d06, 0x4965d0, 0x499370) takes a worn one off first, then **the first copy with data of its own**; as-new copies
   go last. The last copy's data moves into the gap. H. **A partial sale has no such choice**: copies that differ are separate tiles
   (0x632db0, 0x632fc0, 0x4e7970), so the tile picked is the copy sold. H. App takes as-new ones first (`95_wg_play_menus.js:92` `take`). Change.
3. **Companion Share** (0x5bf6f0, 0x5b4220, 0x5b4d70, 0x5b5d00, 0x5b7330, 0x5b7830, 0x5b7970). H.
   - The profit starts at the script's float `minimumProfit` and shows only when there is one. **Giving adds, taking subtracts**, value x
     count (gold by count). App has the sign the other way round and starts at 0 (`95_wg_play_menus.js:1027`, `:1074`). Change.
   - Closing writes the profit back into `minimumProfit`. Under 0 it first asks sCompanionWarningMessage: the first answer writes it,
     closes and ends the talk; the second stays. That is all that sets the variable; the mercenary scripts leave when it is under 0
     (read in Tribunal.esm). App does neither.
   - The dialogue is **hidden, not closed**, and comes back after. App closes it (`95_wg_play_talk.js:791-795`). Change.
   - Worn gear is offered (0x5b67e0); taking it takes it off and the companion dresses again. App matches the first part.
4. **A drop onto the world** (0x58f810, 0x590560, 0x49b090). H. A ray from the camera through the cursor, iMaxActivateDist long, against
   objects and land (skinned meshes ignored). A hit whose normal has z of 0.5 or more takes the item; otherwise it goes to the player's own
   position, straight down from half height. It is raised by its bounding box's depth when that is under 128 and turned as the player is. Bound
   items are refused (sBarterDialog12), OnPCDrop is set, and nothing can be dropped while bartering. App: always 40 units beside the
   player, unturned (`95_wg_play_menus.js:356-364`). Change. Left open: player flag bit 21, which skips the fallback.
5. **Enchanting offers worn items.** H (list 0x5d3e70, filter 0x5c6b40; 0x5d46b0 draws the worn mark). On success 0x5c3d90 takes the very
   copy with its data (0x499550). No unequip was seen in either, so the worn entry may be left behind: M; Play should take it off.
   App leaves worn things out (`95_wg_play_craft.js:508-512`). Change.
6. **The chest** (0x48ee30). H. The `PrisonMarker` found by the Interventions' search (`magic.md` 10.2: own square, then square rings; indoors
   through linked rooms), not by distance; the marker must have a destination; the chest is the first undeleted `stolen_goods` in that
   destination cell. App: any `stolen_goods` opened gives the goods (`95_wg_play_menus.js:1014`, `95_wg_play_fight.js` `goodsChest`). Change.

## 3. Magic

1. **Disintegrate with no duration**: one roll, handed whole (scale 1), cut to a whole number, then the effect ends. H (0x518460, 0x519110).
   Effects 37 and 38 have flags 0x1d0: **no AppliedOnce**. App matches (`92_wg_combat.js:1097`).
2. **Drain has no floor at 0 for any stat, attributes and skills too.** H. 0x519110 asks 0x519850 for the floor only when the effect
   lacks AppliedOnce; Drain (17 to 21) has it, Damage (22 to 26) has not. The value stored goes below 0 and comes back exactly. What reads it
   differs: attributes, skills, health and magicka read as 0 when negative (0x401040); **fatigue reads as it is** (0x40d3b0), so in the unpatched
   game Drain Fatigue can take it below 0. That corrects the note on fix 18 that both stop at 0 (true of Damage only). App floors a drained
   attribute or skill, so the end gives back less than was asked, and floors Drain Fatigue (`92_wg_combat.js:1659`, `:1688-1702`). Change.
   The most is a cap only for 17 to 21 and 74 to 78, and when a Fortify ends.
3. **A disease's constant Damage** is rolled again every frame x the frame's seconds as long as it lasts, plus one whole roll at the start when
   its duration is 0; a cure gives nothing back. H (0x518460). Corprus (0x464490) puts only its AppliedOnce effects on again every 24 hours.

## 4. Controls

- **Button N is DirectInput's button N, 0 to 31, not renumbered.** H (0x4067f0 indexes the state's buttons; 0x407010 only lists the pads and
  sets range and dead zone). Which physical button that is, the driver decides, so `JOY_STD` stays M. Codes of 0x20 and up are the
  hat's directions in steps of 45 degrees, a diagonal counting for both neighbors (0x406dc0). App turns those into meaningless
  buttons (`95_wg_play.js:54` `joyStd`). Change.
- **`Joystick X Turns` is read** from `[General]`, default 1, and only 1 is on. H (0x565ed5-0x565eed). `Joystick Look Up/Down` 6 and
  `Left/Right` 3 are read there too. App does not read it: the left stick's X always strafes (`95_wg_play.js:96-107`). Change.

## 5. Menus, console, saves

1. **All three sliders always show** (0x600fd0). H. Help Delay 0 to 100: x 0.02 = 0 to 2 seconds (0x595f30). Menu Transparency 0 to
   100: the alpha of every `color_background` element, at once (0x602030). AI Distance 0 to 100: 1000 + 6000 x the fraction, 2000 at the
   default 1/6 (0x602170, 0x571510). App has none (`95_wg_play_options.js:79-113`). Change.
2. **FixMe** (0x45d490, 0x45d7a0). H. A level ray at eye height, 128 + the player's widest side long; any hit blocks the side. The ground at
   128 units must be nearer than fFallDamageDistanceMin; outdoors standing at or under the land passes too. App asks that a body fit
   (`95_wg_play_options.js:473-482`): near enough, small change.
   **tcl** (0x118). H. No collision and **no gravity for anyone** (0x55eeac, 0x5638ad), no jumps; the player moves along the look's pitch
   (0x543a40) at the **usual speed**. On again, everyone is put on the ground. App: the player alone (`:396-402`). Change.
   **tm** (0x11e, 0x583e24). H. Hides **every** window, the HUD, tooltips and the cursor, and shuts a dialogue; opening the console brings them
   back. App hides the HUD only (`:513-520`). Change.
3. **The .ess** (H unless marked).
   - **ACSC, 112 bytes** (`MACT::save` 0x51ffc0; loaded at 0x4de6a5, any other size refused). ACSL is the same struct, from before the fight.
     Offsets: +0 and +2 shorts, fight and disposition change; +4 swing, +8 its timer, +12 damage (floats); +16 AI behaviour, +17 action state,
     +18 blocking, +19 the next stun group, +20 attack type, +21 section, **+22 the current action's animation group**, +23 block group (bytes);
     +24, +26, +28 hit angles and +30 facing (shorts); +32 and +36 targets (0); +40 the hour stamp (unsigned short); +44 stolen-from (0); +48
     attack blocked; +52 nocked projectile (place + 1); +56 the count of AI packages; +60, +72, +84, +96 vectors (the last two: position before the
     fight, walk destination); +108 the time a crime was last seen.
   - **For the dead** (`onDeath` 0x523aa0): +16 = -1 (14 in water, 15 flying), **+17 = 19**, +19 and +23 = 0xff, +22 = the death's group (Death1
     to 5 are 0x13 to 0x17; later ones M), +40 = the hour of death, the rest 0. While state 18 plays, a group that is no death's is
     picked anew (0x53f2d0). Left open: what a body with health 0 and no ACSC does.
   - **SPLM** (0x4544e0, 0x4545b0; each spell 0x513560, 0x513c00), a spell in force each: NAME, a number; SPDT, 160: source kind +0 (1 spell, 2
     enchantment, 3 alchemy), its id +4, cast chance +36, Corprus hours +40, cast time +44, state +48, caster's id +52, item's id +84, charge +116,
     the item's data's place +120 (-1 none), item's id again +124, ignore resistances +156; TNAM a reference. Then for each effect and
     target NPDT, 56: target's id +0, effect index +32, resisted percent +36, magnitude +40, time +44, sum so far +48, state +52 (4 starting, 5 working,
     6 ending, 7 over, 8 Fortify working, 9 Fortify ending); INAM (40) for Disintegrate and Bound, CNAM (36) for summons, VNAM (4) for Vampirism; NAM0
     ends each, XNAM the spell. An ability is a source of kind 1 and a worn enchantment of kind 2 with its item, effects in state 5 or 8.
     An unknown caster, target or item drops the spell.
   - **Each copy's own data** (0x4998e0), after its stack's NPCO, for a clone's things only: XIDX (the place in the stack), owner (XNPC with XGLB, or XFAC with
     XRNK), SCRI and locals, XCHG (charge, a float, when used) or XSOL (a gem's soul), then always XHLT (4 bytes: condition as an int, a light's
     time left as a float).
   App writes none of these (`toolscore/src/save_ess_write.rs:273-326`). Change.
4. **The main menu before a game**: New, Load, Options, Credits and Exit; no Return or Save. Already settled (`ui_menus_and_video.md` 14.1).

## 6. Weather and sound

1. **Blight disease** (0x44efb0). H. The key is `[Weather Blight] Disease Chance` (0x44ee14; code default .050, .10 in Static's ini). The "threshold" is no
   key: the constructor sets it to 1, so it always passes. The list is **every SPEL of type 2 (blight) with no Corprus effect (132)**, in load order,
   gathered at 0x4415e0. Each frame a roll of 0 to 1 at or under blend x chance x frame seconds **adds** a random one to the player's own spells: no
   resistance, no message, and it is not cast (corrects "casts"). Disease transfer (0x56be30) also starts the magic; here that call is missing,
   so its effects may wait for the next load: M. App has no blight disease. Add.
2. **Armor hit volume** (0x54d820). H. Left = damage squared / (rating + damage), at least fCombatArmorMinMult x damage, at least 1; taken = the rest. Taken
   at least 2 x left: 250 whatever the sliders say. Else sliders x (200 + the whole part of 50 x swing) / 250, so 80 to 100 percent of
   them (swing 0 to 1). The struck piece's Light, Medium or Heavy sound at pitch 1. App: always full (`92_wg_combat.js:1021`). Change.
3. **Snow**.
   - **Added a frame** (0x4502a0): a chance of (wanted - falling) / wanted; when it passes, at least one, up to (wanted - falling) x frame seconds /
     Entrance Speed. H. App multiplies by a roll (`44_wg_precip.js:265-271`). Change.
   - **Start** (0x452300): anywhere across the diameter, and between Snow Height Min and Max over the **player's position** (not the eye). At once after
     a cell change or an immediate switch: from Low Kill below to High Kill above. H. App uses the first range always (`:292-299`). Change.
   - **Past Low Kill it always wraps** (0x4525d0). H. It leaves only by age (7.5 to 30 s), and only while it snows now and a change is under
     way; otherwise its time is topped up. App drops it at Low Kill when over the wanted count (`:314-318`). Change.
   - **Drawing** (0x43c030). H. Clones of BM_Snow_01's mesh under one node: vertex colors ignored, emissive white, so the texture is **unlit by sun or
     ambient**; alpha (w - threshold) / (1 - threshold). Every flake gets the wind's tilt, none is turned to the eye by this code.
     App lights it as a sheet facing the eye (`:384-392`). Change. Left open: the node's depth property has both bits clear; how the renderer
     then sorts it was not read.
   - **Ripples**: a flat quad `water\<RippleTexture>NN.tga`. H (0x51c1e0, 0x51c9a0, 0x51e860). In Static's ini: `ripple`, 4 frames, 3 s, scale 0.15 to 6.5,
     alphas 0.7, 0.1, 0.01, 75 at most. Snow Ripple Scale multiplies the size, Speed the pace. A flake under water makes Per Flake of them every frame,
     over land lower than 0. Off by default. App stamps MGE's field once as it crosses (`:309`, `43_wg_rain.js:104`): low value.
4. **Clouds: the incoming layer's scroll is not set at a change.** H. 0x441a10 swaps only its texture, and 0x43ec20 moves it only during a change. When a
   change ends 0x440c80 copies its coordinates to the current layer. So the next change starts it **where the last one left it** (the mesh's own at
   first). App starts it where the current layer stands (`25_sky.js:869-871`). Change.

## Proposed names (`names.tsv` unchanged)

Nearly every function here has its name. New ones: 0x602170 `ui_MenuPrefs_onAIDistanceChanged` (now `ui_MenuPrefs_sub_602170`), 0x632db0 `splitTile`,
0x45d5f0 `placeAtActor_sideOffset` (M). Data: 0x7d16dc `ini_JoystickXTurns`, 0x78848c `placeAtActor_lastSide`, 0x747d88
`data_magicEffectFlags` (in place). WorldController fields: +0x88 helpDelay, +0x90 menuAlpha, +0x98 aiDistance, +0xd8 collisionOn.

## Recommended changes, ranked

1. H. Companion profit: sign, start and write back `minimumProfit`, the warning (`95_wg_play_menus.js:1027`, `:1074`); hide the dialogue, not close
   it (`95_wg_play_talk.js:791-795`).
2. H. Factions: walk the speaker's faction's list, skip what has no entry, first wins a tie (`dialogue_game.rs:145-181`, `:205-210`).
3. H. PC rank with no PC faction means the speaker's faction (`dialogue_graph.rs:1181-1199`).
4. H. Would-attack actors refuse with sActorInCombat, for talk too (`95_wg_play_items.js:106`).
5. H. Drain keeps the value below 0, read as 0 but for fatigue; Drain Fatigue leaves `fatigueFloor` (`92_wg_combat.js:1659`, `:1688-1702`).
6. H. Blight storms give a disease (new, beside `illApply` in `95_wg_play_fight.js`). That its effects wait for a load is M.
7. H. The .ess: XIDX, XCHG, XSOL, XHLT; then ACSC for the dead; then SPLM (`save_ess_write.rs:273-326`, `95_wg_play_save.js` `essSnapshot`).
   What a body without ACSC does is M.
8. H. Drops land under the cursor (`95_wg_play_menus.js:356-364`).
9. H. RemoveItem takes copies with their own data first (`95_wg_play_menus.js:92`; sales stay as they are).
10. H. Worn items in the enchanting list (`95_wg_play_craft.js:508-512`); taking the piece off as it is made is M.
11. H. Confiscated goods only in the chest the marker leads to (`95_wg_play_menus.js:1014`, `95_wg_play_fight.js` `goodsChest`).
12. H. Guild commands with no ID use the script's own NPC, never the speaker for `player->` (`73_wg_scripts.js` `factionOf`).
13. H. Help Delay, Menu Transparency and AI Distance (`95_wg_play_options.js:79-113`).
14. H. tm hides everything; tcl for everyone (`95_wg_play_options.js:396-402`, `:513-520`).
15. H. Clouds: drop the line at `25_sky.js:871`.
16. H. Snow: count, start, wrap, unlit (`44_wg_precip.js:265-271`, `:292-299`, `:314-318`, `:384-392`).
17. H. Armor hit volume (`92_wg_combat.js:1021`).
18. H. Joystick X Turns and the hat's codes (`95_wg_play.js:54`, `:96-107`). `JOY_STD` itself stays M.

Already behind a Code Patch switch or to go there: leaving a faction at rank 0 (fix 100), Damage Fatigue under 0 (fix 18), Disintegrate at once (fix 112).
