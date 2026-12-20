# r41: record loaders, dialogue export, object window helpers, CELL writers, initially disabled references

Programs: `/TES Construction Set.exe` (CS), `/Morrowind.Original.exe` (game). Read only; no endpoint that changes a program was called (only decompile, read_memory, search, listing). Names: `r41_cs_names.tsv` (18 rows: 17 CS, 1 game; 9 high, 9 medium).
Method note: the xref and byte-search endpoints were not reachable in this run, so vtable slots were found by reading the vtable bytes and decoding the jmp stubs by hand.

## 1. Which CELL writer SavePluginFile reaches (item 3): both, by case. High.

SavePluginFile 0x501f10 writes every cell through DecideDeletedRecordSave 0x4fd1d0. That dispatcher calls a virtual on the cell: slot +8 for a form that is live and not deleted, slot +0x10 (the "stub for a record loaded from a file" slot) when form flag bit 0 is set. The CELL vtable is at 0x676084 (read from memory): slot +8 is stub 0x402702 which jumps to 0x537e40; slot +0x10 is stub 0x40114f which jumps to 0x538f00. (Confirms r3's "CELL overrides the stub slot".)

| | 0x537e40 (slot +8, cells made in this session, flag bit 0 clear) | 0x538f00 (slot +0x10, cells loaded from a file, flag bit 0 set) |
|---|---|---|
| record header flags | form flags AND 0x2420 | 0 (no header flags at all) |
| deleted cell | returns without writing anything | writes DELE (4 bytes, 0) right after NAME |
| skip rule | writes nothing when the cell is not modified, the plugin is not a master, and no reference or moved record in it belongs to this plugin | none of its own (the dispatcher already filtered) |
| references written | those the reference check accepts in "new" mode: not deleted, and from this plugin or modified | only references with the modified bit (bit 1), not deleted-new, and not on the two special base objects (DAT_006d5664/68) |

Subrecord order is otherwise the same in both (high; both decompiled):
1. NAME: the cell name; an exterior cell named "wilderness" or equal to its region's name is written as an empty string (a single NUL).
2. (DELE, only in 538f00.)
3. DATA, 12 bytes: flags dword (bit 0 interior and bit 0x80 "behaves like exterior" recomputed from the live cell), grid x, grid y.
4. If the cell is exterior or has the 0x80 flag: RGNN (region id) when a region is set, then NAM5 (4 bytes, map colour) only when the cell's own flag 0x40 is set. Otherwise (plain interior): WHGT (4 bytes) then AMBI (16 bytes: ambient, sunlight, fog colours, fog density).
5. Moved references (skipped when the data handler flag at +0xb0c8 is set): per record MVRF, then CNDT (8 bytes) for an exterior destination or CNAM (name) for an interior one, then the whole reference block.
6. Persistent list (cell+0x30): each reference block.
7. Temporary list (cell+0x40): references whose base object has flag 0x400, or that are teleport doors (unless the ini key NoPermanentTeleportDoors is set), are written here as persistent; the rest are only counted.
8. NAM0 (4 bytes, the count of the remaining) when that count is not 0, then those references.
Reference block (WriteCellReferenceBlock 0x5386e0, high): FRMR, NAME, UNAM (if form flag 0x2000), XSCL (if not 1.0), owner (ANAM/BNAM or CNAM/INDX), XSOL, XCHG, INTV+NAM9, DODT then DNAM, FLTV/KNAM/TNAM, ZNAM (if form flag 0x800), then DATA (24 bytes) or, for a deleted reference, DELE (4 bytes). Same as q1_save.md.

## 2. Initially disabled references (item 4). High.

> **Correction (2026-12-20).** The reading below holds (the writer, both loaders, presence as the whole signal), but
> its name was wrong: nothing here shows a Construction Set control that sets flag 0x800, and calling `ZNAM` the CS's
> "initially disabled" went beyond the note. MWSE's IDA names 0x800 `RecordFlags_Disabled`; the reference dialog
> (`ReferenceData::DialogProc` 0x41ef80) has no such box that anyone has found; UESP says it "may only be possible via
> scripting"; greatness7 (`tes3`'s maintainer) calls `ZNAM` .ess only, a save's disabled flag. OpenMW's `CellRef`
> loader has no `ZNAM` case: it ends the reference before `DATA`, and `Cell::getNextRef` then stops reading the
> cell's references. So Wraithguard reads and keeps `ZNAM`, never sets it, and Verify warns of it. Two checks are
> open: `PLAN.md` section 1, row 13. Section 5 item 1's "Fix" is done as reading and keeping only.

- Disabled is stored only as the subrecord ZNAM inside the reference block, not in any header: references have no record header, they are subrecords of the CELL.
- CS writer (0x538d15, bytes read): when form flag 0x800 is set it writes ZNAM with 1 byte whose value is 0 (the byte is explicitly cleared). Placement: after the trap/key block (TNAM) and before DATA/DELE.
- CS loader 0x5369f0: a ZNAM chunk calls SetReferenceDisabledFlag(ref, true) (0x547bb0) and reads the single byte into a scratch variable that is not used.
- Game loader (Morrowind.Original.exe 0x4de380, case 0x4d414e5a): SetReferenceDisabledFlag(ref, true) (0x4eee10), then reads 1 byte and discards it.
- So both programs read it; presence of the subrecord is the whole signal, its value is ignored. r40's claim that "no reader compares ZNAM" was wrong (it searched for a PUSH; the readers use a switch). r13 already knew the readers clear the flag first, then ZNAM sets it.
- The header flag 0x800 of a CELL record is not what the game uses for a reference; the CS mask 0x2420 is for whole forms (deleted, persistent, blocked) and has no bearing here.

## 3. Loaders and dialogs (item 1)

Shared vtable layout confirmed on Creature (vtable 0x6738a8: slot +4 load, +8 save) and on CELL (0x676084).
- Creature: load 0x4bb650 (2269 bytes, high: contains "The name for Creature '%s' exceeds 23 characters" and the type-name mismatch messages), save 0x4bb310 (641 bytes, high: ComputeRecordHeaderFlags, writes subrecords and the AI/travel/NPC-item lists). Dialog proc GUESS_HandleCreatureDialogMessages 0x425560 already named.
- Birthsign: load 0x47f9d0 (high; decompiled): form tag BSGN; NAME id (32), FNAM display name, TNAM texture, DESC description (allocated), NPCS spell ids (32 bytes each, appended), DELE. Save 0x47f890 already named. Constructor 0x47f6c0, dtor 0x47f7b0 (medium). Dialog 0x47fe00 already named.
- Region: load 0x4957d0 (high; decompiled): REGN; NAME (32), FNAM (display name; falls back to the id when empty), WEAT (read as a 10-byte block), BNAM (sleep creature id, allocated), CNAM (4-byte map colour), SNAM (33 bytes, id + chance, sound looked up, "Could not find sound '%s' in load for region '%s'." when missing), DELE; afterwards a check warns "Weather Chances do not total 100 percent". Save 0x495600 (medium, not decompiled), constructor 0x4953e0, dialog 0x496220 already named.
- PGRD: load 0x5517b0 (high; decompiled): DATA of 44 bytes (x, y, granularity?, point count at +0x1e) or the older 12 bytes; PGRP = 16 bytes per point (x, y, z, auto flag, connection count); PGRC = all connections as 32-bit point indexes, each point takes its count's worth. Full load happens only for the active plugin (4f6f00 true) or in merge mode; for masters only the offset is kept (below). Save 0x5514b0 already named.
- LAND: LoadLandRecord 0x50ec00 already named. The two passes 0x503a40 (LAND) and 0x503b50 (PGRD) walk a file's forms and record where each cell's LAND or PGRD lives (file offset plus the file's pair at +0x280/+0x284), reading only INTV (land) or DATA+NAME (path grid) first; the cell is found by grid, or by interior name for path grids. So master land and path grids are lazy loaded in the CS (medium; the lazy use of the offsets was inferred, not followed). 0x50f620 (called from the plugin load driver, references the two passes) is not named: it looks like the plugin-wide pass that triggers them (low).
- Dialogue export 0x4e84b0 (medium-high): for one topic walks its INFO list; first rewrites each INFO's previous/next ids, then (all INFOs, or only modified ones when the third argument is set) writes one tab-separated row per response through the writer's virtual slot +0xc: info id, previous id, next id, topic type name (table 0x6a58e8: Topic, Voice, Greeting, Persuasion, Journal), topic name, speaker id... order: speaker text columns for response text (blank for journals), disposition/index, rank, sex (blank when -1), PC rank, speaker, race, class, faction ("NO FACTION" when -1), cell, PC faction, sound file, six filter conditions (each as function/type, operator, value), and for journals "Q%d%d%d" quest flags (bits 6 and 8 of the INFO flags). Banner "Exporting %s" is posted to the status line.
- Dialogue export driver 0x4e90c0 (high): opens the export file (mode 1, or mode 2 for modified-only, buffer 0x2800); reads [General] ExportDialogueWithHyperlinks from Morrowind.ini and, when 0, strips hyperlinks first through 0x4f3f90 (the same call SavePluginFile makes); writes journal topics (type 4) first, then three fixed special-topic arrays (table at 0x6a5a08), then ordinary topics (type 0); closes the writer.

## 4. Object window and cell view helpers (item 2) - partial

Read: 0x4360a0 (cell view dialog proc, named), 0x43b6f0 (object window proc, named), 0x43c330 (FormatObjectWindowColumn, 6.9 KB, named; calls ClassifyArmorWeightClass for the armour column). Newly read, 0x436af0-0x437c78 (all medium):
- The usage lists (two list controls, ids 0x665 and 0x666): 0x436af0 fills display text. Control 0x665 (objects): column 0 the 4-letter form type, column 1 the id, column 2 a number from the object's virtual +0x1c. Control 0x666 (cells): column 0 cell name, column 1 "x, y" or "Interior", column 2 a count stored beside the cell. Sort 0x436d80: key = column*2 + descending bit; name and grid text use case-insensitive compare, count compares numerically.
- Text search: 0x4370c0 lowers the pattern and substring-searches: GMST strings whose name starts with 's', classes (description, id, name), races (description, id, name), factions (name plus the ten rank names), birthsigns (description, name, texture), spells, and all objects (books also search their text; objects search id, name, script id). 0x4378d0 drives it: scripts by source text into list 1; dialogue (topic name, each response's text/result text, speaker, cell, filter arguments) into list 2 as topic-with-matching-infos groups; everything else through 0x4370c0 into list 3; returns true when any list has a hit. This is the Search/Find-text dialog; none of it exists in Wraithguard.
- 0x435b80 (dialog proc, 1 KB) creates the cell view usage window and calls the cell list formatter; not read in detail. Columns for the main cell view and drag and drop were not reached in this run (no strings or vtable evidence read); filters of the object window remain unread. Do these next with the xref endpoint.

## 5. Differences from Wraithguard's editor, ranked

1. ZNAM / initially disabled (high, data loss). `gardenfell-tes3/.../reference.rs:93-96` ignores ZNAM on read (its comment says neither exe reads it back; wrong, both do, and presence means disabled) and `reference.rs:255` test only checks it is passed over. A reference disabled in the plugin therefore loses the state when Wraithguard rewrites that cell. Fix: read ZNAM into a `disabled: bool`, write ZNAM (1 byte, 0 like the CS) after TNAM and before DATA/DELE when set, correct the comment. Not a header-flag issue.
2. CELL header flags (medium, to verify in code). For a cell loaded from a file the CS writes a header flags word of 0 and expresses deletion only with DELE after NAME; for new cells the 0x2420 mask applies and deleted ones are omitted. Check `plugin.rs` cs_layout so a deleted master cell is not given header flag 0x20 plus DELE.
3. Reference filtering when re-saving (medium). The CS writes, for loaded cells, only references with the modified bit and not the two special bases; the reference-skip rules differ from "write all". Wraithguard rewrites references from its own model; keep as is unless parity of a re-save of an untouched master cell matters.
4. No text search across scripts, dialogue and records (0x4378d0): feature gap, listed fields above.
5. No dialogue text-table export/import (0x4e90c0, 0x4e84b0, with r40's per-record import/export): feature gap; the row layout above and the hyperlink ini key are enough to build it.
6. Lazy land/path-grid loading: only matters for load speed.

## 6. Open items
- Object window filters, columns beyond FormatObjectWindowColumn, drag and drop, cell view columns: unread (tooling limit this run).
- 0x50f620 role; SaveRegionRecord 0x495600 and ConstructRegion body not decompiled.
- Land loader LoadLandRecord 0x50ec00 and PGRD tag order were already known; not re-read.
