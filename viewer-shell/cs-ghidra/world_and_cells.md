# The world: cells, land, water and doors

This file covers how the game holds its world while it runs: cell kinds and flags, which cells are loaded around the
player and how they stream in and out, the references of a loaded cell (their lists, respawn at load, markers), which
cells' scripts run, interior against exterior lighting and fog, the water level, land (how its layers are read, the
mesh and its diagonal, the ground-height query, how land textures blend), and doors (activation, swinging doors, who
opens them, lock values). File formats and the record loaders themselves are in the records topic. Each fact ends with
[status; sources]. Status: settled (read in the program, high confidence), corrected (a later round overturned an
earlier claim; the fact given is the current one), open (not settled: medium or low confidence, inferred, or unread). A
source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means /Morrowind.Original.exe
(unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction Set.exe. Open questions
are gathered in OPEN.md.

## 1. Cells: kinds, flags and the cell list

### 1.1 Size and coordinates
- An exterior cell is 0x2000 (8192) units square. The cell holding a point is (x>>13, y>>13). [settled; r44_cells §1.1]
- All cells ever created live in one list at handler+0xb264 (handler = the game data object at DAT_007c67e0; its +0x0
  slot is the file/plugin handler, the object itself is the cell grid manager). Exterior cells are found by grid x/y
  with `FindExteriorCellByGrid` 0x4baa10, interiors by case-insensitive name with `FindInteriorCellByName` 0x4ba9b0.
  [settled; r44_cells intro, r44_cells §1.1]
- When a grid shift needs an exterior cell that has no record, 0x485880 falls into 0x4c1730, which makes a synthetic
  one when the coordinate is within +-99999. [open (M); r44_cells §1.1]

### 1.2 The cell flags byte (+0x18)
- Bit 0 (0x1) interior, bit 1 (0x2) has water, bit 6 (0x40) has a map colour, bit 7 (0x80) behave like exterior.
  Getters: `IsCellInterior` 0x4e22f0, `GetCellBehaveLikeExteriorBit` 0x4e2320 (flag>>7); 0x403c70 returns the whole
  byte. [settled; r44_cells §3]
- DATA is read as 12 or 24 bytes by the plugin loader (`GUESS_LoadPluginRecordByTag` 0x4bd670). If the flags are below
  0x100, the loader adds 2 (has water) when the cell is exterior (bit 0 clear) or behaves like exterior (0x80). If they
  are 0x100 or more, it ORs 1 (interior) and logs "File '%s' contains corrupt data for cell": a cell with a high flag
  becomes an interior. [settled; r23 §5]
  - App: Verify reports it (`editcore/src/verify.rs` `cell_flags_corrupt`). [App line checked 2026-12-28]

### 1.3 Cell names and regions
- A cell's region pointer is cell+0x90, used only for exteriors and 0x80 cells (0x4e28d0 returns 0 otherwise). RGNN is
  matched by a case-insensitive linear search of the region list (0x4ba610). [settled; r44_cells §3]
- A cell whose NAME equals its own region's id (case-insensitive) is stored with an empty name (0x4e25e0). This is the
  CS writer's "wilderness" idea, except that the game tests against the region id, not the word. [settled; r44_cells §3]

### 1.4 A cell is read in two passes
- At plugin load (0x4bb1d0 -> 0x4bd3b0 -> 0x4bd670) a CELL record is read only up to NAM0: header, region, water,
  ambient, moved-reference records and the persistent references that come before NAM0. The file offset of NAM0 is kept
  per plugin on the cell (the list at cell+0x68, one entry per plugin in load order; -1 = none). When the cell is
  needed its temporary references are read from each plugin in turn (section 3.2). Land and path grid follow the same
  lazy scheme: the record's file offset is kept and the layers are read when the cell is built. [settled; r44_cells intro]

Sources: [r106](archive/r106_replaced_refs_cell_cache_loot_bag.md), [r44_cells](archive/r44_cells.md), [r23](archive/r23.md)

## 2. The loaded grid and cell streaming (game)

### 2.1 The cell manager and its INI keys
- The manager constructor 0x483620 builds the "TES" cell manager (the same pointer as DAT_007c67e0). It reads
  Morrowind.ini [General]:
  - "Exterior Cell Buffer": default 0x19 = 25, minimum forced to 0x10 = 16, into DAT_007c9b48;
  - "Interior Cell Buffer": default 5, minimum 1, into DAT_007c9b10;
  - "ThreadPriority" (string, atoi) into DAT_007c9b30; "ThreadSleepTime" (default -1) at +0xb51c;
  - "DontThreadLoad" (default 0), read at each load (0x484f60, 0x486620): when 1 the loader thread is not resumed.
  [settled; r44_cells §1.1]
- There is no uGridsToLoad key in this exe: the grid size is fixed. [settled; r44_cells §1.1]

### 2.2 The two grids and the caches
- A 3x3 grid at manager+0x04 (slot = {state, cell, land holder}, index row*3+col) holds the cells loaded and drawn
  around the player; its centre is (+0xa0, +0xa4) = grid x, y. A 5x5 grid at +0x28 (slot = {state, cell}) is the ring
  around it: only its outer 16 cells are optional "distance" cells. [settled; r44_cells §1.1]
- Exterior cache: an array at +0xb4 of DAT_007c9b48 pointers (slots 0-8 = the 3x3 cells, the rest = recently left
  cells). Interior cache: +0xb0, DAT_007c9b10 entries. 0x489ec0 puts a loaded cell in the cache. [settled; r44_cells §1.1]
- The exterior cache is newest first (0x489ec0): a 3x3 cell goes in at place 0, a ring cell at place 9, a cell loaded again
  moves up, and what falls off the end is unloaded (0x4bab00). Rooms likewise (0x489d20). So a cell is not unloaded the
  moment it is left. [settled; r106 §4 over r44_cells §1.1, §1.4]
- Eviction (0x48fa00) is the loader thread's, before a wanted ring cell, and only when the cache is full. From place 9 up it
  unloads the first cell still in the 5x5 table that the ring mask does not want: the newest such cell, not the oldest.
  [corrected; r106 §4 over r44_cells §1.1 ("oldest first")]
  - App (Play, 2026-12-24): `WgCellCache` (`95_wg_play_spawn.js`) keeps the two lists with the INI sizes and lets the page's
    record of a cell go as the game unloads it. As of 5.0.11 (r106 §4) newest first: the 3x3 and rooms at the front, a ring
    cell at place 9, and the ring's eviction from place 9 up in the 5x5 (TODO.md "r106's changes").
- Slot states: 0 empty, 1 loaded, 2 queued, 3 being loaded by the thread, 4 finishing (attaching). The thread picks a
  state-2 slot, 3x3 first, then the 5x5 ring. [settled; r106 §4, r44_cells §1.1]

### 2.3 Recentring
- 0x486620 runs every frame from `RunMainFrame` 0x41aaf0. With local = pos - centre*8192 - 4096, nothing happens while
  |local x| < 5120 and |local y| < 5120, that is until the player is 1024 units into the neighbouring cell (a
  hysteresis band past the border). [settled; r44_cells §1.1]
- Past that, the centre moves to floor(pos/8192) and the grid shifts one step per axis (0x4872a0 + 0x4873d0): the three
  trailing slots are detached (0x487210 -> 0x483410) and the three leading slots are loaded synchronously (0x485880),
  with the loading bar (0x48eb70 / 0x5ded20). [settled; r44_cells §1.1]
- `loadExteriorCell` 0x485880 passes over a slot whose state is 1 (a cell that stayed in the 3x3); any other cell, its 3D
  still cached or not, goes through `populateCellSceneNodes` 0x486100, which begins with the look at its dead
  (`scanClearRespawnCorpses` 0x4e29b0). So its dead are looked at each time a cell comes into the 3x3 again. A room
  (0x489050) and the squares put back on leaving one (0x4847a0) go the same way each time. A cached cell with
  nothing cleared keeps its 3D and gets only its actors' mobiles again. [settled; Play 2026-12-28]
- A jump of more than one cell (teleport, console, travel) makes 0x485680 call 0x484f60, which reloads all nine and the
  ring list. [settled; r44_cells §1.1]

### 2.4 The ring mask
- `DAT_007c9c90`, set in 0x486620: when the player is within 2048 units of the centre cell's border (|local| > 0x800)
  bits are set for that side. The 5x5 outer-ring slots map to them: the edge middles to 1/2/4/8, the corners to
  0x10..0x80. The thread loads a ring cell only if its bit is in the mask; a cell not in the mask drops back to state 0.
  So the loaded area is always the 3x3 (one cell each way) plus the outer-ring cells on the side the player is near.
  [settled; r44_cells §1.1]
- The bits: 1 south, 2 north, 4 west, 8 east, 0x10 south-west, 0x20 north-west, 0x40 south-east, 0x80 north-east (the
  last by the pattern). [settled except 0x80 (M); r58_open §29 over r44_cells §1.1, which named the corners only as a group]
- Load order for the ring (`loadCellsInGridRadius` 0x48eb70, table at 0x789ff0, 25 pairs): the centre, the four edge
  neighbours, the four corners of the 3x3, then the outer ring. [open (M); r44_cells §1.1, name r50_play_research §2.4]

### 2.5 The cell loader thread
- Created in 0x483620 with `CreateThread`, start 0x48fc90 (created suspended, then resumed); thread id at
  manager+0xb4fc, handle at +0xb504; on failure "Could not create a thread for loading cells.". A critical-section pair
  (+0xb534, +0xb538) guards a "running" flag (+0xb511). The main thread resumes it after queueing ring cells (0x484f60,
  0x486620), and `processBackgroundCellLoad` 0x48f5f0 waits for it to go idle (Sleep(100) loop) while showing the load
  bar. [settled; r44_cells §1.1, name r50_play_research §2.4]
- Because of the thread, scratch buffers are chosen per thread: 0x4d51b0, 0x4d51e0, 0x4d5220 return base+0x1400 /
  0x1600 / 0x1800 for the loader thread (id at manager+0xb4fc), else base+0 / 0x200 / 0x400. That is why 290 functions
  call 0x4d51b0. [settled; r44_cells §1.1]
- Per queued cell (0x48fc90), in this order:
  1. state 3; the cell's two scene nodes are made (0x4e2330, 0x4e2680);
  2. 0x4dd650 reads the cell's temporary references from every plugin that has the cell (3.2);
  3. 0x4133a0 builds the land: 0x4e2790 makes the land object, 0x4cbdf0 fills the template arrays, 0x4caf40 reads
     VNML/VCLR/VHGT, 0x4cc490 builds the mesh and tiles; 0x4cec60 preloads the land textures;
  4. 0x4f40e0 reads the cell's path grid (PGRD, lazily from the stored file offset: PGRP points, then PGRC connections);
  5. 0x4e29b0, the respawn/expiry pass (3.4);
  6. 3D is attached for the references, three lists in this order: cell+0x40, cell+0x58, cell+0x30, each in two stages
     (0x486330 with stage 1 and 2);
  7. state 4, 0x489ec0 (cache it), state 1. If the cancel flag (+0xb518) is set midway it ends at state 2 (queued
     again) instead.
  [settled (thread order M-H); r44_cells §1.1]
- The synchronous path (0x485880, used for the 3x3 on a shift or teleport) does the same in another order: references
  from the files (0x4dd650), the nodes, land (0x4133a0), 0x4ce0e0, attach references (0x486100), path grid (0x4f40e0),
  cache (0x489ec0). So the parts come as references from file, then land, then path grid, then 3D attach.
  [settled; r44_cells §1.1]
- App (as of r44): the Preview loads by its own radius; the game's loaded area is the 3x3 plus the half-ring above, with
  recentring 1024 units past the border, 25 exterior and 5 interior cells cached, and temporary references per plugin
  in load order. [settled; r44_cells Differences 5]

### 2.6 Entering an interior or any single cell
- `cellChangeToInterior` 0x489050 (change active cell) clears the ring state, tears down the old cell (sounds, the 3D
  of its lists, 0x484d80), reads the new cell's references (0x4dd650), makes its nodes, attaches them (0x486100),
  applies fog and lighting (0x48a2d0), loads its path grid (0x4f40e0), positions the water plane (0x51ba20) and runs the
  object scripts. An interior is looked up in the interior cache (5 entries); the exterior grid is kept as it was.
  [settled; r44_cells §1.1, r47_review (confirmed), name r50_play_research §2.4]
- Screens: an interior change shows the bar with `sLoadingMessage2` and a 1.0 second fade out before and fade in after;
  an exterior grid load shows the bar with `sLoadingMessage3` at 0% then 100%, the background thread doing the work.
  [settled; r50_play_research §2.4]
- `game_cellChange` 0x45cef0 (used by Mark, Recall and the Interventions; moves the player without followers) is one of
  the callers of the 0x80 test (r44_cells listed it as "cell cleanup"). [settled; r67_teleports §1, r44_cells §3]

### 2.7 When a cell leaves
- 0x4bab00 (via 0x4baaf0), if the cell is not deleted: 0x4ddde0, then virtual +0x11c(0) on every reference in +0x40
  and +0x30 (drops their 3D; the reference objects stay), releases the path grid data (0x4f44a0) and drops the two
  scene nodes (0x4e3550, 0x4e2480). Land and references stay in memory, and so do moved-away and persistent data; only
  the cell cache decides when 0x4bab00 runs. [settled; r44_cells §1.4, timing r106 §4]
- 0x4ddde0 (`unloadTempRefs`) empties the temporary list; the files are read again next time. A changed reference is kept in
  the persistent list, without its plugin. [settled; r106 §5]
- Overflow loot bag: past 2048 (0x800) kept loose items in the cell, the next changed one makes the container `LootBag` on its
  spot and goes into it; once there is a bag, every changed loose item of the temporary list goes in at each unload.
  [settled; r106 §5]
  - App (5.0.11): `WgLootBag` (`95_wg_play_spawn.js`) as `WgCellCache` lets a cell go; changed means moved by a script or the
    physics (TODO.md "r106's changes").

Sources: [r44_cells](archive/r44_cells.md), [r58_open](archive/r58_open.md), [r50_play_research](archive/r50_play_research.md), [r47_review](archive/r47_review.md), [r67_teleports](archive/r67_teleports.md)

## 3. References in a loaded cell

### 3.1 The three lists
- A cell keeps three reference lists: +0x30 persistent actors, +0x40 persistent others, +0x58 the temporary ones read
  lazily. 0x4de070 counts all three (the loading bar's total). [settled; r44_cells §1.3]
- Persistent references (read at plugin load, before NAM0) go to +0x30 when their base type is NPC_, CREA, NPCC or CREC,
  else to +0x40 (0x4de380 tail and 0x4dc0a0). [settled for 0x4dc0a0; r106 §2, r44_cells §1.3]

### 3.2 Temporary references, read lazily (0x4dd650, 0x4dd6a0)
- 0x4dd650 walks cell+0x68 (one entry per plugin, load order) and calls 0x4dd6a0 for each entry with a stored NAM0
  offset (-1 = none, skipped). 0x4dd6a0 reopens the plugin file (0x4b3f10 / 0x4b4510), seeks to the CELL record and then
  to the NAM0 offset, and sets DAT_007ce054 = 1 while it reads: NAM0 (count), then FRMR blocks. New references go to
  +0x58 (the DAT_007ce054 branch of 0x4de380); references found in an earlier plugin's list are reused.
  [settled; r44_cells §1.3]
- Persistence in a plugin is positional: references before the cell's NAM0 are its persistent list, read when the
  plugin loads; the cell loader (0x4dcbb0, case 0x304d414e = NAM0) stops at NAM0 and keeps its offset; later references
  are read on demand. No per-reference persistence flag is read. [settled; r44_cells §1.2 (the NAM0 stop, H) over r23 §5 (M-L, cell loader tail not read)]
  - App (as of r23): NPC_ and CREA are placed persistent (`places.rs`); agrees.
- 0x4dd6a0 skips an own reference whose full id is in the +0x54 list (it was moved away); the bits of a moved record are in
  records_and_files.md 7.2. [settled; r106 §2 over r44_cells Limits]

### 3.3 Finding a reference a later plugin replaces
- The game finds a replaced reference only among the three lists of the cell being loaded. A plugin's own number (top byte
  zero) does not take a master's reference over; see records_and_files.md 6.6. [corrected; r106 §1 over r44_cells Differences 3]
  - App (5.0.11, Gardenfell patch 0047): `gardenfell-world` world.rs `in_cell` follows r106 §1's two readers (before NAM0: an own
    reference new, a master's edited by full id or the low 24 bits; after NAM0: a low-24 hit kept as it stands, only a DELE
    counting, an own reference looked up so only under the master flag). A move to a grid no plugin's CELL states leaves the
    reference in its home cell (`unmove_to_missing_cells`, r106 §2). Counts `refs_low_kept`, `refs_move_no_cell`.
  - App (as of r44): the Preview (ordercore refs) resolves by plugin id across the whole world and treats those as
    different references; rare, shows only with number collisions.
- A moved reference whose destination cell is missing: the game drops the move and logs it, and the reference stays in
  its FRMR cell. [settled; r44_cells Differences 6]
  - App (as of r44): the Preview counts `refsMoveDropped` (commands.rs); whether it leaves the reference home was not
    checked.
- Reference scale is clamped to 0.5-2.0 with 2 decimals in both programs; ZNAM (disabled) is read by both, its presence
  being the signal. [settled; r44_cells Differences 8, 9]
- UNAM ("blocked") is ignored by the game's loader; MNAM sets flag 0x2000 (the IDA database names it EmptyInventory).
  UNAM is Construction Set only. [settled; r44_cells Differences 2 (Static, 2026-12-20)]

### 3.4 Respawn and expiry when a cell loads (0x4e29b0)
- `scanClearRespawnCorpses` 0x4e29b0 runs as a cell's 3D is made (0x486112, 0x48ff18), not while a game is saved or
  loaded (handler+0xb375, set by saveGame, loadGameIngame and loadGameMainMenu). So the respawn delay is applied when the
  cell loads, not while it stays loaded. [settled; r65_leveled_spawns §3, r44_cells §1.3]
- It computes now = DaysPassed*24 + GameHour (globals through DAT_007c67dc +0xb8 / +0xa8) and asks `checkCorpseDecay`
  0x4e28f0 for each actor in +0x30: 1 = delete the dead actor (3D off, deleted flag), 2 = respawn it (3D off, 0x529af0),
  0 = keep. [settled; r44_cells §1.3, r58_open §13, r65_leveled_spawns §4]
- `checkCorpseDecay` 0x4e28f0: the actor is dead, its record is not persistent (flag bit 10, 0x400), and strictly more
  hours have passed since its stamp (+0xf4, written by `onDeath` 0x523c97) than `fCorpseRespawnDelay` when it has the
  Respawn flag (giving 2), else `fCorpseClearDelay` (giving 1). Result 2 is `resurrect`: vitals full, inventory made
  again from the record, back to its start spot. For a leveled spawn both results delete it. The exe's own fallback for
  both delays is 6 hours; the masters set 72. [corrected; r58_open §13, r65_leveled_spawns §4 over r44_cells Limits (0x4e28f0 unread)]
- For leveled creature (LEVC) references in +0x40 and +0x58: a spawn whose body is past its time is deleted and the link
  cleared, and a list with no spawn has its link cleared too; the 3D is made next, so both are rolled again. A living
  spawn is kept. [settled; r65_leveled_spawns §3 over r44_cells §1.3 (M)] Of the moved references only a respawning dead
  actor is handled; one due to be cleared is left. [settled; r106 §3 over r44_cells §1.3 (M)]
- App (as of r44): the Preview shows the as-written state, not the respawned one. [settled; r44_cells Differences 7]

### 3.5 Location and editor markers
- `isLocationMarker` 0x4f1030, a vtable slot of the object classes asked before their 3D is made: the statics
  DoorMarker, TravelMarker, NorthMarker, TempleMarker, DivineMarker; the door PrisonMarker; an activator whose mesh is
  exactly `EditorMarker.nif`; a light with no mesh. [settled; r65_leveled_spawns §6]
- A marker gets no 3D (0x486330, which does not ask for activators and lights), no collision (0x488ac0, which asks for all), is
  passed by the line of sight ray (0x53af90), and its scale is always 1 (0x4f0e60, 0x4f0ea0). [settled; r106 §6]
- Inside any mesh, shapes named "Tri EditorMarker..." are removed as it loads (`game_removeEditorMarkers` 0x4f1400).
  [settled; r65_leveled_spawns §6]
  - App (as of r65): hides every mesh named like a marker, which covers all of these.

Sources: [r44_cells](archive/r44_cells.md), [r23](archive/r23.md), [r58_open](archive/r58_open.md), [r65_leveled_spawns](archive/r65_leveled_spawns.md)

## 4. Which references' scripts run (`executeReferenceScripts` 0x48ac30)
- The player's script first, then every reference of the loaded cells: the current room indoors, or the 3x3 cells
  round the grid's centre outdoors. Only references with a model in the scene, or disabled ones. Swinging doors turn in
  the same pass. [settled; r67_teleports §4]
- A cell that is left keeps its references and their script variables; their scripts stop, and go on when the cell is
  loaded again. [settled for the stop, open (M) for the rest; r67_teleports §4]
- Looping sounds are stopped at a change of cell (0x48c720 with its loops-only switch); a script starts its own again.
  [settled; r67_teleports §4] Only a change to another room (0x489050) and any arrival outside through a door, a teleport
  or travel (`cellChangeToExterior` 0x4897e0) do that, however near; a walk into the next square does not. The player's own
  sounds stay. A cell that leaves the 3x3 or a room left (0x483410, 0x489050, 0x484d80) stops every sound of its
  references and actors, cached or not. [settled; Play 2026-12-28]
- An NPC or creature that walks over a border outdoors changes cell in the same frame: `MACT::updateScenegraph` 0x523da0
  compares its position's square with the one it had, and `attachSceneNodeToCell` 0x55ff20 takes it out of its cell's list
  and puts it in the other's (`Cell::addReference` 0x4dc0a0), persistent or not, marked as a moved reference. Into a cell
  not in memory, it loses its 3D. [settled; Play 2026-12-28]
  - App (2026-12-24): the scripts run only for the scene's cells (`73_wg_scripts.js` `scriptCells`, `runsNow`), and a
    reference is counted in the cell it is in now (`cellNow`: Position and PositionCell as 10.4 of script_runtime.md, an NPC
    or creature outdoors by its square). The loops stop on a jump or a change that keeps no loaded cell (`cellsChanged`).

Sources: [r67_teleports](archive/r67_teleports.md)

## 5. Interior, exterior and "behave like exterior"
- 21 callers test the 0x80 bit, among them the weather entry (`EnterCellSetCurrentWeather` 0x4415e0), wind (0x4420e0),
  weather and precipitation per frame (0x440c80, 0x4100d0), the underwater fog amount (0x444250), fog and light setup
  (0x48a2d0), the near-water ambient sound (0x48a560), head tracking (0x46f910), the actor animation set (0x53fba0), NPC
  light choice (0x524e40), 0x45cef0 and the starting cell (0x41a070). So a flagged interior gets sky, weather, sun and
  region exactly as an exterior does. [settled; r44_cells §3]
- Light and fog (`GUESS_SetFogDepth` 0x48a2d0) for a plain interior (bit 0 set, 0x80 clear):
  - a fixed light direction, a rotation of -pi/4 on two axes (constant 0xbf490fdb);
  - directional colour from +0x20 (0x4e20f0); ambient from +0x1c (0x4e2030) plus the player's light bonus
    (`GUESS_GetPlayerLightBonus`); fog colour from +0x24 (0x4e21c0);
  - fog depth (0x4e2280): the density float itself when the camera is not underwater (world +0x58, byte +0x199 = 0),
    else density times the underwater factor (0x444250); clamped at 0.
  [settled; r44_cells §3]
- For an exterior or a 0x80 interior the colour getters return ambient 0 / sun 1 / fog 0 and fog depth 1.0, and the
  weather system's values are used. [settled; r44_cells §3]

Sources: [r44_cells](archive/r44_cells.md)

## 6. Water level
- A cell shows water only when flag bit 1 is set (0x51ba20 tests it). The plane is placed at x = grid x*8192 + 4096,
  y likewise. [settled; r44_cells §3]
- Height: for a plain interior, cell+0x90 (a float: WHGT, or INTV converted); the loader reads both and the last
  subrecord wins. For exteriors and 0x80 cells the height is 0.0 whatever INTV/WHGT say, and they always carry the water
  bit (1.2). [settled; r44_cells §3, r44_cells Differences 4]
- When a cell that was not behave-like-exterior is given interior+0x80 flags, its water height is reset to 0.
  [settled; r44_cells §1.2]
- App (as of r44): the Preview tracks 0x80 (`quasi`), but `settle_water` reads INTV/WHGT for interiors without
  excluding 0x80 cells and prefers WHGT over INTV. [settled; r44_cells Differences 4]

Sources: [r44_cells](archive/r44_cells.md)

## 7. Land

### 7.1 How a cell's land is built
- At cell load the land object is made (0x4e2790), its arrays are filled from the templates (0x4cbdf0: normals
  (0,0,1), colours white, heights -2048), then `LoadLandCellLayers` 0x4caf40 replaces VHGT, VNML and VCLR from the
  record, each only when its bit is set in the record's DATA. [settled; r23 §6, r44_cells §1.1]
- The plugin-load reader of LAND at 0x4cac10 has no Ghidra function; it was read by disassembling its 816 bytes by
  hand. [settled; r44_cells Limits]
- Heights read but no normals: the game logs the warning at 0x7a7794 ("Land for cell (%i, %i) in file '%s' does not
  contain Normal data.") and nothing recomputes the normals, so the ground is lit with straight-up normals (flat shading)
  whatever the slope. [settled; r23 §6]
  - App (as of r23): `cellviewer/commands.rs` used the triangle's own normal where VNML is absent, and
    `18_cellpreview.js` fell back to (0,0,1) only when the whole land had none: differs for a partial record.
- No joining across cell edges: the mesh builder (0x4cc490) takes only its own cell's 16 chunk arrays, filled by
  0x4caf40; no neighbour access was seen. [open (M-H); r23 §5]
- LAND DATA bits: 1 = heights and normals (VNML, VHGT, WNAM), 2 = colours (VCLR), 4 = textures (VTEX). Bit 8 means
  "arrays built" (set by the CS's 0x5108c0 after the build; vanilla DATA values such as 9 and 13 show it). [corrected; r23 §5 over r13 §2, which read bit 8 as "no data"]

### 7.2 The mesh and its diagonal
- A cell is 64x64 quads of 128 units (65x65 vertices). It is drawn as 4x4 blocks of 4x4 patches, counted from the
  south-west, east first (`initDefaultGeometry` 0x4ca3c0, `findPatch` 0x4cc750): 256 patches of 512 units, each its own
  mesh (`LandscapeData::createGeom` 0x412bf0) of 25 vertices 128 units apart, vertex = row x 5 + column (column 0 west,
  row 0 south, row 4 north). [corrected; r56_land_blend §2 over r13 §3, which read one index buffer per 17x17-vertex chunk of 16x16 quads (game 0x4ca3c0 into 0x7caf28, CS 0x50e1c0 into 0x6d3164)]
- The cut alternates by quad parity, in both programs (the same code; game 0x4ca3c0, CS 0x50e1c0). For quad column c and
  row r (x east, y north):
  - c and r both even or both odd: triangles (c+1,r+1),(c,r+1),(c,r) and (c,r),(c+1,r),(c+1,r+1); the cut runs south-west
    to north-east, (c,r) to (c+1,r+1);
  - otherwise: triangles (c,r+1),(c,r),(c+1,r) and (c+1,r),(c+1,r+1),(c,r+1); the cut runs south-east to north-west,
    (c+1,r) to (c,r+1).
  Blocks and patches have an even number of quads, so one checkerboard runs unbroken across patches, blocks and cells
  (64 is even): the parity of (c+r) is the same for local and global quad indices. [settled; r13 §3, r21 §1, r56_land_blend §2]
- App (as of r21): the shared land code follows the checkerboard; the Gardenfell groundcover sampler kept one fixed cut,
  (x+1,y) to (x,y+1), right only on odd quads. (r13 had found one fixed cut in all four places: physcore, 18_cellpreview,
  17_cell, luarun.) [settled; r21 §1, r13 §3]
- UVs run 0 to 1 over a patch, east and north: one tile a patch, each patch starting a tile; both textures share them.
  Wrap both ways; linear filtering with the nearest mip (filter mode 5; tables filled at 0x6ba840, 0x6b90e0).
  [settled; r56_land_blend §2]

### 7.3 Ground height
- Game: the world query 0x48e410 (this = the cell grid, pos[x,y], out; 27 callers, placement, actors and others) rounds
  x, y, finds the cell (>>13), then land object -> 0x4cd060 -> 0x4cc750 (locate the triangle) -> 0x4cd0a0 (plane
  interpolation). It is not a raycast of the render mesh but a direct query of the stored 65x65 heights (0x4ca9e0 reads a
  vertex height, -2048 when there is no data). [settled; r21 §1 over r13 §3 (the game's query not traced then)]
- 0x4cc750 checks the point against the cell origin (grid*8192), finds the block, the 128-unit quad (c, r) and the local
  (fx, fy) in 0..128:
  - even (c+r): if fx <= fy use the upper triangle with (c,r+1), else (c+1,r);
  - odd (c+r): if fx+fy <= 128 use the triangle with (c,r), else (c+1,r+1).
  Height = v0 + dx/128*(v1-v0) + dy/128*(v2-v0) (planar). Outside the cell or with no land it returns 0 and out = 0.0.
  [settled; r21 §1]
- CS: the ground-height query (0x511a20 / 0x513ba0) picks the triangle the same way (parity, then x <= y or x + y <=
  128), and the normal recompute (0x512850) walks the same index buffer. [settled; r13 §3]
- The game's walkable-slope limit and step height used with this query are in the player topic (r50_ui §6).

### 7.4 What the CS writes for land
- `SaveLandRecord` writes by the land flags: bit 1 = VNML, VHGT, WNAM (normals renormalised, heights 8 per step, clamped
  at 127), bit 2 = VCLR, bit 4 = VTEX; the raw flags dword is written as DATA. [settled; r23 §5]
- First brush stroke: the height, texture-style and slope brushes (0x5158a0, 0x516000, 0x517650) call
  `Land_refreshGeometry` 0x5110d0, which, with no arrays yet, builds them from the templates
  (`BuildLandArraysFromTemplates`: height -2048, normals up, colours white, no texture) and ORs land flag 1; the
  vertex-colour brush (0x518840) ORs 2; none of them sets 4. So a first height stroke gives DATA = 9, no VCLR, no VTEX.
  [settled; r23 §5, r69_open_rows §9] 0x5158a0 is the drag brush, 0x516000 the flatten brush (it takes a target height).
  [corrected; r69_open_rows §9 over r25 R25-7 (0x516000 the height brush)]
  - App (as of r23): `flat_land` (places.rs) sets heights+normals+textures (writes VTEX with the chosen index) and a
    zero VCLR unflagged; it differs from the CS's first stroke in writing VTEX.

### 7.5 How land textures meet (blending)
- Each patch has its own texture and at most one neighbour's laid over it, and looks only north, west and north-west. The
  neighbour is full on the shared edge, half one vertex row (128 units) in, gone at the second (256 units). So a border
  between two textures is blended wholly on its south or east side; nothing fades the other way. [settled; r56_land_blend §1]
- Drawing: `LandTexture::getOrCreateTexturingProperty` 0x4c9d50 puts the patch's own texture in map 0 and the other in
  map 6, the first decal. The renderer (`setCTPipelineState` 0x6b41b0, tables from 0x6b90e0) draws a decal as a second
  pass over the first: colour = texture x vertex colour, alpha = texture alpha x vertex alpha, source alpha over one minus
  source alpha. [settled; r56_land_blend §3]
- So vertex alpha is the neighbour's share: 0xff all neighbour, 0 all own, straight across each triangle. A neighbour
  texture with its own alpha channel is weakened by it; the patch's own is not. Alpha is the fourth byte of the vertex
  colour (`modifyAlphaByte` 0x6ed070). The terrain has no alpha property, so the first pass stays opaque.
  [settled; r56_land_blend §3]
- Which neighbour (`Land::updateGeomMultiTexturing` 0x4cd460): with O the patch's own texture and N, W, D those to the
  north, west and north-west, compared as land texture records, not files: N if it differs from O; else W if it differs;
  else D if it differs; else none. An index of -1 is "none", draws as `_land_default.tga`, and takes part like any other
  texture. [settled; r56_land_blend §4]
- Alphas by vertex (patch vertex = row x 5 + column), 0 where not named (f = 0xff, h = 0x7f). The corner column replaces
  the first columns' value for its four vertices: [settled; r56_land_blend §4]

| Case | North edge (20-24) | Row below (15-19) | West edge (0, 5, 10) | Next column (1, 6, 11) | NW corner: 20, 21, 15, 16 |
|---|---|---|---|---|---|
| N used, W is O or a third texture | f | h | 0 | 0 | D is N: f, f, h, h; else 0, h, 0, 0 |
| W used (N is O) | 0 | 0 | f | h | D is W: f, h, f, h; else 0, 0, h, 0 |
| N and W the same, not O | f | h | f | h | D the same: f, f, f, h; D is O: 0, h, h, h; D a third: h, h, h, h |
| Only D differs | 0 | 0 | 0 | 0 | f, h, h, 0 |
| N, W and D all "none", O is not | f | h | f | h | f, f, f, **f** |

- Where N, W and O are three different textures, W is not drawn at all: the patch meets its western neighbour in a hard
  edge. The last row is a branch of its own; only vertex 16 differs from the general rule. With nothing to blend, a
  patch whose own texture is "none" keeps the default property it was first given (`updatePatchTextures` 0x4cc490).
  The table was checked by stepping both programs' instructions through all 625 combinations of "none" and four
  textures; it holds for each and the two programs agree on all. [settled; r56_land_blend §4]
- Across cells: the edge tests are block and patch both 12 or more (the cell's top row) and both multiples of 4 (its
  west column); only there is the cell to the north or west asked, and D is looked up in the cell it really lies in.
  `updatePatchTextures` 0x4cc490 first builds each cell alone (other cells count as "none"); then
  `rebuildLandscapeMeshesForGrid` 0x48e150 hands every loaded cell its eight neighbours and
  `GUESS_updateBorderMultiTexturing` 0x4cbf10 redoes the top row and west column. [settled; r56_land_blend §5]
- That second pass skips a patch whose neighbours there are all "none". This changes nothing except at the cell's
  north-west patch, which asks about N and D only: with both "none" it keeps a west neighbour of "none" even when W has a
  texture. [settled; r56_land_blend §5]
- A cell with no LAND record counts as "none" everywhere, and so does one not loaded: the outer edge of the loaded 3x3
  fades into the default texture on its north and west sides. A LAND whose DATA lacks bit 4 ("uses textures") is not
  blended at all and draws the default texture; its neighbours see it as "none". [settled; r56_land_blend §5]
- The CS's `update_texture_blend_for_tile` 0x519a70 is the same function: the same choice, alphas, special cases, edge
  tests and default texture, and its triangle and UV tables (0x50e1c0) are the game's. It splits a block into patches
  only when one is first needed. [settled; r56_land_blend §6] When it redoes the neighbours while painting was not
  traced. [open (M); r56_land_blend §6]
- Which LTEX a VTEX index means: the game matches only the LTEX records of the plugin that wrote the LAND (the INTV
  field is reset after each file); otherwise it draws the default texture and logs "unable to load texture idx". Details
  are in the records topic. [settled; r44_cells Differences 1]
  - App (as of r44): `ltex_for` (gardenfell-world world.rs) fell back down the load order to an earlier plugin's LTEX
    with the same index, so the Preview showed a master's texture where the game shows `_land_default`. Whether real
    mods omit LTEX (the CS normally writes them) was not checked.
- OpenMW 0.52.0, from its source (`components/esmterrain` storage.cpp, gridsampling.hpp; `components/terrain`
  material.cpp, chunkmanager.cpp): each texture of a chunk has a map of the texture squares plus one extra column west
  and one row north (17x17 for a cell); each square is 2x2 texels, read with linear filtering, clamped, the map shifted a
  quarter square. A point's share of its west neighbour falls from 1 at the west edge to 0 at 256 units, its share of
  the north neighbour rises from 0 at 256 units to 1 at the north edge, and the corner is the product: up to four
  textures at once. Layers are added at their shares (the first replacing what was there); the shares sum to one, so
  order does not show; textures with the same file share a layer. No land and an index with no record are the default
  texture; one tile a square. Against the game: the same side, width and direction on a straight border; it differs
  where W is a third texture (OpenMW fades, the game cuts), at corners (a smooth product against the triangles) and in
  the north-west special cases. [settled; r56_land_blend §7]
- App (as of r56): Wraithguard used to draw one 18x18 map per texture with texel centres mid-square (`06_gl.js`, from
  gardenfell-world `coverage.rs`), each side of a border fading over 256 units toward a half at the line, layers laid
  over one another: neither the game's look nor OpenMW's. Now the Preview's "Land blending" option draws either
  (`06_wg_landblend.js`, read by the ground shader in `06_gl.js`). Not carried over: the neighbour weakened by its own
  texture's alpha, and a LAND without bit 4 (its squares fade like any others). Wraithguard places no grass; it draws
  the grass plugins present, tinted by the ground as the chosen style does. [settled; r56_land_blend §8]

Sources: [r13](archive/r13.md), [r21](archive/r21.md), [r23](archive/r23.md), [r44_cells](archive/r44_cells.md), [r56_land_blend](archive/r56_land_blend.md), [r25](archive/r25.md),
[r69_open_rows](archive/r69_open_rows.md)

## 8. Doors

### 8.1 Activating a door (`Reference::activate` 0x4e9610)
- Nothing happens for a dead, dying or paralysed activator. Activating anything ends Invisibility. [settled; r52_misc §9]
- A door, in this order:
  1. Locked, a key is named and the activator has it: it is unlocked, and the player sees "<key name> " + `sKeyUsed`.
     The key does nothing for an unlocked door.
  2. Still locked: the sound "LockedDoor", no message, stop.
  3. Trapped: if the key was just used the trap is removed with the sound "Disarm Trap" and the door goes on; else the
     trap fires on the activator, is removed, plays "Open Lock Fail" (not "Disarm Trap Fail"), and the door does not
     open this time.
  4. A load door: plays the door record's open sound (at the player), then moves the player, with companions, to the
     destination. A non-player activator is moved too (`cellChangeNonPlayerMobile`); OpenMW's "NPCs cannot use load
     doors" is not what this function does.
  5. A swinging door: the open sound when it starts opening from closed or turns back, the close sound when it starts
     closing; the other sound is stopped first.
  [settled; r52_misc §9 (read in the exe, R53)]
- The AI never sends an NPC through a load door by itself: walking into one is only a wall (0x550df0), and no AI function asks for a
  destination (0x4e5340). An Activate package (0x5364cd) or a script's Activate with an actor does take it through. [settled; r77_open_rows §5]
  App (5.0.11): the Activate package, `95_wg_play.js` `npcThroughDoor` with `npcBlocked`: the NPC's own key, the LockedDoor sound at the door, the trap first [r114 §5]; a script's Activate with an actor is not in yet (TODO.md "r77's changes").
- A werewolf player opens doors; other things answer `sWerewolfRefusal`. It comes after a random growl, for
  containers, items, books, creatures and activators (0x4e9610). [settled; r52_misc §9, r75_play_plan_and_open_rows §6]

### 8.2 A swinging door's turn (`updateDoorMovement` 0x4e7210)
- Called from `executeReferenceScripts` 0x48ac30; does nothing in menu mode. [settled; r52_misc §14]
- Activation flags: 0x100 opening, 0x200 closing. Opening turns the z angle toward the placed angle + 90 degrees,
  closing back to the placed angle, both at 90 degrees a second (frame time x pi/2), each stopping within 0.01 rad.
  [settled; r52_misc §14]
- When activated: a closing door, or one at rest at the placed angle, starts opening with the open sound; an opening
  door, or one at rest open, starts closing with the close sound. The other sound is stopped first. [settled; r52_misc §14]
- Flags 0x400 and 0x800 hold the turn for a frame and put 0x100 or 0x200 back. [settled; r52_misc §14]
- Someone colliding with a moving door jams it (`VsMovingActivators` 0x551af0): an opening door when the one hit is on
  the side its leaf opens to, a closing door when on the other side. It goes back by one frame's turn, its sounds stop,
  and the next frame it tries again the same way, so it waits for them. [settled; r67_teleports §3] This collision is what
  sets 0x400 (jammed opening) and 0x800 (jammed closing) and takes 0x100 or 0x200 off. The side is that of the plane of
  the leaf as it stands now, through the hinge (`collideVsReferenceBBox` 0x551df0). [settled; Play 2026-12-28]
- An actor other than the player that touches an opening (or jammed opening) door from the side it opens to turns at once
  and runs (movement flags 0x201) for half a second (+0xc4 = 0.5, set again at each touch): straight away from the shut
  leaf, square to it, whatever the leaf's angle now. It is any actor, wandering or not (0x551030-0x55111d). A closing
  door only jams: nobody steps aside. A wander keeps running while the timer lasts (0x533f10). [settled; Play 2026-12-28]
- The body that touches is the actor's collision box, `MACT::setupCollision` 0x52b9d0: its skeleton's "Bounding Box"
  extents (animation_and_nif 13), the race's weight and height taken out again, so every NPC has the same.
  [settled; Play 2026-12-28] For base_anim about 29 half wide and 133 tall. [open (M, OpenMW's default actor size); Play 2026-12-28]

### 8.3 Actors opening doors by walking into them (`WalkingVsActivator` 0x550df0)
- Walking into a door that is not a load door activates it through `Reference::activate` 0x4e9610, so a scripted one gets
  OnActivate and moves only by its script. Who: an NPC, a creature with the Biped flag (0x1) or the Weapon and Shield flag
  (0x4), when in a fight (bit 16), in AI mode 5 or 6, in a lasting state (+0xc0 not 0: after a fight), or with a package
  not done that is no wander and either follows or has set its "walks a path" byte (+4; a Travel sets it for a straight
  walk too). [settled; Play 2026-12-28]
- A door with a lock record is opened only when it is locked and they carry its key; an unlocked one with such a record
  they leave. The activation takes the lock off for good and, the key just used, the trap too ("Disarm Trap"), without it
  going off. Only an NPC's key counts there: a creature with the key only rattles the door ("LockedDoor").
  [settled; Play 2026-12-28]
- One already opening (or jammed opening) is left. An open one is shut, and one closing is opened again, so an actor still
  against it turns it back at the next touch. On the side the door opens to, the one who opened it steps back (flags
  0x102). There is no wait: it walks on, and the opening leaf then sends it aside (8.2). [settled; Play 2026-12-28] How
  long it steps back is not read. [open (M); Play 2026-12-28]
- App: Play's walker stands while the leaf turns, and an open door it shuts closes fully (`95_wg_play.js` `npcDoor`).

### 8.4 Lock values (plugins)
- FLTV <= 0 means unlocked, with the level as the absolute value; > 0 locked. A KNAM key that is found locks the door
  whatever the level (plugins, not saves). [settled; r44_cells Differences 10]
  - App (as of r44): the Preview does not read FLTV for drawing (rawrec.rs); Full Help (`46_wg_tfh.js`) follows the
    whole rule, reading 0x7fffffff as level 0 (done 2026-12-20).

Sources: [r75_play_plan_and_open_rows](archive/r75_play_plan_and_open_rows.md), [r52_misc](archive/r52_misc.md), [r67_teleports](archive/r67_teleports.md), [r44_cells](archive/r44_cells.md)
