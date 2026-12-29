# r77: open rows for Play (game, read 2026-12-29)

The rows r75 left open. H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and
nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched; every address below). Checked first: the CS's script function table is at
0x6c1350. App lines are those of commit 1cae805; `.js` files are in `viewer-shell/ui/src`.

## 1. Touch: the weapon's part in the reach

H. The test 0x554f20 (through 0x554c30 / 0x554ba0) takes its reach from 0x5584c0, times fCombatDistance when it is under fCombatDistance:
- a readied melee weapon (type under 9): its reach, at least 1;
- magic readied and no weapon: 1, not fHandToHandReach;
- a readied bow, crossbow or thrown weapon: max(1000, fProjectileMaxSpeed) x the ammunition's speed, so no limit here;
- an AI whose next action is a Target spell: max(1000, fTargetSpellMaxSpeed) x the effect's speed.

Both the height difference and the 3D distance less half of each body's depth (0x53add0) must be under it. The second limit (0x5147d5,
iMaxActivateDist or the caster's width) still applies. Indoors both must be in the same cell. An NPC looks only through its own targets,
with no line of sight there; the player through every active actor, with one. Swimmers and flyers skip the up and down angle.

## 2. The map's fog

- **The blob** (0x42fa50). H for x: its middle is at sub / 16 of the tile, so on the square's corner. The **south-west** one: y runs from the
  tile's bottom, by the neighbors' offsets (0x420710) and the interior's row (0x420520), which agree (H/M).
- **Uncovered** (0x5edec0). H. Outdoors over 2 of 255; **indoors over 32**. r64 had 2 for both.

## 3. The paper doll (0x5cd560)

- H. The weapon is put in the hand when it is not drawn. A thrown one (type 11) also when the player is in first person.
- H. The off hand is free with no weapon, or one whose group is 0x8c (thrown) or 0x8d (one-handed). Free, with magic readied or a readied weapon
  drawn: the shield is put back, else the light (0x4e9170). Not free, with a shield readied: the shield and light come off (0x4e9390).
  Lockpicks and probes were not checked.
- The virtual at vtable +0xac is `isThirdPerson` 0x567940 for the player (vtable 0x74b174, slot 0x74b220); the project's
  decompiler shows it as `gatherCollisions`.

## 4. A wander idle's loop count

H. **0: it plays once.** 0x533be0 sets the actor's state to 0x11 (Wait); on the next pass 0x53fba0 meets that state with a group from 1 to 8 on the
legs, writes 0 to the legs' request (0x53fcfe) and makes the state "busy with this group". The upper body and left arm keep the default -1, so they
hold until the legs end. Every other request starts at -1 (for ever).
- The stance idles (hh, 1h, 2c, 2w, spell, crossbow) get a random 1 to 4 more passes each time they start (0x5404f0), when their loop has a length. The
  plain Idle loops for ever. Nothing to see in either: the same group starts again.
- 0x540a90 puts the AI's group back each frame when the section's group differs, unless the request's mode is 8 or it has no group. (r76 has the
  row about a script's PlayGroup.)

## 5. Load doors

- H. **Walking into one does nothing.** 0x550df0 leaves before the opening code for a door with a destination, whoever walks into it. 0x54ff5b
  only counts it as a wall.
- H. Of the callers of 0x4e5340 (has it a destination?), none is an AI function; the path code never asks for one.
- H. **An NPC's Activate package does go through.** 0x5364cd calls the plain activation 0x4e9610, whose load door branch plays the open
  sound at the player and moves a non-player to the destination (`cellChangeNonPlayerMobile`). A script's `Activate` with an actor does the same.

## 6. The crosshair

H. The node "Center Target" (WorldController +0xf4) is hidden and shown as a whole:
- the main loop, each frame: hidden if there is no player, the player is in **third person** (+0xac), or the crosshair option is off
  (WorldController +0x94), 0x41ab9f to 0x41ac08;
- opening a menu hides it (0x594fbb); leaving shows it again only in first person with the option on (0x5951a8);
- the loading window hides it (0x5966f0) and 0x596790 puts it back; ToggleMenus hides it too (0x504441, flag 0x4000).
- The main loop only hides; a change of view shows it again (0x542570 through 0x4106c0; r79_open_rows §3).

## 7. Rain and snow against the world

- H. Both nodes get a depth property with test and write off (0x43c030); 0x6b833b turns that into "always pass", no write.
- H. They are children of worldRoot, put there before the objects and the land (0x417fec, 0x418008).
- H (files). `raindrop.nif` and `bm_snow_01.nif` have alpha flags 0xed: blended, NoSorter clear, so they wait for the far-to-near pass after everything
  solid (animation_and_nif.md 4).
- M, from the three: **a drop or flake is drawn over walls, roofs and ground nearer than it**. Not watched in the game. App: depth test on (`44_wg_precip.js:210`, `:397`).

## Not settled

- Lockpicks and probes in the paper doll's off-hand test.
- r76's topics were left alone.

## Proposed names (`names.tsv` unchanged)

None: every function here has its name. The virtual +0xac of the actor vtables: `isThirdPerson`. WorldController +0xf4 `sgCenterTarget`, +0x94 `crosshairOff`.

## Recommended changes, ranked

1. H. No crosshair in third person (`95_wg_play_options.js:99` `drawCross`, asked again when the view changes; `95_wg_play.js:1722`).
2. H. Touch reaches as far as the readied weapon: `95_wg_play_fight.js:392` and `92_wg_combat.js:737` take `reach(A)`, with 1 x fCombatDistance for
   no weapon with magic readied, and no first limit for a ranged one.
3. H. The map indoors: uncovered over 32, not 2 (`95_wg_play_map.js` `shown`).
4. H/M. The fog's blob on the square's south-west corner: drop the two `+0.5` in `95_wg_play_map.js` `blobs`.
5. M. Rain and snow drawn with no depth test (`44_wg_precip.js:210`, `:397`). Look at the game first: it shows drops through roofs. The present look could
   stay as a switch.
6. H. The figure's shield or light by the weapon and by what is drawn (`95_wg_play_menus.js` `figurePath`). Low.
7. H. An Activate package on a load door takes the NPC through (`73_wg_scripts.js:2422` only marks the door activated). Low.

No change: the wander idle plays once already (`77_wg_ai.js` `idle`); walking into a load door already does nothing (`95_wg_play.js` `npcDoor`).
