# r118: records and plugin files (game and Construction Set, read 2026-12-30)

H = read in the code, M = inferred. Read only: nothing in the Ghidra project or in the app was changed, and nothing was run.

Programs: `/CS-Ghidra/Morrowind.Original.exe` (game), `/CS-Ghidra/TES Construction Set.exe` (CS).

## 1. Path grids (CS 0x5517b0, 0x552cb0; game 0x4f40e0)

- H. Both read exactly as many PGRC numbers as the edge counts add up to. What is left over in a longer PGRC is ignored.
- H. **A link to a point that does not exist does not use up its number**, in both. The same bad number is tried again for the rest of that point's links and for every later point's. So all links after the first bad one are lost, except those another point's own list made before.
- H. The game makes every link two-way as it reads (0x4f3140); a link already there is not made twice.
- App: `viewcore/src/world.rs:625-637` skips the bad number and goes on, so its grid keeps links the game does not have. Verify calls the link an error (`verify.rs:562`) but not that the rest go too.
- H. Fix invalid points, in order: height or water, then exact duplicates, then points with no link. Of a duplicate pair the **later** one goes. A grid is marked modified only when something was fixed; one read in just for the test, with nothing fixed, is put away again.

## 2. What the CS repairs in magic when it loads (0x4dc800, 0x403a85, 0x4df710)

- H. Spell types 1 to 4: range Self, area 0. The others: a range the effect does not allow, or none, is replaced. **A harmful effect goes to Target if allowed, else Touch, else Self. One that is not harmful goes to Self, else Touch, else Target.** The area becomes 0 only when the range is changed to Self.
- H. Flag 0x2000, set for Chameleon alone, is this cap: minimum and maximum each cut to 100. That is its only use found in either program.
- H. A Constant Effect enchantment loses its autocalc bit, its cost and its charge (the two words that the autocalc functions fill).
- H. **The game repairs none of this** when it loads a spell, enchantment or potion (0x4aa680, 0x4ab2e0, 0x4ac2e0): with autocalc set it works out the cost, charge or value, and nothing else.
- App: Verify gives each of these; for a range it says only that the CS "changes" it (`verify.rs:826`).

## 3. Land in the CS (0x50f560, 0x50f620, 0x501500, 0x50ec00)

- H. A master's LAND is read when something needs it: a cell shown in the render window, the land editor, the active data's export, Fix invalid points. 0x50f620 does that for one LAND: by the stored offset when the file's date has not changed, else after going through the whole file for new offsets.
- H. The file flag 0x4d8 bit 3 is "active file". Layers are read at load only for the active file, or in a merge.
- H. After each plugin the CS clears every LTEX's INTV, as the game does. Two LTEX with one INTV in one plugin: the first in the list wins, in both.

## 4. Saving in the CS (0x501f10, 0x4f3fd0, 0x5384b0, 0x503e70)

- H. The data handler's list at +0xc holds SPEL records only; the one at +8 every other object with an id.
- H. The "mode toggle" round the sound list is a lock: no other thread may change the list while it is written.
- H. Hyperlink marks are taken out of every topic's responses at each normal save, not in a merge.
- H. A reference with flag 0x40 is left out of a cell's own lists and written only by the cell it was moved from. A merge writes it in place.
- H. A deleted DIAL's DATA has three bytes after the type that nothing sets when the topic is made. M: they are whatever was in memory.
- H. The two savers that were not named are SoundGen (0x56d5b0) and StartScript (0x49ba60). The tag ANIG is the game's AnimationGroup; it only ever lives in memory.
- H. The twelve clear helpers take away kinds 0, 1, 3, 4, 7, 9, 10 and 11, the load door, the travel list, the moving object and the effect.

## 5. The game's cells and deleted records (0x4bd670, 0x4e25e0, 0x4eeab0)

- H. Each plugin's CELL sets the name again, so of two spellings of a room **the last loaded** is kept. The CS does the same. A save changes no name.
- H. The kept name is cut to 63 characters and always ends. M: the search for an existing room, before that, reads a 64-byte NAME with no end.
- H. A deleted record is written with only the flags 0x20 and 0x400 kept; INFO and SCPT are written whole.

## Ranked code changes

1. **H** `viewcore/src/world.rs:625-637`: do not step past a number that names no point; everything after it is lost, as in the game.
2. **H** `editcore/src/verify.rs:562`: say that the game and the CS lose every later link of the grid too.
3. **M** `editcore/src/verify.rs:826`: name the range the CS changes to (rule in §2).
