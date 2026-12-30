# r116: the unread leftovers of r106 and r112 to r115 (game, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run in the game or in Play.

Program: `/CS-Ghidra/Morrowind.Original.exe` (unpatched). "Seen" is from the three saves in `D:\Morrowind\Saves` (49 spells in force), written by the user's own, patched game: they back the layout, not the unpatched rules.

## 1. A spell in force in a save (SPLM: 0x4544e0, 0x4545b0, writer 0x513560, reader 0x513c00)

- H. **+84 is the casting item's id; +124 is another text** (the source's own item name, +0xc4), not "the item's id again". Seen: +124 is empty in 11 of 12 worn enchantments and stray bytes in one. The reader finds the item by +84.
- H. The item's data. No data: place -1, charge -1. A cast-once enchantment or a potion with data: place -1 and its charge. Anything else: its place in the stack and its charge. No item: all 0.
- H. The reader: place -1 and charge -1 gives no data; **place -1 and any other charge makes new data that belongs to no stack**; a place takes that copy's data **and sets its charge to +116**. An item id that is not found drops the spell.
- H. A worn enchantment is ended by its item's data (0x454df0, 0x4554e0). With data no stack has, taking the thing off finds nothing and the effect stays. A worn thing always has data: putting it on makes it (0x495110). Seen: all 12 have place 0, none -1.
- H. +44, the cast time, is the game's clock (0x411000): (year x 365 + the days before the month + the day) x 24 + the hour, not DaysPassed. Seen: 3746002.75 with year 427, month 7, day 16, 10:58. 0 means not begun: it is set anew. After the cast nothing in the spell's own update reads it.
- H. +36, the cast chance, is an override for the roll at the cast, 0 as a rule. Seen: 0 in all 49.
- H. TNAM is the reference the spell was aimed at (0x513c00 sets it back), written only when there is one. Seen: none in 49. A name not found drops the spell.
- H. VNAM is the number of the head the actor had before Vampirism (the last two digits of its head part's id, 0x464280), used to put the head back.
- H. The kind: 1 for anything from a SPEL record, so a disease, blight and curse too. An eaten ingredient is kind 3: the game makes a one-effect ALCH record and casts that (0x5d1b40).
- H. The spells are walked by serial number, lowest first. Seen: ascending in all three.
- App: `splm` (`save_ess_write.rs:242-296`) writes place -1 with charge 0 for a worn thing as new (the case above that never ends), the item's id at +124, chance 100, TNAM always, VNAM 0; `essActive` (`95_wg_play_save.js:803`) sends DaysPassed x 24.

## 2. Each copy's own data (0x4998e0)

- H. Only a stack with data, in a clone's inventory. A place whose data is gone is skipped, but still counted. Deleted objects are left out.
- H. XHLT is always written. Seen: 0 for robes, rings and amulets. XSOL is the creature's id with its NUL, only for the game's own soul gems, and nothing when empty.
- H. The place of data no stack has is -1 (0x497b60). M: so a worn entry left on a gone copy is written as -1, and a load gives it new data; the writer of WIDX itself was not read.

## 3. Mobile flag bit 9 is Slow Fall's (0x45f840, 0x55e7a0, 0x564f70)

- H. Slow Fall sets it each frame after setting the slowed speed; the velocity update clears it and, when falling, adds no gravity that frame. The frame's end leaves such an actor's speed alone. No other place that sets it was found.
- H. It has nothing to do with scripts. App: `scriptHeld` needs no change for it.

## 4. A follower's side step (0x5511d0, 0x5536a0, 0x45c9b0)

- H. It is **not a number a frame** (corrects r115 §7): a counter that goes up by 2 for each companion brought through a door, and down by 1 for each side step. At 0 there are none. It lets followers put on the same spot come apart.
- H. Only for an actor on a Follow package whose step meets the other at once (under 0.001 of it).
- H. Which way: along the contact's normal, flat. How far: from the centre of the box's nearest face to the plane of contact; when the two stand within 1 unit of each other, 0.75 x the flat distance from the actor to that face's centre.
- App: `room` (`77_wg_ai.js:1088`) has none.

## 5. References and cells

- H. After NAM0, only a master's reference found by the master's own full id is cleared and read over (0x4dd8c1). One found **by this plugin's own place, or by the low 24 bits, is kept as it is and the record skipped** (0x4dd971 to 0x4dd9a0). Answers TODO.md's r106 guess.
- H. That holds for a plugin's own number too, when the cell already has it.
- App: `in_cell` (`gardenfell-world/src/world.rs:416-419`) edits it; so does the first line's hit for an own temporary number (:403).
- H. The cell buffer: 0x48fa00 answers whether it freed a place, and its caller (0x48feb5) does not look. M: with none freed the new cell is not in the buffer; the write into it was not read.
- H. 0x4ddde0 walks the temporary list from its first, and moves what is kept to the end of the persistent list, so the order is kept. "Changed" is record flag bit 1, which every setter of a reference shares (virtual `setModified`, 0x4e5a40): not only a move.

## 6. Collision on again (0x563cf0, 0x570ea0, 0x565380)

- H. The player, and every actor with mobile flag bit 2 that is not disabled, is marked to be put on the ground, and forgets what it stood on. **Fliers and swimmers are not left out here.** What the mark does to one later was not read.

## 7. The name of a cell with neither name nor region (0x4e2590)

- H. Setting 952, `sDefaultCellname`, by default "Wilderness". Settles r112 §5's open row.

## 8. r112's strongest claims, read again

- H, confirmed in the instructions: the five Not conditions look at neither operator nor number (0x4b0840 to 0x4b0976); Not Local compares and fails when it is true (0x4b04c8 to 0x4b061e); Service Refusal makes no test at disposition 0 (0x4b1624).
- H, added: Not Cell also fails when the player is in no cell (0x4b092a).

## Ranked code changes

1. **H** `toolscore/src/save_ess_write.rs:272-273`: give a worn thing as new its own data (XIDX and XHLT, WIDX and +120 its place). Never place -1 with charge 0: that effect outlives the item.
2. **H** `gardenfell-world/src/world.rs:403, :416-419`: `Keeps`, not `Edits`, for a hit by the plugin's own place after NAM0.
3. **H** `95_wg_play_save.js:803`: the cast time from year, month, day and hour.
4. **H** `save_ess_write.rs:263, :270, :276`: chance 0, +124 empty, no TNAM.
5. **H** `95_wg_play_talk.js:159` `cellName`: the region's name, then `sDefaultCellname` (with r112 §5).
6. **M** `77_wg_ai.js:1088` `room`: two side steps for each follower that came through a door.
7. **M** `save_ess_write.rs:288`: VNAM the old head's number.
