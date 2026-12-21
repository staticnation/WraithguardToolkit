# R52: the Construction Set questions r49 left open

Program: `/CS-Ghidra/TES Construction Set.exe`, read only (decompile, disassembly, `read_memory`, byte and
instruction search; nothing renamed, saved or run). Facts only. Confidence: H = read in the bytes, M = read with one
step inferred. Offsets are the CS's record objects.

## 1. Leveled lists: what a drop takes, and the level it gets (H)

Leveled Item: proc 0x520240 (template 217), message 0x407. Leveled Creature: proc 0x51d5e0 (template 168), same
message. Both walk the dragged selection, append, then sort.

- **A Leveled Item list takes** any dragged record except: NPC, Creature, Leveled Creature, Body Part, Static,
  Activator, Door, Container, spells (SPEL) and enchantments (ENCH), and **the list itself**. So it takes the
  inventory types and **other leveled item lists**. There is no carriable test on lights. The self test compares with
  the record the dialog was opened on, so it does nothing for a list not yet saved. Longer loops (A holds B holds A)
  are not checked here.
- **A Leveled Creature list takes** only NPC, Creature and Leveled Creature. It has **no self test**.
- **The level given** is the level of the list's last entry at the time of the append, which is the highest level
  (the list is kept sorted); **1** when the list is empty. There is no count field: an entry is a record and a level,
  and dropping a record again adds another entry.
- After a drop, and after a level edit, the list is **sorted by level, ascending, equal levels keeping their order**
  (0x51ffe0, 0x51d1b0; both first test bit 3 of the record's flags word).
- In the list: Delete removes the selected entries; a level edited in place is accepted only when it is 1 or more
  (4 characters at most). "Chance None" is held to 0..100 as it is typed.

## 2. A mesh dropped on the Object Window becomes the model (H)

Object Window proc 0x451320, WM_DROPFILES (tabs 0-17 and 21). For each file whose path contains
`Data Files\Meshes\` (case ignored): the part after it must be under 32 characters; a copy of it (folders and
extension kept) is made; the original is cut at its last dot and then at its last backslash to give the ID. A path
with no dot makes nothing. If no record has that ID, the tab's record type is constructed and given, in order, the ID
(vtable +0x28), **the model path = the kept copy** (vtable +0xfc, which is `setModelPath`: Static +0x48, Activator
+0x4c), and the modified mark (+0x14), and is added. The extension is not tested. So the Editor should set the model
to the path relative to `Meshes\`, not leave it blank.

## 3. The splash screen and About picture: bitmap 234 (H)

No code loads it by number; dialog templates name it. Template 235 (one static picture control, id 0x7aa; proc
0x4175d0, which centers the window on the picture: the splash screen) and template 100, About (id 0x7ac). MWSE's IDA
program has the same two references.

## 4. The Tools menu's text tables

### 4.1 Shared format (H)
- One file per exporter. **No header row.** Each row starts with the record type's 4-letter tag, then the fields.
- Every field, numbers too, is `"value"` followed by a tab. An empty text field is a bare tab (no quotes). Rows end
  CR LF, after the last tab.
- Inside a quoted text (0x46bb40): a line break is written `[CRLF]`, a tab `[TAB]`, a quote doubled.
- Integers are `%i`, floats `%.2f` (game settings `%.4f`). Each exporter has a "modified only" switch (form flags
  bit 1). Rows are in the data handler's list order.

### 4.2 Columns, after the tag and ID (H for order and offsets; names of the values from each record's subrecord layout)
| Tag (writer) | Columns |
|---|---|
| ACTI (0x4c0e60), DOOR (0x4ccfa0) | name |
| APPA (0x4c2240) | name, type number, type name, weight, value, quality |
| ARMO (0x4c4070) | name, type number, type name, weight, value, enchant capacity, health, armor rating |
| BOOK (0x4c76e0) | name, text, weight, value, skill taught, scroll, enchant capacity |
| CLOT (0x4c9a10) | name, type number, type name, weight, value, enchant capacity |
| CONT (0x4cb730) | name, weight capacity, organic 0/1, respawns 0/1 (no items) |
| INGR (0x4ce3a0) | name, weight, value (no effects) |
| LOCK (0x4cfa70), PROB (0x4d2650), REPA (0x4d3b30) | name, weight, value, quality, uses |
| MISC (0x4d1040) | name, weight, value |
| LIGH (0x524840) | name, weight, value, time, radius, red, green, blue |
| WEAP (0x54d900) | name, type number, type name, weight, value, enchant capacity, health, speed, reach, chop min, chop max, slash min, slash max, thrust min, thrust max, ignores resistance 0/1 (silver is not written) |
| SPEL (0x4dd580) | name, type number, cost, autocalc 0/1 (no effects) |
| ENCH (0x4e02a0) | type number, cost, charge, autocalc 0/1 (no name, no effects) |
| ALCH (0x4e2eb0) | name, weight, value, autocalc 0/1 (no effects) |
| CREA (0x4bd3b0) | name, type number, type name, level, health, magicka, fatigue, soul, gold, combat, magic, stealth, fight, flee, alarm, hello, attack 1 min, max, attack 2 min, max, attack 3 min, max, strength, intelligence, willpower, agility, speed, endurance, personality, luck |
| NPC_ (0x52ff80) | name, level, health, magicka, fatigue, gold, disposition, reputation, fight, flee, alarm, hello, faction ID, rank, class ID, race ID, autocalc 0/1, the eight attributes in the order above (no skills) |
| FACT (0x4e60e0, row 0x4e62b0) | name, ten rank names |
| RACE, CLAS (0x46c300, one file) | name, description |
| BSGN, REGN (0x46c8d0, one file) | BSGN: name, description. REGN: name |
| SKIL (0x4d8280) | (the ID column is the skill index) name (its game setting), description, attribute, specialization, four use values |
| MGEF (0x4dad30) | (index) name (its game setting), description, school, base cost, speed, size, size cap |
| CELL, interiors (0x53a9a0) | (name in place of ID) name again, then cell flag 0x04 as 0/1, cell flag 0x02 as 0/1 |
| CELL, exteriors (0x53b2c0) | (no ID) grid X, grid Y, name, cell flag 0x04, cell flag 0x40, map color red, green, blue |

Game settings (0x4fa230) differ: no tag; `index`, `name`, then three columns for text, integer and float values, of
which only the one matching the setting's first letter (s, i, f) is filled.

Dialogue is in r49 4.2. 0x44b870 is not a record table: it is a report (training NPCs, then objects with their
locations).

M: the RACE and CLAS "name" column and the meaning of the two CELL flag bits (read as the DATA flags) are inferred.
Leveled lists, statics, body parts, sounds, globals and scripts have no table writer among those MWSE names.

### 4.3 Import (M: armor 0x4c3900 and race/class/birthsign/region 0x46bc50 read; the others assumed alike)
Rows are split on tabs, surrounding quotes stripped. Import **changes only records that already exist**, found by
ID; an unknown ID, a missing tag or ID, or a record of another type is logged and the row skipped. A line without
CR LF stops with a message. Armor: a name over 32 characters and a type number outside 0..10 are refused with a
warning; a recognized type name wins over the number.

## 5. MWSE's IDA data labels against ours (H)

Of the 699 in `r49_cs_data_labels.tsv`: **372 would name data that has only an auto label in ours** (137 `sg_*`, 100
`global_*`, 71 vtables, and `tes3_`, `data_`, `ui_` and `g*` globals), listed in `r52_cs_data_labels.tsv`; 7 sit on data
ours already names differently (ours kept: RenderSceneVtable, DataHandlerGlobal, AnimationGroupNameTable,
ArmorTypeToGmstIdTable and three COM argument labels); 240 are import table slots; 80 are IDA's argument-type names
(`lpString`, `hWnd`...), not worth carrying. Nothing was written.

## 6. Also read

- **The Object Window's Count is a use count** (record +0x40; +0x128 adds one, +0x12c takes one). 0x46a8a0 keeps it
  when a record is edited: each leveled list entry counts 1; a container's, NPC's or creature's items count their
  stack size times the holder's own Count, and an NPC's or creature's spells the holder's Count. So it is more than
  placed references (H for the function; that placing a reference also adds one is M, not read).
- **Correction to r42 1:** vtable +0x38 is the **name** and +0x48 the **model path** (r42's sort list had them the
  other way round).

## 7. Not read
The 165 unnamed creations and 183 unapplied IDA function names; the importers other than the two in 4.3; which menu
item sets "modified only".
