# r87: the storm, the breath, a spell's witnesses, the unnoticed flag and r85's leftovers (game, read 2026-12-29)

H = read in the code or in the file, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit f41fb39; `.js` files are in `viewer-shell/ui/src`.
The active flag, a script's hold on an actor, Detect's cells and GetDetected were read here too, at the same time as another session's
[r86](r86_r74_leftovers.md), and came out the same; only what that note does not have is kept.

## 1. The active distance and the planner list

- H. The view distance in the active test (r86 §2) is game object +0x4c, the registry's Render Distance: held to 2500 to 7168 when read at start (0x428d0f), and written again from the camera's far
  distance only when the settings are saved (`writeRegistrySettings` 0x429400). So the slider moves the picture at once, and the active distance at the next save of the settings.
- H. **The player is not on the planner list** the crime scans walk: `addMobilesToCell` 0x484e50 passes over the three player ids, 0x524960 adds no player, and `calculateMovement` 0x56f250 runs the
  list and then the player's planner on its own. So the player is no witness of its own spell. App matches (`73_wg_scripts.js:1937`).
- H. A harmful spell's crime (0x516d90) asks both scans about the **victim**, not the caster, and then adds the victim. App matches (`:1939-1946`).

## 2. The AI distance

- H. Process manager +0x82c = 1000 + 6000 x the setting (0x571510). `fillProcessLists` 0x571190: past it an actor that is wandering or has no package, and is neither in combat nor making an
  arrest, is run by turns, half of them each frame, with the time it missed kept for it. Nothing stops. No change for the app.

## 3. Not noticed (mobile flag bit 27)

- H. Four readers. The hit roll 0x55537e gives the victim no defence; a weapon's strike multiplies by fCombatCriticalStrikeMult and says sTargetCriticalStrike; a projectile multiplies by
  fCombatKODamageMult; `applyHealthDamage` 0x557cf0 plays Critical Damage in place of Health Damage.
- H. The strike and the projectile clear it when done. **A spell does not**, so it stays until the next weapon or projectile hit on that actor, which then counts as unnoticed. (M: a bug of the game's.)
- H. No reader is in the reaction to a crime: a victim that did not notice reacts as one that did. That settles the TODO guess.

## 4. The storm

- H. The wind value is the weather's Wind Speed, blended by the transition (0x4422b0), over fStromWindSpeed. Facing is the actor's true forward; its dot with the wind's way under -0.5 is facing into
  the wind. No test of kind, so creatures too. App matches (`77_wg_ai.js:1279`, `:1298`).
- H. **IdleStorm goes on the upper body only** (0x53fba0, 0x5404f6 to 0x540762). The legs keep their idle or their walk, and the left arm takes the legs' group, or Torch. So it plays while walking into
  the wind too. Not with a weapon drawn, a spell readied, in water or as a werewolf. All sections are set to the stance's idle at the start of each frame, so it ends as soon as a test fails.
- App: a whole-body idle, only when standing (`:1250`, `:1535`).
- H. The walk (`movementPhysics` 0x53e270): both ways are unit vectors; speed x (1 + fStromWalkMult x their dot). No test for flying or falling was seen (M: it applies there too).
- H. At the water's surface a moving actor gets the same factor in **any** wind, and one that is not moving drifts along the wind at 10 units a second x (wind / fStromWindSpeed). App: factor 1
  in water (`:1311`), no drift.

## 5. The breath

- H. Empty is pure red (1, 0, 0). The sine takes radians and advances by 8 a second. App matches.
- H. The phase starts at 0 when the window is made and moves only while empty; it is not set back on a refill. App starts it again each time (too small to see).
- H. The frame is the game's fixed frame art (`ui_createFixedFrame`), not a plain line. The label is given no color, so the default (M: `color_normal`).
- H. Out of breath, each frame's damage starts Drowning Damage **only when it is not already playing on that actor**: end to end, not once a second (0x557eb2). `Drown` at death the same way.
  App: once a second (`71_wg_walk.js:266-271`).
- H. `applyHealthDamage` kills at health 1 or less; the actor's own frame at less than 1.

## 6. Leftovers of r85

- H. `WerewolfClawMult` is a float global, 25, in Bloodmoon.esm only.
- H. Data handler +0xb375 is set during saving, both ways of loading and starting a new game; +0xb376 while the plugins load and in `saveGame2`. So `updateBipedParts` jumps to Equip Stop only then, never in play.

## Not settled

- The surface test's exact depth for actors that are not people. Whether the storm factor is meant in the air.
- The rest of TODO.md's guesses (walls, floor corners, sight, Dispel, weapon copies, tooltips): next rounds.

## Proposed names (`names.tsv` unchanged)

None; the names used are the project's.

## Recommended changes, ranked

1. H. IdleStorm on the upper body only, also while walking into the wind; not with a weapon drawn or a spell readied (`77_wg_ai.js:1250`, `:1263-1266`, `:1535`).
2. H. Drowning Damage starts again when it has ended, not once a second (`71_wg_walk.js:266-271`). Low.
3. H. At the surface the wind factor applies in any wind, and a still swimmer drifts at 10 x (wind / fStromWindSpeed) a second (`77_wg_ai.js:1311`, `06_gl.js:8510`). Low.
4. H. The breath window's frame is the game's frame art (`95_wg_play.js:1876`). Low.

No change needed: the storm's wind value and facing, a spell's witnesses, the red and the sine. Their TODO guesses can go.
