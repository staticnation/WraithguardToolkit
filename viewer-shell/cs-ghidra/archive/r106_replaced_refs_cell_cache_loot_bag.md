# r106: which reference a later plugin's record edits, moved references, the cell cache's order, the overflow loot bag, location markers (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). App lines are those of commit a0b18f1. `world.rs` is `viewer-shell/gardenfell/crates/gardenfell-world/src/world.rs`; `.js` files are in `viewer-shell/ui/src`.
Questions: OPEN.md's r44_cells rows on cells and references, r65_leveled_spawns §6, r47_review §patch 2 item 9.

## 1. Which reference a record edits: two readers, two rules

A plugin's cell record is read in two passes: the references before NAM0 as the plugin loads (0x4dcbb0), those after it when the cell is first needed (0x4dd6a0). r35 and r44_cells §2.2 gave both the same rule. They differ.

"Own" is an FRMR with top byte 0. "Full id" is the load place x 0x1000000 + the number; places count from 1.

| | before NAM0 (0x4dcbb0) | after NAM0 (0x4dd6a0) |
|---|---|---|
| own | no search at all: always a new reference | full id with this plugin's place; then, **only when the plugin's header has the master flag**, the low 24 bits alone |
| a master's | full id (with r35's AND of the two top bytes), then the low 24 bits | full id (a true shift and add, no AND), then full id with this plugin's own place, then the low 24 bits (master flag or not) |
| found by a master's full id | cleared and the record read over it | the same |
| found by the low 24 bits | cleared and the record read over it | **kept as it is**: the record is skipped up to DATA; only its DELE counts |
| not found | new | new |

- H. All of the above, checked in the instructions (0x4dd010 to 0x4dd236; 0x4dd80b to 0x4dd9a5). All searches are in the three lists of the cell being loaded: actors, persistent others, temporary.
- H. The master flag is bit 0 of the TES3 header's flags (0x4b6190, set at 0x4b4b60's header read), not the file's extension.
- So an ordinary plugin's own new reference **never** takes over a master's with the same number. r44_cells §2.2's "a new reference whose number equals a master's takes that master reference over" is wrong in both passes.
- H for the code, M for how often it shows: a plugin **with** the master flag that adds a temporary reference whose number is already used in that cell by an earlier plugin does not get it: the earlier reference stays, unchanged, and the new one is never made.
- M. Why the skip is there: a reference changed in the game stays in memory when its cell is unloaded (§4). When the files are read again it is found by number and must not be put back.
- App: `in_cell` / `by_low_index` (`world.rs:366-396`, used at 2029-2037 and 2165-2175, patch 0038) follow the old rule for every plugin and both passes: B.esp's own 5 replaces A.esm's 5. The test
  `a_plugins_own_reference_takes_over_a_masters_with_the_same_number_in_that_cell_only` (`gardenfell-world/tests/wraithguard_cells.rs`) states the wrong rule. In the game both stand. How many references of a real load order this hides was not counted
  (`refs_low_index` in the load's stats is the number to look at).

## 2. Moved references

- H. Flags of a cell's 16-byte moved record (+0x50): 1 = it is back in this cell; 2 = still to be carried out after loading; 4 = the destination is a room's name (CNAM), else a grid (CNDT); 8 = its reference was not found and was made new. Settles r44_cells Limits.
- H. **Flag 8 does not drop the move.** 0x4dc610 puts the new reference into the destination like any other, then clears its moved flag and frees the record. Corrects r44_cells §1.2 (L-M).
- H. No destination cell: a log line, the record is freed, and the reference stays in its home cell's list with its new position.
- H. While plugins load (not a save), each move carried out also puts the MVRF number into the home cell's list at +0x54. The lazy reader (§1) looks an own reference's full id up there, and skips the record when found. That is what keeps a
  moved temporary reference from coming back.
- H for the code, M for the result: that list holds MVRF's number **as the plugin wrote it**, whose top byte is the master's place in the plugin's own list, and it is compared with the load place. When the two differ (a master that is not at
  the same place in both), the reference is made again in its old cell and stands twice.
- H. `getOrCreateMovedRef` 0x4dc480 finds the record of a reference that leaves and clears flag 1, or adds one. `reclaimMovedRef2` 0x4dc260 brings it home: actors to +0x30, the rest to +0x40, both cells marked changed.
- App: a destination that no plugin has is made up as an empty cell with the reference in it (`world.rs:2251-2262`). The number of moves dropped for a mismatch is separate (`refs_move_dropped`). Play and the Preview do not show the doubling.

## 3. The respawn pass over moved references (`scanClearRespawnCorpses` 0x4e29b0)

- H. For moved records without flag 1 only a **respawning** dead actor is handled (it lives again). One that is only due to be cleared is left; in its own cell's list it would be deleted.

## 4. The cell cache (`registerLoadedExteriorCell` 0x489ec0, `pushInteriorCellToFront` 0x489d20)

- H. **Newest first.** An exterior cell of the 3x3 goes in at place 0, one of the ring at place 9; the others move down one, to the gap the cell left when it was already in the list, and else to the end. A ring cell that is still wanted keeps its place.
  What falls off the end is unloaded. So a cell loaded again counts as new again.
- H. Rooms: a room entered again moves to the front; a new one goes in at the front, and the last is unloaded when all places are taken.
- H. `evictExteriorCellFromBuffer` 0x48fa00 is the loader thread's, before it loads a wanted ring cell with the list full. It goes from place 9 **upwards** and unloads the first cell that is in the 5x5 table and no longer wanted, so the newest such
  cell. A cell no longer in the table is passed over. Corrects r44_cells §1.1 ("oldest first").
- H. Slot states: 0 none, 2 asked for, 3 being loaded, 4 its 3D made, 1 loaded; back to 2 when the load is broken off. A ring cell no longer wanted when its turn comes goes back to 0.
- H. The ring's order at 0x789ff0, as (column, row) with (2, 2) the centre: 22 12 21 32 23 13 11 31 33, then 02 20 42 24 03 01 10 30 41 43 34 14 04 00 40 44.
- H. A cell that no plugin has is made (empty, water) by 0x4c1730 when the 3x3 reaches it and both grid numbers are within -99998 to 99998 (0x485880).
- H. Unloading (0x4bab00) is also done by the grid rebuilt whole (0x484f60, at 0x485036), the ring's table given up (0x48f0e3) and the reset of all lists (0x48710b).
- App: `WgCellCache.put` (`95_wg_play_spawn.js:567`) leaves a cell already in the list where it is and lets the oldest loaded go. A room gone back to often is dropped before one seen once.

## 5. What unloading does to the things lying in a cell (`Cell::unloadTempRefs` 0x4ddde0)

- H. The temporary list is emptied, and the files are read again next time. A changed reference (record flag bit 1) is kept: it moves to the persistent list and loses its plugin.
- H. **The overflow loot bag.** Kept things are counted: loose items only, not a static, door, activator, container, body part or creature list, nor a deleted one. Things dropped or placed before count too. Up to 2048 (0x800) stay as they are. The next
  one makes the container `LootBag` ("Overflow Loot Bag" in Morrowind.esm, mesh `o\LootBag.NIF`) on its spot, standing on the same ground, and goes into it with its count, condition and the rest.
- H. Once a cell has the bag, **every** changed loose item of its temporary list goes into it at each unload, whatever the count.
- H. Things that already lie in the persistent list (what the player dropped, 0x4dc0a0) are counted but not put in.
- M. So a player who only drops things does not get the bag from those alone; the first plugin item moved past the 2048 makes it.
- App: no overflow bag in Play. The id is only in the list of default objects (`50_wg_editor_record.js:903`).

## 6. Who asks `isLocationMarker` (0x4f1030; a reference asks its base, 0x4eb650)

- H. Slot +0x108. Five callers matter:
  - `addReferenceToSceneGraphAddScriptInstance` 0x486330: a marker gets no 3D. Activators and lights are not asked there.
  - `addToCollisionGrid` 0x488ac0: no collision. Here activators and lights are asked too, so an activator with `EditorMarker.nif` is not solid.
  - the line of sight ray 0x53af90: passed through.
  - `getScale` 0x4f0e60 and `setScale` 0x4f0ea0: a marker's scale is always 1.
  - `createBoundingBox` 0x4eefc0 and the reset of changed references before a load (0x4c6af0; a marker other than an activator is left alone).
- M. So an activator or light marker does get 3D; the mesh's own marker shapes are taken out as it loads (0x4f1400).

## 7. Names

- H. 0x4f0ff0 is `isClone`, as the IDA name says: true for NPCC, CREC and CNTC; for NPC_, CREA and CONT by a flag. It finds nothing by id, so `GUESS_FindLoadedReferenceById` is wrong.
- H. 0x4ca9e0 is `getPositionOfPatchVertex`: the place of one vertex of a land patch, z -2048 without a patch. 0x4ce0e0 is `Land::setDisplayCellBorders`.
- H. 0x4dba10 and 0x4dba60 are the searches of one list by number and by full id; they can pass over deleted references.

## Proposed names (`names.tsv` unchanged)

0x4f0ff0 `BaseObject_isClone`; 0x4dba10 `Cell_searchObjIDForMatch`; 0x4dba60 `Cell_searchFullIDForMatch`; 0x489ec0 `DataHandler_registerLoadedExteriorCell`; 0x48fa00 `DataHandler_evictExteriorCellFromBuffer`; 0x4e29b0 `Cell_scanClearRespawnCorpses`; new: 0x4ddde0 `Cell_unloadTempRefs`, 0x4ddc70 `Cell_getOrCreateLootBag`, 0x489d20 `DataHandler_pushInteriorCellToFront`.

## Recommended changes, ranked

1. H. A plugin's own reference is new, not an edit of a master's with the same number (`world.rs:366-396` `by_low_index` / `in_cell`, called at 2029-2037 and 2165-2175; correct the 0038 tests in `gardenfell-world/tests/wraithguard_cells.rs`). Needs the reader
   to say whether a reference stood before NAM0. A master's number with no match: before NAM0 edits by number, after it only DELE counts. An own temporary reference of a plugin with the master flag is dropped when its number is taken in that cell.
2. H. Low. The cell cache moves a room or a 3x3 cell loaded again to the front (`95_wg_play_spawn.js:567` `WgCellCache.put`).
3. H. Low. A move to a cell no plugin has leaves the reference in its home cell (`world.rs:2251-2262`), in the game's order only.
4. H. Low. Play's overflow loot bag past 2048 loose items in one cell (none today).
5. M. Low. Warn (Verify) when a plugin moves a temporary reference of a master whose place in its list is not its load place: the game shows it twice (`editcore/src/build.rs:864` `master_slot_warnings` has the test).
