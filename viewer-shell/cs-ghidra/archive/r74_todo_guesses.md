# r74: the guesses TODO.md marks for Ghidra (game and CS, read 2026-12-29)

The guesses listed in TODO.md ("Guesses to confirm or correct in Ghidra", and the rows left by r72). H = read in the code, M = inferred.
Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched; every address below unless said), `/CS-Ghidra/TES Construction Set.exe` for section 9.
Checked first: the CS's script function table is at 0x6c1350 (12-byte entries, opcodes 0x1000 on). Of the functions read, the Code Patch
build changes 0x461cc0, 0x4556c0, 0x403650, 0x52b9d0, 0x52c770, 0x5259f0, 0x478e90 and 0x478620; the others have the same bytes.

App lines are those of commit b4de988. `.js` files are in `viewer-shell/ui/src`. The r73 changes being coded may move them.

Already answered in older notes, so only pointed to here: music picks (r69 §6: each is an independent random pick, repeats allowed), slides and
stairs (r71 §4), which searches test the cell (r71 §3), the create-class window's fill (r70 §11), the tooltips' rows (r70 §5), torches,
moon phases, Lock and area effects (r72).

## 1. Magic

1. **Dispel and Remove Curse add first, then roll.** H (0x461cc0, 0x461d40, 0x4556c0). The remover is called only when the shared number is
   over 0. App matches (`93_wg_magic.js:441` `chanceStep`).
2. **With a duration the magnitude is rolled again every frame**, not kept. H: neither effect has the AppliedOnce flag (0x1c4, 0x1c0). With
   no duration it is one whole roll. App uses the kept magnitude (`93_wg_magic.js:343`, `x.m`). Change.
3. **Dispel does not spare its own spell.** H: 0x4556c0 has no such test; any active ordinary spell matches. App leaves it out (`self`,
   `93_wg_magic.js:343`, `:441-465`). Change.
4. After each removal the walk starts again at the first spell, so the ones that survived are rolled again. H. App rolls each once
   (`removeType`). Change (small).

## 2. Scripts

1. **PlaceAtMe looks for a spot for every copy**, with the earlier copies already in the world. H (0x5097f2 to 0x509943 calls 0x45d960 inside
   the loop). The level ray tests statics only, front faces only, and skips hidden ones; nothing leaves the anchor out, but starting inside it
   its back faces do not count (M). The ray down can land on an earlier copy, so items may stack (M). App finds one spot for all
   (`73_wg_scripts.js:1058`). Change.
2. **PlayGroup of the group already playing, before its Loop Stop**: nothing restarts in any mode; only the waiting request is dropped. H
   (0x470ae0, 0x470df0).
3. **Flag 1 starts at Start, flag 2 at Loop Start** (key index 2), skipping the sound keys before it. H. App treats 2 as 1 for the start.
   Change.
4. Kinds 2 to 7 have no loop counter. H. Kinds 2, 3 and 4 start at once whatever the flag; kind 5 takes flag 1 (not 0 or 2); kinds 6 and 7
   (SpellCast, HandToHand, the melee weapon groups) ignore flags 0 to 2, so a script cannot play them. App plays them once
   (`73_wg_scripts.js:2841` `groupLoops` and its caller at :1207). Change (small).
5. **Random's letters count for larger maxima too.** H (0x478e90). When the low byte is one of A B D F G L M O R S T and the high byte is
   under 0x20 (so up to 8191), the high byte becomes 4: `Random 321` rolls 0 to 1088. For those the reader also skips more of the
   expression; what follows is then unpredictable (M). C is copied unchanged. App warns only for 65 to 84 (`editcore/src/mwscript/check.rs:629`). Change.
6. **Fix 141 cures it.** H: the patched copier (0x478ed0 to 0x478f2d) copies Random with its two-byte maximum whole. Settles the open row.

## 3. Sight, bodies and crime

1. **The sight ray runs from 5 above one actor's height to 5 above the other's.** H (0x53b200, 0x53b190). The height is +0x2c: for people always
   133, so 138; for creatures the height of their own model's box. It is not scaled by race or by the reference's scale (0x52b9d0); a box with
   no height gives the bounding radius. Other writers of +0x2c were not searched. App uses 116 x scale for everyone (`73_wg_scripts.js:1432`). Change.
2. **Land blocks sight out of doors**, tested before the statics and activators; actors do not, and there is no slack at the ends. H. App: `lineIn`
   (`71_wg_walk.js:548`) asks only the collision triangles, and the floor code adds the land by itself, so land does not seem to block (M). Change.
3. Mid-body is half that same height: 66.5 for people, no scale. H for the field, M for each user of it. App scales
   (`73_wg_scripts.js:3481` `bodyHeight`). Change.
4. There is a second height, +0x366 = the box's height x the race's height (x 32 for fixed point). Swimming and breath use it. H.
   The collision box itself is counter-scaled, so every race has the same one: 29.28 and 28.48 half wide, 133 tall. H.
5. **Crime witnesses** (0x5704b0, 0x570c60, 0x570a60): the active actors that are not disabled. H. With 0x5704b0: no creatures, not the
   victim, within fAlarmRadius. The same-cell test is made only when the player is indoors, on each actor's own present cell. H. App matches.
6. The sneak eye (0x56f8b0) walks the same active list, within fSneakUseDist. H.
7. Detect's map marks (0x5ecd50) walk cells' reference lists within the magnitude x 22.1 of the player, not the active list. H. Which cells: unread.

## 4. Movement

1. **The corners turn with the body.** H (0x552290, 0x553180). They are those of the actor's own box, turned and scaled. They are asked only
   when the middle ray's floor is over 2 from the feet, and win only when higher. **No slope test on a corner**: the winner's slope decides. H.
   Going up needs under 46 degrees and a rise under 64; going down it stays grounded within 64 whatever the slope. App: a square level with
   the world, always asked, steep corners left out (`71_wg_walk.js:592` `bodyFloor`). Change.
2. An NPC that only a corner still holds, with the floor under its middle more than max(64, its width) lower, stops at the edge. Exempt: the player, and those
   on a path or following. H (0x552290). App: no such rule. Change (low).
3. **Two actors head on** (0x5511d0): when the dot is under -0.7 the contact normal is turned by a quarter of its perpendicular, always the same way
   round, so they pass. Never for the player. 0.99 of the way to the contact is kept. H. App: half a step to its own right once almost nothing
   is left to slide by (`77_wg_ai.js:1065`, `HEAD_ON` 0.1). Change (low).
4. **Storm wind changes walking speed** (0x53e270). H. When the actor is outdoors in wind over fStromWindSpeed, moves and is not submerged, its speed is multiplied by
   1 + fStromWalkMult x the dot of its way and the wind's. One standing in water at the surface drifts with the wind. App: none (no
   `fStromWalkMult` in the page). New.

## 5. The storm idle

1. **Only the wind's speed counts** (over fStromWindSpeed), not the kind of weather. H (0x5404f6 to 0x540762, 0x5407c0). The cell is an exterior or one that behaves
   like one; not submerged, not a werewolf, nothing drawn or readied, Upper on its stance idle (not 14 or 15). It loops until something
   replaces it. App takes three named weathers and shuts out interiors that behave like exteriors (`77_wg_ai.js:1251` `stormNow`). Change.
2. **The game turns nobody.** H: it only tests the facing (dot under -0.5). That this means "against the wind" stays M. App turns them
   (`77_wg_ai.js:1267` `faceWind`, called at :1490 and :1492). Change: play it only on those already facing so.
3. No test of the kind of actor there, so a creature that has the group can play it (M). App: NPCs only (`77_wg_ai.js:1238`).

## 6. Breath

1. **The test is the feet + the race-scaled height**, not the eye. H (0x5299f0). Sneaking changes nothing. App: feet + 116 (`06_gl.js:8586`). Change.
2. **The damage falls every frame**, fSuffocationDamage x the frame's time. H (0x567cb0 at 0x568112 to 0x5681b5). App: one hit a second
   (`71_wg_walk.js:239` on, `breathe`). Change.
3. Coming up, or Water Breathing, refills it whole at once and takes the bar away. H. Matches. Knocked down, knocked out or fatigue **under** 0
   empties it. H. Matches. fHoldBreathEndMult: no use was found (M: unused). Matches.
4. NPCs have breath too (0x524070). H. App: the player only, since NPCs do not swim in Play.
5. **The bar is a window of its own** (0x62fdb0, 0x6300e0, 0x630190), with its center at half the screen's width and a twentieth down. H. The label sBreath; the bar
   200 x 10; border 5, padding 2; no numbers; color 0, 0.8, 0.8 at alpha 0.8. Empty: full and red, its alpha 0.6666 + 0.3333 x a sine that
   advances 8 a second. App: a HUD bar in `color_misc` (`95_wg_play.js:1870` `drawBreath`). Change. `MenuSwimFillBar` is this window's bar (0x630190 updates it); whether the HUD
   builds a fourth bar as well (r50 §2) was not read again.

## 7. Weapon choice

1. **The water test**: a ranged weapon scores 0 when the shooter swims, or its feet are under water and the water's level is over **0.7 x (feet z +
   height)**. H (0x5376f9 to 0x537728). The whole world height is scaled, not the body: at a water level of 0 this means the top of its box is
   under. Corrects "0.7 of its height" (r39_ranged §1, r70 §8). App: the swim test alone (`92_wg_combat.js:766`). Change (low).
2. Thrown weapons: fAIRangeMeleeWeaponMult, no ammunition needed, and the model must have ThrowWeapon. H. The ammunition damage last read for a bow is not
   cleared, so a thrown weapon scored after it can gain it (H for the code, M for the effect). App: no ThrowWeapon test. Leave the leftover alone.
3. Ammunition: the first stack that fits, in the list's order. H (0x5374d0). App prefers the ammunition in the quiver (`92_wg_combat.js:784`). Change (low).
4. **Broken copies**: only copies with data of their own are tested, and the best of them that is not at 0 is used. If every copy of the best-scoring
   weapon is at 0, **no weapon is chosen**, not the next best. H (0x5375a0). App passes on to the next best (`92_wg_combat.js`
   `weaponPick`, the `condNow` line). Change.
5. **Drawing a weapon changes no equipment** (0x52c770, 0x52d5b0). H. A two-handed or ranged weapon hides the worn shield; a one-handed one shows it, or
   else the torch; with nothing drawn the torch comes first. No best shield is put on here. App matches (nothing is put on).

## 8. Sound, sky and menus

1. **Region sounds** (0x48a9e0, 0x481250). H. The timer runs only outdoors (or in an interior like it) in a region. A roll that picks none restarts the
   wait. While one plays the timer stays 0. **Changing region resets nothing**; going indoors stops the sound. The first wait is drawn like the
   others, minimum + a random part up to the maximum. App: a new region sets the wait to the minimum and drops the running one
   (`63_wg_sound.js:426`). Change.
2. **Ripples** (0x51c1e0, 0x51c9a0): a fixed pool of the ini's size (M for the key's name). One within 10 units on both axes of a ripple in the first half
   of its life is refused; with the pool full the oldest is reused. H. With pixel-shader water these are not drawn at all. H. App: at most 256 a step
   (`44_wg_precip.js:281`). Low.
3. **Tooltips** (0x590d90). H. The lock row shows only when the level is not 0: the number, or sUnlocked. Matches (`95_wg_play.js:323`). The name gets
   a count for a stack of 2 or more, and a gold pile its amount. Condition, uses, charge and soul come from the copy's data, else the record.
   App: always 1 in the world (`95_wg_play_menus.js:536`). Change.
4. **Map picture** (0x420fb0): everything but activators, containers and statics is hidden, every light included. H. App matches
   (`95_wg_play_map.js:98`). No picture is made while the player is dead. H.
5. **Create class** (0x61dc90, 0x59f730): a pick held by any other slot swaps, within a column too, attributes as well. H. Matches.
6. **Race menu**: a deleted head or hair is only marked and stays in the list, in its place (0x4c0d3e); one brought back keeps that place. H. The menu has no
   deleted test (0x60aeb0), so it would still be offered, unless something clears deleted records after the load (not read). App leaves it out. No change
   until that is read.

## 9. The Construction Set

1. **A restocking count goes one down on a drop: -3 becomes -4.** H (0x4b6f50). r68 §4 already said so. App adds 1, giving -2
   (`50_wg_editor_record.js:849`). Change. No upper limit.
2. **A new NPC's head and hair**: a random skin part of its race and sex that is **not a vampire's**. H (0x530e43, 0x52cb20). No playable test was seen;
   corrects "playable" (r68 §2). App leaves both empty (`editcore/src/edit.rs:569`). Change.
3. The race and class combos are filled by id and the first row is chosen. H; that the list sorts by id is M (the template). App matches.
4. The Wander package: hour 0, idles 60, 20, 10 and five 0. H (0x4aec60). The reset byte is whatever memory held, so 0 is fine. Matches.
5. The writer stores rank and disposition as they are, with no clamp. H (0x4ae5d0).

## Left open

- Whether the AI's own requests (walk, wander idle) replace a script's group (0x540a90).
- What marks an actor active (bit 2: 0x524960, 0x55ffc0), and which cells Detect walks (`ui_MenuMap_markClassOnNode`).
- Which actors GetDetected asks (0x570a31 is the test of a single observer).
- Whether walls and actors are resolved in one sweep (0x525230).
- Whether deleted records are cleared after the load.
- Whether plugin references' XHLT and XCHG reach the copy's data (M: they do).

## Proposed names (names.tsv unchanged)

Most of these functions are named in Ghidra already. One new: 0x5407c0 `isFacingStormWind`.

## Recommended code changes, ranked

1. H: a drop on a restocking count: -3 to -4 (`50_wg_editor_record.js:849`).
2. H: storm idle by wind speed, interiors like exteriors too, and turn nobody (`77_wg_ai.js:1251`, `:1267`, `:1490`, `:1492`).
3. H: breath by feet + race-scaled height, damage every frame (`06_gl.js:8586`, `71_wg_walk.js:239`).
4. H: the sight ray at height + 5 (138 for people, a creature's own box, no scale), blocked by land (`73_wg_scripts.js:1432`, `:1455`).
5. H: Dispel and Remove Curse rolled every frame, their own spell not spared, the walk started again (`93_wg_magic.js:343`, `:441-465`).
6. H: no weapon when the best one's copies are all broken (`92_wg_combat.js:778`).
7. H: corners that turn with the body, asked only when needed, no slope test on them (`71_wg_walk.js:592`).
8. H: PlaceAtMe finds a spot per copy (`73_wg_scripts.js:1058`).
9. H: region sounds: a new region does not reset the wait (`63_wg_sound.js:426`).
10. H: Random's warning for every maximum up to 8191 with those low bytes (`editcore/src/mwscript/check.rs:629`).
11. H: the breath bar's place, size, label and colors (`95_wg_play.js:1870`).
12. H: a new NPC gets a random head and hair, never a vampire's (`editcore/src/edit.rs:569`).
13. H: tooltips of world stacks and gold show the count (`95_wg_play_menus.js:536`).
14. H: PlayGroup flag 2 starts at Loop Start; SpellCast and the melee weapon groups do nothing (`73_wg_scripts.js:1207`, `:2841`).
15. H: storm wind on walking speed (new; `77_wg_ai.js` `speeds` and `06_gl.js` `_walkStep`).
16. H field, M use: mid-body without scale (`73_wg_scripts.js:3481`).
17. H: the head-on turn, the edge stop, the 0.7 water test, ThrowWeapon and the ammunition's order (`77_wg_ai.js:1065`, `71_wg_walk.js`, `92_wg_combat.js:766`, `:784`).
