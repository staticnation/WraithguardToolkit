# Q1 (rest): how the CS saves a plugin vs Wraithguard's Build patch

Evidence is in `/TES Construction Set.exe`. Names are in my own words; addresses are the Ghidra ones.

## (a) Order of records written
The save driver is FUN_00501f10. It logs "Begin Saving...", writes the HEDR with FUN_004f62b0, then saves in fixed phases. Each phase is named by a log string (0x6bd7b8-0x6bdb8c).

1. HEDR / TES3 header.
2. "SAVE gamesettings": the fixed GMST table (the pointer array at +0x10..+0x17d4).
3. "globals and classes": GLOB list, then CLAS list.
4. "factions": FACT.
5. "races and sounds": RACE list, then (after a mode toggle at 0x573890/0x5738a0) the sound list.
6. "skills and magiceffects": the 27 SKIL entries, then the 143 MGEF entries, both in fixed index order.
7. "scripts and regions": SCPT list, then REGN list.
8. "birthsigns and StartScripts": BSGN, then SSCR.
9. "Land Textures": LTEX. Each one's INTV index is renumbered on the way out (counter DAT_006d3160), so texture indices are rewritten in save order.
10. "the spells" / "all objects": three passes over the data handler's object lists.
    - In merge mode only, the special forms (FUN_00507990) go first.
    - The +0xc list is written next.
    - The +8 list's non-special forms follow.
    - Inside these lists the order is the list's own (creation/load insertion order). It is NOT grouped by type or sorted by id. I could not resolve which list holds which record types, because Ghidra dropped the `this` pointers.
11. "Sort Cell List": merge mode only (see below).
12. "SAVE all Cells and Refs": every CELL, with its references. After each CELL it writes that cell's landscape (LAND) record when it has one, and then its path grid (PGRD) record when it has one. Land and path grid are therefore interleaved per cell, not written in blocks.
13. "sound gens": SNDG.
14. "SAVE dialogue": journal topics (type byte 4) first, then all other topics. Each DIAL is followed immediately by its INFOs.
15. Close the TES file and write the header counts.

Cell sort (FUN_00500550, merge mode only): interior cells first, sorted by name case-insensitively. Exterior cells follow, x-major then y ascending. A normal save does no sort and writes the cell list in its held order.

Overall: the CS writes by type group, DIAL/INFO last and CELL (with LAND/PGRD) just before them. Wraithguard does not.

Wraithguard (`build.rs:build_records` ~950-1120) emits records in this order:
- carried records from an earlier patch;
- selections in queue order;
- merges (a merged response is placed into its topic block);
- new records;
- ref-edit cells appended at the end.

There is no type ordering. Topic blocks are kept together by `place_in` (`build.rs:825`). `inplace.rs` keeps the file's own order, replaces a record in place, puts a response into its topic block and appends everything else at the tail. Both then go through `records_bytes`.

Matches: topic blocks (DIAL then its INFOs).
Differs: no GMST/GLOB/.../CELL/DIAL grouping. Morrowind does not require it, because the engine indexes records by type while loading. It only matters for tools that assume a strict order, and for the SCPT-before-dependents and LTEX-index behaviour.

## (b) How a CELL is written (FUN_00538f00)
Subrecord order:
1. `NAME`: the interior's name. For an exterior with no custom name the buffer is empty; otherwise the grid or region name.
2. `DELE` (4 zero bytes), only if the cell is deleted.
3. `DATA` (12 bytes: flags, gridX, gridY). The interior bit is recomputed, and bit 0x80 is set from the "behave like exterior" test.
4. If exterior, or interior with the 0x80 flag: `RGNN` (region, if set), then `NAM5` (map color, 4 bytes) only if the form has the map-color flag (0x40). Otherwise (a plain interior): `WHGT` (float) and then `AMBI` (16 bytes). As decompiled, a 0x80 interior therefore gets RGNN/NAM5 and no AMBI. I did not check this against data.
5. Moved references: `MVRF`, then `CNDT` (8 bytes, the destination grid), written before any FRMR. They are skipped when the data handler flag at +0xb0c8 is set. If the destination is an interior it writes `CNAM` (cell name) instead of CNDT. The moved ref's own FRMR block is then written through the ref writer.
6. Persistent references, written before NAM0. These are refs whose base object has the persistent flag 0x400, plus teleport doors, unless the ini key `NoPermanentTeleportDoors` is set.
7. `NAM0`: always written, 4 bytes, when at least one non-persistent ref remains. It is written once, right before the temp refs. The value is the count of temp refs, computed by a counting pass before writing, and is omitted if the count is 0.
8. Temp references.

Reference block (FUN_005386e0). The FRMR dword has the master-index byte remapped through the load order. A new ref gets the next number from the cell's counter at +0x13b*4. The order is:
`FRMR`, `NAME`, `UNAM` (1 byte, 0, if flag 0x2000), `XSCL` (if scale != 1), owner (`ANAM` NPC owner / `BNAM` global / `CNAM` faction / `INDX` rank), `XSOL`, `XCHG`, `INTV`, `NAM9`, `DODT` then `DNAM` (destination cell, interior only), `FLTV`, `KNAM`, `TNAM`, `ZNAM` (1 byte, if flag 0x800), then `DATA` (24 bytes) or, if the ref is deleted, `DELE` (4 bytes) in place of DATA.

Wraithguard (`cell.rs:150-200`, `reference.rs:101-160`): NAME, DATA, RGNN, NAM5, WHGT, AMBI, DELE, then per ref [MVRF+CNDT], FRMR and the ref run. The ref run is NAME, UNAM, XSCL, ANAM, BNAM, CNAM, INDX, XSOL, XCHG, INTV, NAM9, DODT/DNAM, FLTV, KNAM, TNAM, then DATA or DELE.
- Matches: the reference run order is the same, DELE replaces DATA the same way, and MVRF/CNDT precede the FRMR.
- Differences:
  - CS puts DELE right after NAME. Wraithguard writes it after AMBI. Harmless: the reader is tag-driven.
  - CS writes WHGT/AMBI only for plain interiors and RGNN/NAM5 only for exteriors and 0x80 interiors. Wraithguard writes whatever fields are set.
  - NAM0: `cell.rs:180-188` writes NAM0 before the first `temporary` ref, with the count of the rest, and writes none if no temporary ref exists. The same as the CS, except that the CS decides persistence from the base object (0x400) or a teleport door, and Wraithguard trusts the `temporary` flag the file had (a design choice noted in the code comment; `Cell::sort_references` and `Reference::persistent` implement the CS rule).
  - ZNAM: I decompiled it as written when flag 0x800 is set. Wraithguard's reference writer shows no ZNAM line in the part I read; check that the "disabled" bit round-trips (`reference.rs` ~100-160).
  - CS drops a scale of 1 and a count of 1 (renumbering/cleaning). Wraithguard keeps the file's value on purpose.

## (c) Deleted records and header flags
Record header flags (FUN_00547c50): `form flags & 0x2420`, so only deleted 0x20, persistent 0x400 and blocked 0x2000 are written. Every other in-memory flag is dropped.

How deletion is written (FUN_004fd1d0 decides, FUN_00547550 is the stub writer):
- A deleted form that is new to this file is not written at all.
- A deleted form that came from a loaded file (flag bit 0) is written as a stub with header flag 0x20:
  - NAME (id) + `DELE` for GLOB and most id-keyed records;
  - `INDX` + `DELE` for SKIL and MGEF;
  - NAME + `DATA` (1 byte) + `DELE` for DIAL;
  - for INFO (and SSCR) the normal body, then `DELE`. For INFO that body is `INAM`, `PNAM`, `NNAM`, then `NAME` (the text, or the literal string "EMPTY" when empty).
- `DELE` is 4 zero bytes everywhere.
- Records with their own save routines also emit `DELE` in place when flag 0x20 is set: LTEX writes `DELE` first and then its normal subrecords; CLAS and the others at 0x495bd0/0x50cff0/0x47f890 do the same, DELE first and then the whole body.
- Cell: NAME, DELE, then the full cell (see above).
- Reference: full record, `DELE` instead of `DATA`.

Wraithguard: `Out::dele()` (`types/mod.rs:362`) appends `DELE` last when the flag is set, and the record is otherwise written in full (INFO too, `dialogueinfo.rs:236`). Flags are written as they were read, not masked. Deleting a record only this file has takes it out of the file (`inplace.rs`, `only_own`), which agrees with the CS omitting new deleted records. Where another plugin has it, Wraithguard writes the full deleted record, where the CS writes a stub.
- Match: DELE bytes, flag 0x20 and the ref/cell behaviour.
- Difference: a full body behind DELE. The engine ignores the body, so this is safe; the stub is simply smaller.
- Possible risk: unmasked flags. A record read with extra bits (0x10/0x2/0x8000) writes them back. The CS never writes them.

## (d) INFO within a DIAL (FUN_004f2ba0, DIAL save)
- Writes DIAL: NAME, DATA (1 byte), end record. Then it walks the topic's INFO list in its held order.
- Before each INFO it recomputes the INFO's `PNAM` (previous id) and `NNAM` (next id) from the list neighbours (FUN_004f2fe0 and FUN_004f3050), so the chain is regenerated at every save and cannot go stale.
- It writes each INFO through the normal dispatcher.
- The topics "Initial" and "General" get an extra flag set before saving.
- INFO body (FUN_004ee6c0): `INAM`, `PNAM`, `NNAM`, `DATA` (12 bytes), `ONAM`, `RNAM`, `CNAM`, `FNAM` (a "FFFF"-style 5-byte string when the faction is the any/-1 marker), `ANAM`, `DNAM`, `SNAM` (only if type == 1), `NAME` (text, character-cleaned), the `SCVR` filters (each followed by `INTV` or `FLTV`), `BNAM` (result script, not for journal type 4), then `QSTN`/`QSTF`/`QSTR` (1 byte each, from flags 0x40/0x100/0x200).
- Journal topics (dialogue type 4) are written before all other topics.

Wraithguard: `dialogueinfo.rs:208-236` writes INAM, PNAM, NNAM, DATA, ONAM, RNAM, CNAM, FNAM, ANAM, DNAM, SNAM, NAME, QSTN/F/R, SCVR filters, BNAM, DELE. Compared with the CS:
- BNAM and the quest flags are in a different order from the CS (CS: SCVR, BNAM, QST*; Wraithguard: QST*, SCVR, BNAM). The order is harmless to the game. Wraithguard's SCVR order matters, because filters are indexed by their first byte.
- Wraithguard does not regenerate PNAM/NNAM from list order. It keeps the ids it holds. `build.rs:place_in` inserts a response by its `prev_id`, and `inplace.rs` places a response "after the response its prev_id names" (insert_info). So a new INFO's PNAM is right but its neighbour's NNAM (the response it now precedes) may not be re-pointed. I did not read the whole routine. This is the main real-risk difference: the CS fixes every neighbour link on save.
- Wraithguard never reorders journal topics first. The engine does not need it.

## Ranked recommendations
1. After placing or removing an INFO in `build.rs:place_in` / `inplace.rs` (the topic-block rebuild), rewrite the PNAM/NNAM of the neighbours (and of the response being moved) so the chain matches the written order, as the CS does at every save (FUN_004f2ba0). Check `inplace.rs` after the block is "put together anew" for whether it does this already.
2. Mask record flags on write to 0x2420 (deleted, persistent, blocked) in `Out::new`/`finish`, or at least in the build paths (`build_records`, `cell_patch_record`), to match the CS header.
3. Make sure a deleted record taken from another plugin is written as DELE plus the full body only when it must be. The CS stub (NAME+DELE, INDX+DELE for SKIL/MGEF) is the safer reference form: it avoids a stale body overriding nothing and shrinks the file. Low priority.
4. In `cell.rs:to_raw`, optionally match the CS cell order (NAME, DELE, DATA, RGNN/NAM5 or WHGT/AMBI). Low value; the readers do not care.
5. Optionally sort the written records in groups (GMST, GLOB, CLAS, ... CELL, DIAL) on a fresh patch (`build_records`), so strict tools see the CS layout. Skip for in-place edits, which should keep file order.
6. Confirm the reference writer emits `ZNAM` for a disabled-initially ref (the CS writes it from flag 0x800) and `UNAM` for a blocked one.

Uncertainties: which of the +8/+0xc object lists holds spells vs all other forms; the exact meaning of cell flag 0x80 (interior RGNN case); that bit 0 of the form flags means "loaded from a file"; the name of the sound-list loop.
