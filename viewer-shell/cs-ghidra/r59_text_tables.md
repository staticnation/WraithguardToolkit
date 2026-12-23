# R59: the Construction Set's text tables, read in full

Program: `/CS-Ghidra/TES Construction Set.exe`, read only (decompile and disassembly; the menu from the exe's MAINMENU
resource). It finishes `r52_cs.md` 4 and corrects it and `r49_cs_compare.md` 4.2 where marked. Facts only. H = read in
the code, M = one step inferred.

## 1. Where the commands are (H)

- File > **Import Data** (one item a table) and File > **Export Data** (a submenu a table: "All ..." and "New ...").
  "New" passes the switch r52 called "modified only": the rows whose record has the modified bit (form flags bit 1), the
  Object Window's " *" (M: the active plugin's records carry it too; its setter at load was not read). Under them: Hint Guide (0x44b870, a report), **Export All Data** and **Export All New Data**.
- A table's own item asks for a file (0x415270, "Text File (Tab Delimited) (*.TXT)"), starting in the CS's folder with
  **no name suggested**. Export All asks once, then writes every table into the current folder, over files of the same name:

| Table | File | Export | Import |
|---|---|---|---|
| BirthSign && Region Text | birthsign-region.txt | 0x46c8d0 | 0x46bc50 |
| Race && Class Text | race-class.txt | 0x46c300 | 0x46bc50 |
| Cell Exteriors | cell-exteriors.txt | 0x53b2c0 | 0x53ad40 |
| Cell Interiors | cell-interiors.txt | 0x53a9a0 | 0x53a480 |
| Dialogue | dialogue.txt | 0x4e90c0 | 0x4e9410 |
| Factions | factions.txt | 0x4e60e0 | 0x4e58b0 |
| Game Settings | gamesettings.txt | 0x4fa230 | 0x4fa570 |
| Magic Effects | magiceffects.txt | 0x4dad30 | 0x4da7f0 |
| Skills | skills.txt | 0x4d8280 | 0x4d7c40 |
| Activators | activators.txt | 0x4c0e60 | 0x4c09b0 |
| Alchemy | alchemy.txt | 0x4e2eb0 | 0x4e28c0 |
| Apparatus | apparatus.txt | 0x4c2240 | 0x4c1af0 |
| Armor | armor.txt | 0x4c4070 | 0x4c3900 |
| Books | books.txt | 0x4c76e0 | 0x4c6fd0 |
| Clothing | clothing.txt | 0x4c9a10 | 0x4c92e0 |
| Containers | containers.txt | 0x4cb730 | 0x4cb1c0 |
| Creatures | creature.txt | 0x4bd3b0 | 0x4bc730 |
| Doors | doors.txt | 0x4ccfa0 | 0x4cca80 |
| Enchanting | enchanting.txt | 0x4e02a0 | 0x4dfcb0 |
| Ingredients | ingredient.txt | 0x4ce3a0 | 0x4cde10 |
| Lights | lights.txt | 0x524840 | 0x524210 |
| Lockpicks | lockpicks.txt | 0x4cfa70 | 0x4cf430 |
| Miscellaneous Items | miscellaneous.txt | 0x4d1040 | 0x4d0ad0 |
| NPCs | npcs.txt | 0x52ff80 | 0x52f490 |
| Probes | probes.txt | 0x4d2650 | 0x4d2010 |
| Repair Items | repair items.txt | 0x4d3b30 | 0x4d3590 |
| Spellmaking | spellmaking.txt | 0x4dd580 | 0x4dcc90 |
| Weapons | weapons.txt | 0x54d900 | 0x54d010 |

  Export All New Data puts `new ` before each name.

## 2. The file (H)

- Quoting (0x46bb40): text and numbers are `"value"` and a tab; an empty text is a bare tab. In names, descriptions,
  texts and result scripts CR LF, a lone CR and a lone LF each become `[CRLF]`, a tab `[TAB]`, a quote two quotes. IDs, rank
  names and dialogue's sound file go out as they are.
- Order: the records' list, with the race table's races before its classes and the birthsign table's signs before its
  regions. Skills and effects go by index.
- A book's text over 29,000 characters or without line breaks is only remarked on, and is written.
- **RACE and CLAS "name" is the display name (FNAM)**: written through the name slot, read into record +0x30, where both
  loaders put FNAM (0x4d65d0, 0x4d4f4d); the last column is DESC.
- **The CELL bits are the DATA flags** (cell +0x18, whose bit 0 is the interior test 0x5397a0): 0x04 no resting, 0x02
  has water, and **0x40 has a map color**: the saver writes NAM5 only when it is set (0x5390d3; `r41_cs.md`).
- **Game settings**: `"index"`, `"name"`, then a text as `"text"` and two bare tabs, a whole number as a tab, the **unquoted**
  number and two tabs, a float as two tabs, the **unquoted** `%.4f` and a tab; a text with no value is three tabs. The index
  is the setting's place in the table at 0x6a8128, 1,521 entries of 20 bytes: the same numbers as `gmst_names.txt`.

## 3. Reading a table back (H)

Common to every importer but dialogue's:

- A row is read up to CR; no LF after it stops the import there (rows before it stand). Trailing CR and LF are taken
  off and it is cut at every tab. Columns past the last known are ignored; **a column the row does not reach is left
  alone**; one that is there but empty is applied: a text becomes empty, a number 0, a yes/no no.
- The first column must be the table's tag, quoted or not; the second the ID (outer quotes off). No tag, a wrong tag, no
  ID, an unknown ID, a record of another type: one line in Warnings.txt and the next row.
- Texts: quotes off, `[CRLF]`, `[TAB]` and doubled quotes turned back (0x46b840); a text not starting with a quote is taken as
  it stands. **A name over 32 characters is cut to 31 and applied, with a warning** (r52 4.3 said refused); a cell's over 64 is cut to 63.
- Numbers go through C's `atoi` and `atof`: what does not start with a number is 0. Nothing but what is below is range
  checked, and small fields keep the low 8 or 16 bits. A yes/no is no only for exactly `0`, and yes for `1`, `t`, `y`,
  `true` or `yes` (case ignored); anything else is no.
- Every row found marks its record changed, even when nothing differs.

By table, beyond "every exported column is applied in order":

| Table | Rule |
|---|---|
| Armor, clothing, apparatus, weapons, creatures | The type number must be 0..10, 0..9, 0..3, 0..13, 0..3, else it is warned about and left. Then the type name: one the table knows (case ignored) wins over the number; an unknown one is warned about. |
| Lights | The three colors are written together when any is there, a missing one as 0; the fourth byte becomes 0. |
| Weapons, containers | The yes/no columns change only their own bits: silver and the rest stay. |
| Spells, enchantments, potions, NPCs | Auto-calculate goes through the record's own switch. A spell's or enchantment's type number is not checked. |
| NPCs | Faction, class and race are looked up: an unknown one is warned about and left. An empty faction column changes nothing, so a faction cannot be cleared; an empty class or race is an unknown one. Setting the faction makes the rank 0 before the rank column is applied. |
| Factions | The ten rank names lose their outer quotes only, and are not length checked. |
| Skills, magic effects | Found by index; one out of range is warned about. **The name is not imported** (it is a game setting's). Attribute 0..7, specialization 0..2 and school 0..5, else warned about and left. |
| Race, class, birthsign, region | One importer takes all four tags, so either file goes in either menu item. A region has a name only. |
| Interior cells | Found by name. The second name column **renames the cell** (0x53a200), its path grid too; refused when another cell has the name. |
| Exterior cells | Found by grid, which is needed. The map color only when all three numbers are there. |
| Game settings | Index 0..1521 (one past the table), then the name must be the table's at that index; when it is not, the name's own place is used, and a name not in the table is warned about. The first column of the three with something in it is the value: **the setting's own letter is not checked**. |

## 4. Dialogue (H)

**Correction to r49 4.2:** the seventh column is the **result script** (BNAM, info +0x84; empty for a journal entry), not
the sound; there is one column more, after the PC faction: the **sound file** (SNAM, +0xa0, voices).

So a row is: previous ID, ID, next ID, topic type, topic, text, result, disposition (a journal's index), rank, sex, PC rank,
speaker, race, class, faction, cell, PC faction, sound file, six conditions of four columns, and the journal flags. The numbers
are unquoted and empty when 0; sex is Male or Female, unquoted, empty for either; `-NO FACTION-` is unquoted. A condition is
unquoted: kind, function or ID, comparison, value `%0.2f`. The flags are `Q` and name, finished, restart as 0/1.
Topics go out journals first, then the fixed lists of voices (Hello, Idle, Intruder, Thief, Hit, Attack, Flee), greetings (0-9)
and persuasion (Info Refusal, Admire, Intimidate and Taunt success and fail, Service Refusal, Bribe success and fail), then the
other topics. "New" appends to the file rather than replacing it. The `@topic#` marks are taken out of the texts first unless
Morrowind.ini `[General] ExportDialogueWithHyperlinks` is set.

Import (0x4e9410):

- A type that is not one of the five, no topic, no ID or no text: warned about, next row. So is a topic that exists with
  another type, and a voice, greeting or persuasion topic that does not exist.
- **A response the topic already has gets its text and its result, and nothing else** (0x4e9adb to 0x4e9b4f): the sound, disposition,
  conditions and the rest of the row are not read into it. A journal's result is not touched. Its previous and next ID
  are written, and every topic's links are worked out again at the end.
- A response it does not have **is made**, with its topic when that is a topic or journal: after the previous ID or before
  the next when either is there, else at an end (`MaintainImportedDialogueOrder`); it gets a new ID unless
  `KeepImportedDialogueIDs`. Only then are the other columns read.
- A text over 512 characters is cut to 512 with a warning.

This is the one import that makes records.

## 5. What Wraithguard does with it

`editcore/src/texttables.rs`; what differs on purpose: a row is compared with the record as it stands, so only what differs is
queued; what the CS turns into 0, wraps, or drops without a word is refused and listed; dialogue makes nothing; an interior cell is
not renamed. Not read: Hint Guide's own format.
