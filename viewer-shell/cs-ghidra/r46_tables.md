# r46 tables: pairing function pointers and call sites with names

Read-only pass over `/Morrowind.Original.exe`, `/Morrowind.exe` and `/TES Construction Set.exe`. Proposals are in
`r46_tables_names.tsv` (2525 rows: 69 CS, 1228 for each Morrowind program; all Morrowind rows are "(no function)").

## Method and a negative result
I dumped .rdata, .data and the whole .text of both programs, took Ghidra's complete function entry list (11404 functions in
the game, 10574 in the CS) and scanned for strided tables (stride 2-10 dwords) holding a function entry next to a string
pointer or an id. **No {string, function} or {id, function} table exists in the data sections of either program.** Every
strided hit in .rdata is an MSVC exception unwind table ({state, handler}, stride 2 and 9/10); every pure function-pointer
run in .data is a vtable (the game's .data from 0x764004 is thousands of consecutive vtable slots; the CS's from 0x68b210
likewise); the long runs in the CS .rdata (0x673030-0x676b0c, 5-91 slots) are record vtables. The control-name table 0x775768
holds string pointers only, and the area at 0x7bf5c8 is a switch jump table. So console commands, INI handlers,
keybinding actions, AI package factories and record factories are not data tables: the game binds names to code through call
sites (push string, call register) and the CS binds menu ids and dialog ids through switch statements and
DialogBoxParam argument pairs. The three sources below use those pairings. The tables already done (script function table,
0x50d648, 0x7884b0, NIF registry 0x6c4460, record vtables) are not repeated.

## Table A: UI element id getters (Morrowind, 1228 stubs per program)
- Where: 0x593a40-0x64c150, one stub every 0x20 bytes, grouped by menu (InterfaceManager 0x593a40, MenuAlchemy 0x598d00, ...,
  PartTextSelect 0x64bbb0-0x64c150). Ghidra has **no function** at any of them (both programs).
- Layout of a stub (20 bytes): push imm32 (pointer to the element-name string), call `ui_registerID` (0x58df10, name to
  16-bit element id), add esp 4, mov [global], ax, ret. The bytes are identical in `/Morrowind.exe` (checked all 1228).
- 0x58df10 has 1359 callers; 1228 are these stubs, the other 131 sit inside larger functions and are not named here.
- Names `UIId_<string>`. 24 strings are used by 2-3 stubs (MagicMenu_spell_names appears for the Magic, Magic Select and
  Stat Review menus; MenuBook_button_take_idle for Book and Scroll) and those names carry `_at<address>` (54 rows). The
  global each stub fills is the id the menu code uses later, a better anchor for naming menu callbacks (not done here).
- Rows 1228 per program, confidence high (string and function are one stub).

## Table B: CS dialog procedures by dialog template id
- Source: 90 call sites of `DialogBoxParamA` (26) and `CreateDialogParamA` (64) (IAT 0x6d9d4c and 0x6d9e04). The pushes give
  template id and window proc; the proc is always a thunk at 0x401xxx-0x404xxx (named `lpDialogFunc_<addr>`) jumping to the real
  function. Template ids were matched to captions by parsing the RT_DIALOG resources (77 dialogs, ids 100-238).
- 47 distinct procs found; 36 have a FUN_/GUESS_ name worth replacing (rows: 36 functions and 3 `thunk_FUN_` thunks).
- 0x44d470 (GUESS_CreateTextureFromFile) is the proc of dialog 203 Landscape Edit Settings (it also opens the Land Texture
  dialog 230), so its old name has the wrong role. 0x42c6c0 is the Script Edit window (template 188; its SCRIPTEDITMENU ids
  40153-40166 are compared inside). 0x4a7900 is the AI package page (154), 0x431100 the Animation page (155), 0x41ef80 the
  Reference Data page (141, position X/Y/Z), 0x4175d0 a one-static message dialog (235; medium).
- Not resolved: calls whose template id is a register (GUESS_OpenNewObjectDialogForTab, OpenObjectEditDialogFromRow, the
  render window creator) and object-edit tab pages that share a generic proc.

## Table C: CS main-window command handler 0x444590, by menu id
- Menu ids and text come from the RT_MENU resources (MAINMENU 157 items, POPUPS, OBJPOPUP*, DLGIPOPUP, DLGTPOPUP, NEWPTMENU,
  SCRIPTEDITMENU).
- 0x444590 dispatches ids 40003-40372 (0x9c43 +) with a two-level switch: byte index table at 0x447e28 (0x172 entries), jump
  table 0x447b98 (164 cases). A second pair (0x447fb8 index, 0x447f9c jump) handles the range above 0x413. I walked each case
  target for its first calls.
- Pairings used: every File > Import Data and Export Data case (ids 40280-40371) first calls 0x415270 (the tab-delimited .TXT
  open/save dialog), then one worker: Creatures 0x4bc730 (import) and 0x4bd3b0 (export), Race/Class text 0x46bc50 and 0x46c300,
  BirthSign/Region text export 0x46c8d0, Cell Interiors 0x53a480 and 0x53a9a0, Cell Exteriors 0x53ad40 and 0x53b2c0,
  Dialogue import 0x4e9410, Hint Guide 0x44b870, Find Next 0x4397a0 and Find Prev 0x4399b0, Test Models 0x50a570, Test
  All/Interior Cells 0x4a25b0 (one function for both ids). The other import/export workers (Book, Weapon, Armor, ...) already
  have names; those cases confirm them.
- Left out: Go To Cell (3 calls), Compare Dialogue Conditions (3), Test/Fix All PathGrids (2) and 0x4731f0 (shared by
  Landscape Editing 40191 and Edit Cell Path Grid 40194). Most view and edit toggles are inline code with no call. The render
  window (0x45a3f0), object window (0x451320) and script edit (0x42c6c0) handlers use compare trees, not jump tables; not extracted.
- Rows: 16 functions and 14 thunks.

## Other switch tables
301 `JMP [reg*4+table]` sites in the game and 308 in the CS. Large ones with a semantic key: CS 0x43c330 object window column
formatter (22 tables, 9-258 cases), game 0x4b0190 TestInfoConditions (10 tables, 48-108 cases), 0x4f73e0 and CS 0x559f30
script compilers. No helper was named from these: their case labels are column or opcode numbers without a name table.
