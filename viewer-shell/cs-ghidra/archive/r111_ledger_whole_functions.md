# r111: ledger round, three functions read whole against the app (game, read 2026-12-30)

H = read in the code. Read only; nothing was run in the game or in Play. Cut short by the usage limit.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit a0b18f1.

- H. `checkAdvancementReqs` 0x4ad420 (Rank Requirement): `rank_requirement` in `viewer-shell/editcore/src/dialogue_game.rs:236` has the same tests and the same results 0 to 3.
- H. `applyAR` 0x54d820: the damage taken off, its floor of 1, the slot odds, the wear, the sound's weight class and the skill practiced are as in `92_wg_combat.js` (`damage`, `armorWear` 1161). One difference: the armor sound is at full volume only when the damage left is at most half of what the armor took off; otherwise it is quieter, by the swing
  (r73_reading_list has the formula). The app always plays it at full.
- H. `isInAttackAnim` 0x5567d0 is true in a swing, a cast, and while a lockpick or probe is used. `follow` (`95_wg_play_body.js:136`) has the first two; Play has no clip for the third.

Read but not compared yet: 0x5374d0 (the first ammunition stack that fits, by the list's order), 0x5375a0, 0x49a880 (the order of an actor's own stacks), 0x4e7970 (when two copies stack), 0x43ec20.

## Recommended changes, ranked

1. H. Low. The armor sound's volume by the blow (`viewer-shell/ui/src/92_wg_combat.js:1168`, the `noise` call in `armorWear`).
