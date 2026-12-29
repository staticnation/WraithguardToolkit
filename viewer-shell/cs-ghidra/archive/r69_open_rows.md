# r69: the open rows that matter most to the app (game and CS, read 2026-12-28)

H = read in the code, M = inferred from it. Read only: nothing in the Ghidra project was changed, and nothing was run in
the game.

Programs: `/CS-Ghidra/Morrowind.Original.exe` (the game, unpatched; every address below unless marked CS) and
`/CS-Ghidra/TES Construction Set.exe`. The paths in METHOD.md no longer resolve. Checked first: the CS's script function
table is at 0x6c1350 (12-byte entries, opcodes from 0x1000), and the game's twin at 0x7a9540. `OPEN.md`'s rows were ranked by the
app code that depends on them; this note covers the ones reached.

## 1. Random (0x1021)

- The operand copier 0x478e90 treats the low byte of the maximum as text. When it is one of A B D F G L M O R S T (65, 66, 68,
  70, 71, 76, 77, 79, 82, 83, 84) and the high byte is under 32, the high byte is replaced by 4 (0x478f6a-0x478f99) [H].
  The handler reads the maximum as a signed 16-bit number (0x479903, 0x50753c) [H]. So `set x to Random 70` rolls 0..1093.
- 67 (C) is safe in `set` [H]; the condition converter 0x478620 puts 4 there too [H]. In a condition the reader then runs on
  past the maximum; what it reads is not predictable [M].
- That these are the patch notes' "65 to 84" (fix 141) [M].
- `set` with any other maximum under 256 stops at the zero high byte, so an operator after it is lost [H]. One that needed
  the Random as its second value (`5 + Random 100`) leaves two values: error, and the script fails [H].
- Condition: 0x4ffcc0 evaluates each side apart, so `50 > Random 100` keeps its comparison [H].
- A multiple of 256: the low byte is 0 and the high byte is what the buffer held before, usually 0, a division fault [M].
- Wraithguard: `editcore/src/mwscript/check.rs:614` (`game_bugs`) has the multiple of 256 and the condition; not the
  letters, nor `set`.

## 2. PlaceAtMe (0x45d960, 0x45dc60, 0x4c0e80)

- All three of the anchor's rotation values are copied [H].
- A direction is taken when a level ray at the anchor's z + the player's camera height is clear for the distance + the
  object's widest extent, and there is ground: outdoors land less than fFallDamageDistanceMin below, else a ray down that far
  that hits [H]. Otherwise 0 -> 3 -> 1 -> 2; all blocked, the anchor's own position [H].
- Then a ray down from z + distance, 2 x distance long (0x590c50), puts the copy on the nearest surface whose normal has
  z >= 0.5; with no hit it keeps the anchor's z [H]. The land lift in 0x4c0e80 is for a null reference only, never here [H].
- Wraithguard: `ui/src/73_wg_scripts.js:1045` keeps the anchor's z and heading, with no block test.

## 3. Other script functions

- GetMasserPhase and GetSecundaPhase (0x442500, calls 0x50c791, 0x50c7e3): both read Secunda and return 0..4: phases 1 and 7
  give 1, 2 and 6 give 2, 3 and 5 give 3, 4 gives 4 [H]. `73_wg_scripts.js:843` returns 0..7.
- ModHealth, ModMagicka, ModFatigue (0x401060): the current value moves by the same amount as the base [H]. Matches (`:1220`).
- PositionCell (0x5063b3): the name is compared with the moved reference's own cell; if it differs, the cell is looked up
  (0x4ba9b0), and one not found does nothing; an exterior is corrected to the position's square [H]. Whether the lookup
  finds a named exterior was not read. Matches (`:1003`) as far as read.
- `[game+0x2e4]+0x24` bit 0x4 is ToggleGodMode's: the console toggles it (0x503d6c) and prints "God Mode" [H].
- ShowRestMenu's 0x56f810 asks only whether enemies near forbid rest; it is no bed or setting test [H].

## 4. An NPC's torch (0x524e40, 0x524d00)

- Virtual +0x168 is "swims", +0x16c "walks", +0x170 "flies" (used by 0x521800, 0x5218a0, 0x521850) [H]. An NPC's +0x16c is
  always true (vtable 0x749f68), so beasts take torches [H].
- A cell where sleeping is illegal (flag 0x4) is never dark [H]. A behave-like-exterior interior is tested by its own ambient
  colour like any interior, and by the hour as well [H].
- State 0x10000 is combat: there a torch stays only with a one-handed weapon and no shield [H]. No torch while swimming [H].
- The player term +0x5c8 is the vision modifier: Night Eye (magnitude / 100, held to +-1) and SetPCVisionBonus [H].
- Wraithguard: `ui/src/18_cellpreview.js:23-52` lacks the sleep rule and the chance by hour; `viewcore/src/npc.rs:1304`
  leaves beasts out.

## 5. Magic

- Disintegrate (0x460780, 0x4608c0): flags 0x1d0 have no "applied once", so the magnitude is rolled every frame; with no
  duration it is rolled once and taken whole (0x518460) [H]. Armor order (0x460926-0x460a6f): shield, cuirass, left and
  right pauldron, left and right bracer, left and right gauntlet, helmet, greaves, boots (slots 8, 1, 2, 3, 9, 10, 6, 7, 0,
  4, 5) [H]. `92_wg_combat.js:1717-1733` rolls each frame, matches; `:1116` takes the first of the worn list after the shield.
- Lock (0x45f9a0) refuses organic containers: +0x174 of a container (0x4aded0) returns its flag bit 0 [H].
- Sound (0x461690): the total +0x33c goes down while the effect lasts, so its addition lowers the cast chance [H].
- The area test (0x5702b0): 3D, strictly under the radius, to position + half the height; the dead, dying, knocked down and
  out are left out, but the player is added without those tests [H]. `73_wg_scripts.js:3235` uses the feet, `<=`, and tests the player.
- 0x5577f0 after a spell's damage: nothing for the dead, dying or a player in god mode; else the health loss, then the
  knockdown test and the crime report [H].
- 0x5293b0(h): true when the actor is submerged by at least its swim height + h [H].

## 6. Weather, music and region sounds

- Update functions: clear 0x446de0 is clear's alone; cloudy 0x447b80, foggy 0x448990, overcast 0x449850, rain 0x44ab50,
  thunder 0x44c760, ash 0x44ddb0, blight 0x44efb0, snow 0x4502a0, blizzard 0x451380 [H].
- Blight's wind walks with clear's k = 1 [H]. Ash and blight turn the cloud node away from the storm's origin; the storm's
  alpha is (w - T) / (1 - T) [H].
- Blight disease: a roll of 0..1 <= w x chance x dt, and w <= the threshold, gives a random one of its list [H].
- Rain: each frame, with a chance of (target - active) / target, (target - active) x dt / Entrance Speed drops are added,
  at least one [H].
- A flake starts at a random x, y across the diameter and z between the heights, lives 7.5 to 30 s, and wraps (it is not
  removed) in x, y and past Low Kill in z (0x452300, 0x4525d0) [H]. Snow Ripples: every frame a flake is under the water it
  makes Per Flake ripples, each at a random offset within the radius, where the land is under the water [H].
  `44_wg_precip.js:308` makes them once, on the crossing, with no offset.
- Music (0x40f7c0, 0x410ea0): Battle while any actor fights, else Explore; a new track when the state changes or the old one
  ends, a 1 s fade, each an independent rand % count, so a track can repeat [H]. `63_wg_sound.js:591` shuffles.
- Region sounds (0x48a9e0, 0x481250): out of doors and in behave-like-exterior cells; the list is walked in order, the
  first with rand % 100 < chance plays; the timer stands at 0 while one plays; a maximum under minimum + 1 becomes
  minimum + 1 [H]. `63_wg_sound.js:432-438` keeps its timer running while one plays.

## 7. Actors

- Swim speeds 0x5270b0 and 0x527130 both use fSwimRunBase and fSwimRunAthleticsMult; nothing pushes the Walk pair (0x3c7,
  0x3c9) [H]. r45_magic §5.1 was wrong. `71_wg_walk.js:162` and `77_wg_ai.js` match.
- fWereWolfRunMult is read twice: in the animation rate (0x540d19) and in the move itself (0x53e373), the second for actor
  kind 2, the player, only; both need werewolf form, running, no flight; the first also no drawn weapon, the second no
  swimming [H].
- iFightAlarmMult (0x4a0): no push of its index anywhere [M: unused].
- Flee (0x549e76) takes rand % node count and tests only for a missing grid, so a grid with no nodes divides by zero [H].
  Wander's 0x5339d8 is no node pick, and its start (0x533750) tests the count [H].
- `detectPresence` 0x570a60 asks the sight test 0x53b200, which stops at the view distance; the observer must share an
  interior; the target's allies are skipped [H]. `95_wg_play_rest.js:119` (`seen`) has no distance.
- The arrest walk 0x531a00 sets bit 20 on the player [H].
- iWereWolfFightMod counts for any NPC against a werewolf, not only guards (0x530a20) [H]. Matches (`77_wg_ai.js:416`).
- `isTargetAttackable`: an actor that cannot fly refuses a flying target, out of doors, when it is higher than reach above
  both the actor and the land; reach is the attack reach, times fCombatDistance when it is under that [H].

## 8. Animation slots (0x53fba0)

- Attack, cast, ready and sheathe go to Upper [H]. Then an idle left arm copies Upper, and **Lower does too when it holds the
  stance idle**: not moving, not sneaking (with exceptions in water and for the ready-spell idle) [H]. So a standing swing is whole-body and a moving one is not:
  r38 and r39_backlog each had half.
- IdleStorm (17) goes on Upper out of doors when the wind is over fStromWindSpeed, the actor faces against it (dot < -0.5), nothing
  is drawn or readied, Upper is idle, and it is neither submerged nor a werewolf [H; that the dot means "against the wind" M].
- Wraithguard: `92_wg_combat.js:576` leaves the legs at the idle in a standing swing.

## 9. CS

- 0x430443 / 0x430471 are the Globals dialog's value (short -32768..32767, long the full range); 0x42edb5 / 0x42ee11 the Sound
  dialog's minimum and maximum range, 0..255 [H].
- The random head and hair (0x4029b9): srand(time) once a session, then rand [H].
- LAND: a new one has flags 0 (0x50dcd0); the writer 0x510070 writes VCLR only with flag 2 and VTEX only with flag 4 and a
  painted tile [H]. With r23's brush flags a first height stroke saves DATA 9, no VCLR, no VTEX. 0x5158a0 is the drag brush
  and 0x516000 the flatten brush, which takes a target height [H].
- VHGT: heights cut to eighths, steps held to +-127 with "Error saving land height data"; after the first cut the running height
  follows what was written [H].
- Duplicate (0x465da0) copies position, rotation, scale when not 1 and one attachment; not the owner [H].

## 10. Small ones

- Fix 193: 0x4a428d seeds from the reference's scene node pointer, not its number
  [H; the field's name M]. So the same things come back only while that node stays where it is in memory [M]; `95_wg_play_rest.js`
  `respawn` rolls anew each time, which the game does too once the node is rebuilt [M].
- `animateLipsync` 0x470780: the talk clock is (Talk Stop - Talk Start) x level, with no start added [H].
- 0x4a0fd0 and 0x4a1120 hold no condition factor; their callers apply it [H].
- 0x52d010 walks the worn list only [H]; an unequipped item is not on it [M].

## Left open

- Tried and not settled: which of Dispel and the Cures re-roll on later frames (0x4556c0's callers are guarded by a counter whose
  reset was not found); the snow spawn chance and the ripple's sprite, size and life; whether 0x4958b0 refuses a weapon at 0
  condition (read in part); the PositionCell lookup of named exteriors.
- Not reached: every `OPEN.md` row this note does not name.

## Proposed names (not applied; `names.tsv` unchanged)

| Address | Now | Proposed |
|---|---|---|
| 0x478620 | splitRelationalExpr | ConvertInfixToPostfix |
| 0x524d00 | isCellDarkEnough | IsDarkEnoughForTorch |
| 0x56f810 | checkNearbyEnemiesAllowRest | keep (body confirmed) |
| 0x5293b0 | canMoveUpDistToWaterSurface | IsSubmergedBy |
| 0x42fd40 (CS) | DialogProc_0042fd40 | DlgProc_Globals |
| 0x42e4e0 (CS) | DialogProc_0042e4e0 | DlgProc_Sound |
| 0x5158a0 (CS) | editTerrainAtWorldPos | LandBrush_Drag |
| 0x516000 (CS) | flattenTerrainAtWorldPos | keep (body confirmed) |

## Recommended changes, ranked

1. H: Script Edit warns for a Random maximum of 65, 66, 68, 70, 71, 76, 77, 79, 82, 83 or 84 (it rolls to N + 1023), and for one under 256 in a `set`
   with an operator beside it: `check.rs:614`.
2. H: a standing swing, cast or draw plays on the legs too: `92_wg_combat.js:576`.
3. H: Disintegrate Armor's order: `92_wg_combat.js:1116`; the two "Guess" comments there (`:1098`, `:1115`) can go.
4. H: PlaceAtMe lands on the surface, tries the other directions and copies the whole rotation: `73_wg_scripts.js:1045`.
5. H: both moon functions return Secunda's 0..4: `73_wg_scripts.js:843`.
6. H: no torch where sleeping is illegal, the chance by hour, torches for beasts: `18_cellpreview.js:23-52`, `npc.rs:1304`.
7. H: `seen()` stops at the view distance: `95_wg_play_rest.js:119`.
8. H: Lock refuses an organic container: `93_wg_magic.js:376` (`lockable`, for effect 12 only).
9. H: `areaActors` measures to half the height, strictly under, and does not test the player's state: `73_wg_scripts.js:3235`.
10. H: snow ripples every frame under water at random offsets: `44_wg_precip.js:308`; music as an independent draw:
    `63_wg_sound.js:591`; the region timer held while a sound plays: `63_wg_sound.js:434`.
11. H: IdleStorm: `77_wg_ai.js:1167` (`chooseIdle`).
