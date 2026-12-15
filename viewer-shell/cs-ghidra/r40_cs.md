> **Corrected by r41_cs.md 4:** ZNAM is read by both the CS's loader (0x5369f0) and Morrowind.exe's (0x4de380): its
> presence disables the reference. The "write-only" reading below missed the loaders' switch.

# r40: CS coverage, subsystem map, and Wraithguard differences

Program: `/TES Construction Set.exe` (read only; own tab `tab-7`, never `seed`; no endpoint that changes the program was called).
Names file: `r40_cs_names.tsv` (224 proposals, 184 high, the rest medium; every address is currently `FUN_`).

## 1. Coverage

Ghidra counts 9908 functions (289 external). 9619 are real code:

| group | count | note |
|---|---|---|
| SEH unwind stubs `Unwind@...` (0x651c20-0x66xxxx) | 1959 | compiler output, not worth naming |
| CRT / import stubs, 0x62xxxx | 56 (16 named library) | |
| App code 0x401000-0x61ffff | 7604 | |
| of which thunks (jmp stubs) | 1838 `thunk_FUN_` + 119 already-named stubs | the 0x401000-0x404a00 table is vtable/jmp stubs |
| of which auto-named (`lpDialogFunc_`, `lParam_`, `lpEnumFunc_`, `_PtFuncCompare_`) | 54 | dialog procs: named by pattern, not by role |
| of which with a real/GUESS name (not a stub) | 171 (89 plain, 82 `GUESS_`) | |
| of which still `FUN_` | 5462 | |

So 171 of about 5650 non-stub app functions carry a role name (3%). Counting thunks that already point at a named body, 290 of 7604.
This run's 224 proposals would take real names to about 395 (7%); 184 are high.

By region (non-stub bodies, named / total): 0x42-0x45xxxx (dialog procs, prefs) 1-3 of ~25 each; 0x4cxxxx-0x4exxxx object classes 3-7 of 175-260; 0x50-0x56xxxx 10-12 of 100-230 (save driver, cell/land/compiler named); **0x46-0x4bxxxx (~850 functions, 0-3 named), 0x57-0x5axxxx (~725, 0 named except 5ae080), 0x5b-0x61xxxx (~1900, 0 named) are the big blanks.** The sampled functions in 0x5b-0x61 and 0x46-0x4b have no strings and call only other FUN_ code, so they are engine/scene-graph/math/MFC-STL code, not record code. The record side (0x4c-0x57) is where names pay off for the Editor.

## 2. Subsystems mapped

### 2.1 Record classes: one vtable layout for every form type (the main finding)
Every object class has the same virtual slots (checked from the data references to the stubs for 188 functions; offsets are from the Load slot):

| slot | role | proof |
|---|---|---|
| +0x00 | Load record body | decompile reads subrecords by tag, handles DELE, "Unrecognized ... data" messages |
| +0x04 | Save record | calls ComputeRecordHeaderFlags, then writes NAME/MODL/FNAM/... via the chunk writer |
| +0x20 | CopyFrom(other form) | type tag check, then field copies |
| +0xdc | resolve links after load | "Unable to find script %s on object", "Unable to locate Enchanting %s" |
| +0xfc / +0x100 | dialog Fill (record to controls) / Read (controls to record) | SetDlgItemText vs GetDlgItemText |

Outside the vtable, each type also has `Import<T>TextTable` / `Export<T>TextTable` / `Write<T>ExportRow`: the Tools-menu text-table import/export, called from HandleToolsMenuCommand (0x444590) at 0x4455xx-0x4461xx.
Types covered (addresses in the TSV): Activator, Apparatus, Armor, BodyPart, Book, Clothing, Container, Door, Ingredient, Lockpick, MiscItem, Probe, RepairItem, Static, Light, Npc, Weapon (save, import/export, dialog; its loader is the already-named 54c800), Race, Class (save; load already named), Skill, MagicEffect, Spell, Enchanting, Alchemy, Faction, GlobalVariable, GameSetting (save, export, import), LeveledCreature, LeveledItem, LandTexture (load), Script (load), Sound, SoundGen. Vtable slot pairs (load at X, save at X+4) are the same in all of them, e.g. Armor 0x674018/0x67401c, Clothing 0x674498/0x67449c, Faction 0x675778/0x67577c.

Not found/not proposed: Creature, Region, Birthsign, Pathgrid, Land, Start script loaders in this slot pattern (only partly seen; Land/PGRD tags at 0x503a40, 0x503b50, 0x50f620, 0x5517b0 look like loaders but I did not confirm roles).

### 2.2 Plugin file layer: class `TES3File` (0x4f53c0-0x4f8000)
The CS's own method names are in its error strings: `TES3File::NextForm`, `SetOffset`, `GetChunkData`, `CloseForm`, `CreateTES`. Writer side: `OpenForm(tag, flags)` writes the 16-byte record header (4f7930), `WriteChunk(tag, data, len)` writes an 8-byte subrecord header plus body and adds len+8 to the running length (4f79c0), `CloseForm` back-patches the length (4f7a40). Reader side: GetFormTag / GetChunkTag / NextChunk / NextForm (4f74e0, 4f7580, 4f75c0, 4f70c0). The header reader is 4f6040 (TES3, HEDR, MAST, DATA); master check "Missing Masterfile" 4f6620, "Required file has been altered" 4f6b10; backup copy to ".bak" 4f7f50. Writing reports "Write Error in TES file" at 4f7d10.

### 2.3 Data handler, load and save driver
Named earlier: SavePluginFile 0x501f10, SortCellsForMergeSave, DecideDeletedRecordSave, InitializeReferencesAfterLoad. New: `DataHandler_AddNewObject` 4fd540 (the "ID is not unique" check), `BuildPluginFileList` 500cb0 (*.esm/*.esp/*.es?.map), `ShowLoadProgress` 503d50, the Object/Reference count reports 4ff2b0, 4ff4d0, and the "BEGIN EXPORT" driver 502de0 (creates a new plugin, overwrite prompt). The save driver's 51 callees are mostly TES3File methods through thunks (tags 4f6270, 4f6de0, 4f7f50...), so the order notes in q1_save.md still hold.

### 2.4 Cell writers: a caution
There are two CELL writers: 538f00 (named WriteCellRecord, uses OpenForm('CELL')) and 537e40 (proposed SaveCellRecordVirtual: the virtual Save, calls ComputeRecordHeaderFlags, reads `NoPermanentTeleportDoors`, writes NAME/DATA/RGNN). q1_save.md's cell subrecord order was read from 538f00; I did not establish which of the two SavePluginFile reaches (its callee list names only WriteCellReferenceBlock and 0x402676/0x539e40 stubs). Confirm before relying on that order.

### 2.5 Dialogue / INFO
Named: LoadInfoRecord, SaveInfoRecord, SaveDialogueTopicRecord, prev/next id helpers. New: `LoadDialogueTopicRecord` 4f2dc0 (DIAL, DATA 1 or 4 bytes, DELE; maps the misspelled "Inital" topic to "Initial"), `ChangeDialogueTopicType` 4f3360, `CheckInfoNeighborStrings` 4f30c0 (the "Previous/Following string is different" check), `ConstructInfoRecord` 4ee370. The text-table side: dialogue export 4e84b0 ("Exporting %s", "NO FACTION", "Q%d%d%d") and 4e90c0 (ExportDialogueWithHyperlinks ini key), both left unnamed in the TSV (medium-low).

### 2.6 Script compiler, object window, cell view
The compiler (0x559a10-0x562000) is already named by r1/r15/r37 (CompileScriptSource, CompileScriptExpression, ReadScriptWord, ...). Not repeated. Object window/cell view: dialog procs and FormatObjectWindowColumn are named; the helpers in 0x435b80-0x43ff60 (list pane builders "Exterior Doors", "Interior Doors", "Dialogue Conflicts"; filter/search at 4370c0 and 4378d0; cell name formatters 436af0 and 436d80) are plausible but I did not read enough to propose names. Do these next.

## 3. Differences: Wraithguard editcore versus the CS

Much of q1_save.md's list is already done in the editor: record order (`build.rs:1285 cs_order`), flag masking and deleted stubs (`plugin.rs:131-223 cs_layout`, `CS_FLAGS`, `cs_stub`), the NAME-then-DELE cell layout, QSTN/F/R placement, and INFO neighbour relinking on reorder (`dialogue.rs:361-405, 519-520`). Remaining:

1. **ZNAM is not understood.** The CS writes `ZNAM` (1 byte, 0) when form flag 0x800 is set (0x538d15, in WriteCellReferenceBlock; its header flag mask is 0x2420, so 0x800 is not in the header). `reference.rs:58-93` has no ZNAM arm and falls to `unexpected` at line 93, so `Cell::from_raw` (`cell.rs:121`) rejects any cell holding a ZNAM. The only code that touches the tag in either exe is one PUSH, in a writer (CS 0x538d15, game 0x4e1c89): no reader compares it in either program, so both loaders ignore it. Recommendation: accept and ignore ZNAM on read in `reference.rs`. Open question for a later run: how a reference that is disabled in the editor is stored; `plugin.rs:150` masks the header to `CS_FLAGS` (no 0x800), so a header-0x800 reference would lose it with no ZNAM written in its place. Check what the game reads for initially disabled before changing this.
2. **Import/Export text tables.** The CS offers Tools-menu import and export for about 25 record types (section 2.1). Nothing equivalent in `editcore/src` (searched for table/CSV/export code; only a comment in `ui/src/03_core.js:109`). Feature gap, not a data bug; the TSV lists the CS functions per type.
3. **INFO neighbour links on plain saves.** The CS recomputes every INFO's PNAM/NNAM from list order at each DIAL save (4f2ba0 via 4f2fe0/4f3050). The editor relinks only on its own reorder/insert paths (`dialogue.rs:361-405, 519-520`; `build.rs:911 place_in` only places). A carried response whose neighbour changed in another plugin is not relinked (`build.rs:330-395` only reports it). Low risk; the game places by PNAM only.
4. **Two CELL writers** (2.4): the editor's cell order claims (`plugin.rs:210-215`) rest on 538f00; confirm 537e40 writes the same order.
5. Already matching and not changed: header flags 0x2420, deleted stubs, `DELE` as four zero bytes, XSCL kept as the file has it (`reference.rs:100-104`, a deliberate difference from the CS clamp and the drop of 1.0).

## 4. Ranked recommendations
1. Apply `r40_cs_names.tsv` (high rows first) in a naming pass; the vtable-slot pattern means names for a whole class family at once, with ~5 minutes of review.
2. Make `reference.rs` ignore ZNAM on read (item 1).
3. Settle 537e40 versus 538f00 and the disabled-reference storage question with one targeted read each.
4. Name the object-window/cell-view helpers (2.6) and the Land/PGRD/Creature/Region loaders (2.1) in the next pass.
5. Decide whether the text-table import/export is wanted (item 2).
