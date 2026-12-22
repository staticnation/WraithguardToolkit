# R49: the two Construction Set programs compared (MWSE's IDA import against ours)

Static (2026-12-21): `/MW/TES Construction Set.original.exe` (MWSE's IDA import, now Greatness7's updated database)
is the untouched original; `/CS-Ghidra/TES Construction Set.exe` (ours, untagged) is the modified one. Read with
`read_memory` (the resource section as raw bytes, parsed outside Ghidra) and the program's function and decompile
endpoints. Facts only; no decompiled code is quoted. Files: `r49_cs_rsrc.tsv` (every resource), `r49_cs_names.tsv`
(the named name changes), `r49_cs_data_labels.tsv` (IDA data labels), and the appended rows in `names.tsv`.

## 1. What differs: only the resources

Same build timestamp (3ef325dc); `.text` (0x401000, 0x272000), `.rdata`, `.data`, `.idata` and `TAKEOUT_` are
byte-identical in place and size. Only `.rsrc` differs, and `.reloc` moved with it. The original's `.rsrc` is
0x1388cc bytes, of which the last 211,968 are zero padding after the final resource; ours is 0x10299a bytes with no
padding. **The code is the same; the modification is a re-skin of the editor's dialogs, a few images and the version
info.**

Both resource trees hold the same 154 resources (same type, id and language 1033; none only in one program).

| Class | Count | Result |
|---|---|---|
| RT_MENU (11), RT_CURSOR (3), RT_GROUP_CURSOR (3), RT_TOOLBAR (3) | 20 | all identical. **No menu item or command id changed.** |
| RT_BITMAP | 16 | 14 identical; 2 changed (below) |
| RT_ICON | 21 | 14 identical; 7 changed |
| RT_GROUP_ICON | 19 | 12 identical; 7 changed |
| RT_DIALOG | 77 | all 77 changed |
| RT_VERSION | 1 | changed |
| RT_STRING, RT_ACCELERATOR | 0 | neither program has any |

### 1.1 The dialogs (all 77)
- Every template's font goes from MS Sans Serif 8 pt to MS Shell Dlg 8 pt (the extended templates also lose charset 1;
  the case of the face name varies). That alone shifts every dialog by a unit or two (e.g. 371x322 to 370x322).
- Style bits: where it was set, DS_3DLOOK (0x4) is dropped on the object-edit dialogs (Weapon, Armor, Clothing, Misc
  Item, Ingredient, Static, Lockpick, Apparatus, Container, Probe, Activator, NPC, Dialogue, Creature, Body Part, Light,
  Faction, Race, Class, Skill, Data Files, Magic Effects, Spellmaking, Alchemy, Enchanting, Repair Item, Leveled
  Creature, Land Texture and others); DS_CENTER (0x800) is added to Interior Cell, Exterior Cell, File Details, Script
  Edit, Script Pick and Text Search. Some check boxes get a right-aligned text style (0x200 on the button).
- Re-layout: about 50 dialogs have most controls moved or resized, and many windows are re-sized, some a lot (Book /
  Scroll 456x194 to 680x278, Landscape Edit Settings 277x276 to 726x276, Container 351x130 to 328x310, Class 304x258
  to 478x212, Alchemy 452x178 to 564x190, Faction 384x269 to 494x320, NPC 309x350 to 460x346, Data Files 417x173 to
  416x330, the report lists 118x246 to 180x294). The per-dialog numbers are in the `note` column of `r49_cs_rsrc.tsv`.
- Labels and decoration only (the controls' ids and classes are the same): group boxes added to NPC (Hair Options,
  Head Options, Stats), Creature (Stats), Landscape Edit Settings (Vertex Colors, RMB, LMB, Textures, Selected Texture,
  Favourite Colours (LMB/RMB to Pick)), Faction (Standings), Class and Birthsigns (Description, Specials), Region Painter
  (Regions); static labels padded or reworded ("Faction && Rank" to a two-line "Faction && Rank:", "Health/Magicka/Fatigue"
  to "HP/MP/FP", "x:/y:/z:" to "X:/Y:/Z:", "Full Name" to "Name"); the Dialogue dialog's speaker-condition statics get
  ids 2000-2010 (they were id -1).
- Caption changes of controls that code reaches by id: the Container dialog's button 1206 "Animation" is now "Add
  Animation File"; NPC check box 1215 "Auto Calculate Stats" is "Auto Calc All"; Light check box 1578 "Can carry" is
  "This light can be carried"; Preferences check box 1006 "Auto Save" is "Auto Save every" (the separate "every" static
  1682 is gone); Landscape Edit Settings button 1008 "Edit Colors" is "Edit Vertices Colors"; the **AI Follow Package
  dialog's radio 1006 "Follow To" is "Escort To"** (the label differs from the dialog's title, so a reader sees an
  Escort wording in the Follow package).
- Controls removed: static 1564 "Type:" in AI - Object Name (154) and static 1682 "every" in Preferences (169): both
  non-input statics; the AI package proc (0x4a7900) has no reference to 1564. Controls added: only the statics and
  group boxes above and the text-only Faction labels. **No input control (edit, combo, list, button, check box) is
  added or removed in any dialog**, and none changes class. The About box (100) gains a second line, "Resdayn Revival
  UI Version 1.01", under "The Elder Scrolls III Construction Set". That is the modification's name.

### 1.2 Images, icons, version
- Bitmap 178 (384x16, 8 bit; an image strip loaded by the Cell View, Object Window and three other dialog procs: 0x40efa0,
  0x423060, 0x425560, 0x429670, 0x451320) has 5092 of its 7208 bytes redrawn. Bitmap 234 (640x480, 24 bit, same size)
  has 30460 bytes different; no code reference by a plain push of 234 was found, so what shows it is not settled.
- Icons 11-17 (32x32) are re-encoded as PNG in ours (744 or 2216 bytes down to 250-463). Their group directories 143,
  144, 145, 146, 149, 150, 151 differ. WinMain (0x443cf0) loads exactly these group ids for its window classes (151 also
  by the main window proc, the 3D renderer's code and two dialogs reading the same number as something else), so the
  modification restyles the window-class icons. Icons 1-10, 18-21 and groups 128-137, 191, 204 are untouched.
- Version info: ours drops the (empty) Comments, LegalTrademarks, PrivateBuild and SpecialBuild strings; the file,
  product and copyright strings and 1.6.1820 are the same.

## 2. Resources against code

The dialog procs are in `r46_tables.md` (table B) and `ida_mwse_cs_names.md`; the main-window menu handler 0x444590 is
unchanged because the menus are. What the modification changes in the editor's UI, per code:
- About (template 100, proc 0x4173b0), Interior Cell (126, 0x417970), Exterior Cell (182, 0x419910), Reference Data
  (141, 0x41ef80), Data Files (162, 0x415a40), File Details (180, 0x416d40), Landscape Edit Settings (203, 0x44d470),
  AI packages (154, 0x4a7900; Travel 207, Wander 210, Escort 211, Activate 213), Text Search (233, 0x438610), Start
  Scripts (238, 0x49c040): the same procs run against re-laid-out templates; behavior follows the control ids, which
  are unchanged. No code that this pass saw reads a changed label back, so the text changes are display only.
- The five report dialogs (Ex Door w/o Teleport 224, Int w/o Teleport Door 229, Int w/o North Marker 231, Dialogue Name
  Conflicts 227; Use Report 220) are only widened (118x246 to 180x294).
- Object-edit dialogs (Weapon 135 ... Door 196), the Dialogue editor (151), NPC (148), Creature (152), Faction (157),
  Race (159), Class (160) and the magic dialogs (163-166) are re-laid-out and given group boxes; their procs are not in
  r46 table B (they share the generic proc or a register-chosen template), so no per-proc statement is made.
- Not settled: whether any of the 77 templates' new sizes interact with code that sizes child windows from the template
  (the report procs size their list from WM_SIZE and the saved window position, so they do not).

## 3. Names recovered

The code is byte-identical, so every function entry IDA knows is a plausible entry in ours. Counting against the
IDA-named functions of the updated `/MW` program (22,433 listed there, 20,750 with a name that is not a placeholder
such as `sub_`, `FUN_`, `sg_init_sub_*`, `unknown_libname_*` or a mangled `??` name):

| Result | Count |
|---|---|
| Functions in ours before / after | 10,863 / 22,541 (both counts include 289 externals) |
| Functions at IDA entries ours lacked, now present and named | 11,518 (7,198 created directly; 4,320 appeared as callees of those and were then renamed from `FUN_`) |
| Functions created with no name (IDA's name is a bare generic such as `ctor` or `dtor` with no class to give it) | 165 |
| Existing `FUN_`, `thunk_FUN_` or `GUESS_` functions given the IDA name | about 770 (678 in the first pass, 295 in the second, overlapping the retried ones) |
| Our `T_name` names re-qualified with the IDA export's class (`C_name`) | 44 |
| IDA names left unapplied (generic name, no class from this-type or the export; or a mangled name) | 183 |
| IDA mislabel corrected from the bytes | 1 (0x4d3590) |

Rules used (r47's, extended with the class qualifiers of the Dec 5 export `exports/ConstructionSet/functions.tsv`):
- A name gets its class as `Class_name` when the export has `Class::name` for that address (3,131 addresses), else when
  the original's prototype types `this` (a `j_` or `thunk_` prefix on the type is dropped), and only for a bare name
  that has no underscore. A bare generic name with neither is not applied (183 left).
- A name made of one lower-case word or `get/set/is/has` plus one word, or a known generic (`ctor`, `dtor`,
  `loadRecordSpecific`, `GetRTTI` ...), is treated as generic. `j_` is dropped; a thunk keeps `thunk_`.
- A name already present gets `_<address>` (8 digits). Names starting `?`, containing characters Ghidra rejects, and
  `unknown_libname_*` are skipped. `strict_mode=off` was passed to `rename_function` (the PascalCase gate otherwise
  rejects MWSE's names). Functions at addresses inside an existing function body were not created (1: 0x47e0d8).
- Class audit: where ours was `<this-type>_<name>` but the export says another class, the export's class won (44 names;
  examples in `r49_cs_names.tsv`: `RecordHandler_saveAutoBackup` to `RecordsHandler_saveAutoBackup`,
  `thunk_CreatureBase_getSoundId` to `thunk_Creature_getSoundId`, `thunk_undefined4_setOffset` to `thunk_vec3_setOffset`).
  One rename is doubtful (0x4014bf `Cell_dtor_2` to `Skill_dtor_2`): the class comes from the export alone and the bytes
  were not read. Read `thunk_` as the name of a thunk to that function.
- The 33 MWSE addresses r47 left without a function are among the created ones; the 5 names r47 flagged (0x531d70,
  0x5217e0, 0x440820, 0x440870, 0x4a6b70) were not touched (Static: the IDA names stay).
- IDA mislabel: 0x4d3590 (MWSE `Actor::isBiped`, ours `isBiped_004d3590`) opens the file it is given through the
  NiFile reader and parses tab-separated rows up to CR LF into a repair-item record, the same shape as
  `importArmorFromTSV` (0x4c3900); it is the repair-item reader that the other exporters (0x4d3b30, 0x4d3d10) pair
  with. Named `importRepairItemFromTSV`.
- Written to `/CS-Ghidra/TES Construction Set.exe` only; saved. After the pass about 1,590 `FUN_`, 205 `thunk_FUN_` and
  4 `GUESS_` names remain (those plus the 165 unnamed creations are functions IDA has no name for or only a generic one).
- Not listed one by one (about 12,500 changes), as in r47: `names.tsv` carries the 11 rows in `r49_cs_names.tsv`. The
  rest can be read again with `find_functions`.
- Data labels: `r49_cs_data_labels.tsv` lists 699 IDA data names in `.rdata`/`.data` that are not auto labels (globals
  `global_*`, vtables `vtbl_*`, RTTI `sg_*` and a few others). They were not compared with ours' labels and none was
  written.

## 4. Questions settled

Confidence: H = read in the bytes, M = read but one step inferred.

### 4.1 The Object Window reports (H)
All four procs list the data handler's cells (`getCellCount`, `getCellByIndex`), keep interior or exterior ones, and
scan the cell's reference list at cell+0x40 only (not the +0x30 list r42 calls persistent). The dialog titles in the
templates name each report.
- **0x43a190, template 224 "Ex Door w/o Teleport"** (the Exterior Doors report): exterior cells; one row per reference
  whose base object's type tag is DOOR and which has **no load-door (teleport) attachment**. Double-click loads the
  exterior cell at that reference's position (ref+0x38..0x40).
- **0x43a6f0, template 229 "Int w/o Teleport Door"** (r42's "Interior Doors"): one row per **interior cell that has no
  DOOR reference with a load-door attachment**. Double-click goes to the cell's first reference (not a door) and loads
  that cell there.
- **0x43ab80, template 231 "Int w/o North Marker"** (r42's second "Interior Doors" proc): one row per interior cell
  with **no reference whose base object is the NorthMarker static** (global 0x6d566c, MWSE's `global_northMarker`; the
  value compared is the pointer, so any reference to it counts). So base 0x6d566c is not a door test: r42's reading is
  corrected.
- **0x43b1c0, template 227 "Dialogue Name Conflicts"** (r42's "Dialogue Conflicts"): for each topic in the data
  handler's dialogue list (+0x38), look its id up in the object-id table; **a row for every topic whose id is also an
  object record's id**. Columns ID and Type. (M: the lookup's case rule is the table's.)
- **0x43b6f0, "Cells with Bad Land"** (window "Land Test"): `collectCellLandData` (0x4fed60) loads the land of every
  exterior cell and its eight neighbours inside the grid extent, then `validateEdgeVertices` (0x514f10) compares the
  edge vertex heights of each 17x17 block with the neighbour's; a cell with a mismatch is listed (the log line reads
  "Land ( x, y ) has bad edge vertex NW/NE/N/SW/... Height diff = ..."; -2048.0 stands for "no neighbour data").
  M: the compare is an exact float inequality (no tolerance seen) and only for land with the height-data flag.

### 4.2 Dialogue text export (r41_cs 3, 0x4e84b0) (H for order, M for two labels)
**Corrected in `r59_text_tables.md` 4:** field 7 is the result script, and the sound file is a column of its own after
the PC faction.
No header row. Each field is written as `"text"` plus a tab, except numbers, and a row ends with CR LF. One row per
response (INFO) of a topic, in list order, each field tab-terminated (a row ends with a tab before CR LF):
1 the previous response id (the "valid" previous one: neighbours are recomputed and skip deleted ones), 2 this id, 3 the
next id; 4 the topic type name (Topic, Voice, Greeting, Persuasion, Journal); 5 the topic's id; 6 the response text
(quoted, empty if none); 7 the sound file name (empty for Journal); then the numeric fields (speaker disposition or
level at +0x18, rank at +0x1c, a sex name from a table at +0x1d unless -1, PC rank at +0x1e), then the speaker (NPC id
by its name slot), race, class, faction (`-NO FACTION-` when -1), cell and PC faction; then **six condition groups of
four tab-terminated fields each**: function or variable type name, an id or name, the comparison (=, !=, >, >=, <, <=),
the value as `%0.2f`, written as four empty fields when the slot is unused; last the journal flags as `Q` and three 0/1
digits for Journal rows (empty otherwise). Row filter: all rows, or only modified ones when the flag argument is set.
The condition's function type names are the table at 0x6a58fc (blank, Function, Global, Local, Journal, Item, Dead, Not
ID); the 13-case switch at 0x4e8bf8 chooses which of the pieces is the id or name per condition type. M: the exact
meaning of the numeric fields 8-11 and of the cell and PC faction order is read from field offsets, not names.

### 4.3 Object Window drag and file drop (H unless noted)
- Dropping on a child list of an edit dialog (list ids 0x3fa, 0x5cd, 0x3eb, 0x639): the Object Window sends message
  0x407 to the dialog when its title contains Leveled, Container, NPC, Creature or Birth, with two source-tab limits:
  a "Leveled Creature" dialog takes only the NPC, Creature and Leveled Creature tabs (16, 17, 18); a Birthsign dialog
  only the Spellmaking tab (19). **A Leveled Item list is not limited here**, so whether it takes a leveled item list
  dropped on it is decided in its own proc (template 217): not read (would settle it: that proc's 0x407 case, found
  from the dialog template table at 0x69460c). The count or level a dropped entry gets is also in that case.
- Dropping files (WM_DROPFILES): only on tabs 0-17 and 21 (Activator ... Creature, and Alchemy). The path must contain
  `Data Files\Meshes\`; the part after it must be under 32 characters (else the message "Filename '%s' too long"); its
  copy is kept, then the extension (last dot) and any folders are cut, and **the base name without extension is the new
  record's id**, made only if no record has that id; the record is built with the tab's default constructor. M: the
  full relative path is copied before the cut, probably the model path; this pass did not follow the copy's use, so
  whether the CS sets the dropped mesh as the model is open (would settle it: the use of the 33-byte copy at 0x451320
  just before the constructor switch).

### 4.4 MWSE addresses and r47 (H)
The 33 addresses r47 left without a function are among the 11,518 created here, along with the record loaders that
TODO.md's "Decomp coverage next" lists (slot 1) that lived at IDA entries; r46's table A/B/C names are unchanged.

## 5. Still open (and what would settle it)
- Text table columns: settled, `r52_cs.md` 4.
- Leveled list drop rules and the dropped mesh's model: settled, `r52_cs.md` 1 and 2.
- Bitmap 234: the splash screen and About, `r52_cs.md` 3.
- Whether the 165 unnamed creations and 183 unapplied IDA names deserve names from callers: still open.
- The IDA data labels against ours: compared, `r52_cs.md` 5 and `r52_cs_data_labels.tsv` (none written).
