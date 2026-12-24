# R65: leveled spawns, corpses, and what the game never draws

Read in `/CS-Ghidra/Morrowind.Original.exe`, 2026-12-23. H: read in the code; M: worked out from it. App: `95_wg_play_spawn.js`.

## 1. The placed list (H)

- `LeveledCreature::spawnLeveledReference` 0x4cfa90 stands in the class's vtable (0x749a94) where other classes load their
  model, so it runs when the reference's 3D would be made. The reference gets an empty node named after the list. **No
  marker mesh is ever loaded.**
- It has a spawn already (`getLeveledBaseReference` 0x4e7ee0, attachment LeveledData): nothing more happens. Else `pickFrom`.
- Picked: a new reference at the placed one's position and rotation, with its scale, in its cell, with its script. The two
  are linked both ways (`resolveLeveledSource` 0x4e7f30) and marked modified, so a save keeps them.
- `addReferenceToSceneGraph...` 0x486330 skips deleted references, and disabled ones of every type but lights and activators
  (those get their 3D, and stay hidden: M). So a disabled list does not spawn until it is enabled.

## 2. The pick (H): creatures 0x4cf870, items 0x4d0bd0

- An empty list gives nothing. Chance None: nothing when rand % 100 is below it.
- The level is the player's. The list is walked **in its order and the walk ends at the first entry over that level**. Each
  higher level met starts the choice again from that entry, unless "calculate from all levels" is set (LEVC flag 1, LEVI
  flag 2). One of the entries since is taken, rand % their number. Entries of level 0 alone give nothing.
- A list picked is rolled in turn, with its own Chance None. A list is not kept from holding itself.
- Items: `resolveLeveledLists` 0x49a190 runs as an NPC, creature or container gets its own copy of its record (an actor: when
  it is made; a container: when first opened), when a container's menu closes, and in `resurrect`. One roll for the whole
  count, or one each (LEVI flag 1). A restocking (negative) count stays negative.
- **A leveled item placed in the world is never rolled**: the item pick is called by inventories only, and the list has no
  mesh. It shows nothing (M).

## 3. When it is rolled again (H)

- `scanClearRespawnCorpses` 0x4e29b0 runs as a cell's 3D is made (0x486112, 0x48ff18), not while a game is saved or loaded
  (data handler +0xb375: set by saveGame, loadGameIngame, loadGameMainMenu).
- For each list of the cell: a spawn whose body is past its time is deleted and the link cleared; **a list with no spawn has
  its link cleared too**. The 3D is made next, so both are rolled again. A living spawn is kept for good.
- `resolveLeveledSource` with a new source frees the old spawn: destroyed when it is dead or within 8192 units of the list,
  else only marked deleted. While saving or loading it is only marked. That is what the distance and the flag are for.
- `expireCorpse` 0x4ebcf0 (a body cleared out of the loaded cells, or Dispose of Corpse) clears the link in the first case;
  Dispose of Corpse only deletes the body, whose time runs on: the scan frees the list once it is up (M).

## 4. Corpses (H)

- `checkCorpseDecay` 0x4e28f0: dead, its record not persistent (flag bit 10), and strictly more hours than the delay since
  its stamp: `fCorpseRespawnDelay` with the Respawn flag (2), else `fCorpseClearDelay` (1). Now = DaysPassed x 24 + GameHour.
- The stamp (+0xf4, a 16-bit whole number the import calls lastBarterHoursPassed) is written by `onDeath` 0x523c97.
- 1 deletes the body; 2 `resurrect`: vitals full, inventory made again from the record (lists rolled), back to the start spot.
  For a spawn 1 and 2 both delete it.
- The exe's own fallback for both delays is 6 hours; the masters set 72. It counts game time and is looked at only as the
  cell comes in.

- **Dispose of Corpse** (`ui_showContentsMenu`, button 0x5b7b60): offered for a dead actor, not for a container, a companion
  or a pickpocketed one. It takes everything first (the same routine as Take All), whatever follows. Then the body is
  deleted, unless its record is persistent: `sDisposeCorpseFail` shows and the emptied body stays. One that respawns still
  lives again when its time is up (M: the scan reads the same stamp).
- The Respawn flag is bit 0x4 of an NPC's FLAG and 0x2 of a creature's or container's.

## 5. Containers (H)

- `advanceDay` 0x40ff50: at a month's turn `MonthsToRespawn` drops by one; at exactly 0 `respawnContainers` 0x4c3b00 runs and
  it becomes `iMonthsToRespawn` (4). The program creates the global as 1 (r18), so **the first turn of a month fills them**.

## 6. Markers (H for the test, M for its caller)

- `isLocationMarker` 0x4f1030: the statics DoorMarker, TravelMarker, NorthMarker, TempleMarker, DivineMarker; the door
  PrisonMarker; an activator whose mesh is exactly `EditorMarker.nif`; a light with no mesh. It is a vtable slot of the
  object classes, asked before their 3D is made.
- Inside any mesh, shapes named "Tri EditorMarker..." are taken out as it is loaded (`game_removeEditorMarkers` 0x4f1400).
- App: hides every mesh named like a marker, which covers all of these.

## 7. ZNAM

`loadReference` 0x4de380 sets the disabled flag for ZNAM in any file it reads; it does not ask whether that is a save (H).
