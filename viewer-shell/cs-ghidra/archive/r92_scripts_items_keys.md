# r92: script, item and animation rows: PositionCell outdoors, remote reads, who runs scripts, key names (game, read 2026-12-29)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of the working tree on 2026-12-29; `.js` files are in `viewer-shell/ui/src`.

## 1. PositionCell takes a named exterior, and a region's name too

- H. The lookup (0x4ba9b0) compares each cell's id, and a cell's id (0x4e2590) is: its name, when it has one or is an interior; else **its region's display name** (region +0x30); else, with no region, the setting
  at index 952 (the default cell name). So "Balmora" matches, and so does "Ascadian Isles Region". A region's internal id does not, unless the two are the same.
- H. For an object or an NPC (0x5063b3 to 0x5064e0): the name is first compared with the id of the cell it is in, then looked up. When the cell found is an exterior whose square is not the target's, the cell at the target's
  X / Y is taken instead (0x4baa10); when there is none there, nothing happens. Which exterior the name found therefore makes no difference.
- H. For the player (0x45c970) the cell found is handed to the cell change with the position. M: an exterior goes by the position.
- **Corrects** script_runtime.md (r15 §1c, r43_script §2.2: an unnamed exterior "has an empty name and never matches") and script_compiler.md (a region name "does nothing").

## 2. Script runs

- H. The frame function returns before any script when the active window is not the game's, unless cells are being tested (0x41aaf0).
- H. The pass (0x48ac30) runs the player first, then each loaded cell's persistent, actor and temporary lists in that order; an item's script runs inside its owner's turn, from the item's own data and at the owner's place
  (0x49a4c0). A thing in no turn has no item scripts.
- H. `ref.var` read on a reference with no script data gives 0 (0x4790e0, case 'R': the value starts at 0 and the read is left out). App matches (`readRemote`).
- H. SetDelete always marks the reference changed (0x50c53d to 0x50c547): there is no test of the DontSaveObject byte.
- H. The engine sets OnPCHitMe in one function (0x556320, both uses of the string) and clears it nowhere.
- H. ClearInfoActor (0x4b2170 with no actor) empties the line's first speaker, when it has one, and marks the line changed.
- M. Fall calls the actor's `jumpingFalling` slot (+0x50) with 1; the name is the project's.
- H. Enabling an actor (0x5636a0): not for a deleted or disabled one, nor one without 3D. It gets its mobile if it had none, an AI planner, a snap to the ground and its collision; a corpse is left out only while a save is loading.

## 3. Items

- H. The key step skipped on loading a reference (0x4df6a5) tests the "loading or saving" byte +0xb375, the one the other rounds know.
- M. The barter list's test at vtable +0x9c is `getWeight` by the project's types: what weighs nothing is not on sale loose.
- M. Layouts by the project's types: ItemStack is count, item, data array; ItemData is stack count, owner, lock variable or rank, condition or light time, charge or soul, script, script data (28 bytes); Inventory is flags, list, light.

## 4. Animation

- H. Key names by kind (table 0x78abc8, eight columns): kind 2 Start, Hit, Stop; kind 4 Block Start, Block Hit, Block Stop; kind 5 Equip Start / Attach / Stop, Unequip Start / Detach / Stop, Start, Stop.
- H. The head's times come from the text keys **"Talk: Start", "Talk: Stop", "Blink: Start" and "Blink: Stop"**, with the colon, found anywhere in a key's text (`strstr`, 0x4704b0). When both pairs are empty the head gets no
  morph at all. The game's own data has them so: 154 meshes in Morrowind.bsa, every one with the colon; in b_n_redguard_m_head_02.nif Talk starts at 0 and Blink stops at 2.0.
- H. 0x46b950 looks up Bip01 Spine1 (+0x14), Bip01 Spine2 (+0x18) and Bip01 Head (+0x20).

## 5. Still open

What the player's cell change does with an exterior far from the position; the outcome of an out-of-range local; the rest of the script rows, which need a run in the game.

## Code changes, ranked

1. H. `viewer-shell/gardenfell/crates/gardenfell-nif/src/nif.rs:687-707` (`face_marks`): match "talk: start", "talk: stop", "blink: start", "blink: stop" (the game: found anywhere in the key, case kept). It takes only the form
   without the colon, which no mesh in Morrowind.bsa has, so every stock head falls back to the controller's whole range (`18_cellpreview.js:3152`): M, a blink then runs through the talk morph as well. The test in
   `viewcore/src/preview.rs:749` uses the wrong form too. This file is Robin's: it needs a patch in the series.
2. H. `73_wg_scripts.js:1036-1041`: PositionCell of an object to a named exterior, or to a region's display name that an unnamed cell has, moves it to the square of its X / Y. The app says the game does nothing.
3. H. `editcore/src/mwscript/check.rs:1095-1113` with `editcore/src/scripts.rs:257-271`: no "the game ignores this line" for a region's display name, once a cell without a name lies in it. The lookup there goes by the region's id, and the
   tests at check.rs:1719 and 1734 expect the warning.
