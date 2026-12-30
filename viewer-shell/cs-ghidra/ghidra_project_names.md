# The Ghidra project: names and maps

This file covers the Ghidra project itself rather than the behaviour of the programs: which programs it holds, the
naming passes and their counts, how much of each program carries a role name, the rules used to import names from
MWSE, MWSE's IDA database and Greatness7's "Astra" database, local variable names, the address maps of both programs,
the pointer, vtable and UI-id tables, the names found to be wrong and the verdicts on them, and the name tables kept in
this folder. Behaviour found while naming is given only briefly here; the topic files for combat, magic, AI and so on
hold it in full.

Each fact ends with [status; sources]. Status: settled (read in the program, high confidence), corrected (a later
round overturned an earlier claim; the fact given is the current one), open (not settled: medium or low confidence,
inferred, or unread). A source like r58_open §7 is section 7 of archive/r58_open.md. Programs: the game means
/Morrowind.Original.exe (unpatched) unless /Morrowind.exe (the Code Patch build) is named; the CS is /TES Construction
Set.exe. Open questions are gathered in OPEN.md.

## 1. The programs and the naming rules

### 1.1 Programs in the project

- The project ("TES CS") first held `/TES Construction Set.exe`, `/Morrowind.exe` (the Code Patch build) and
  `/Morrowind.Original.exe` (the unpatched game, image base 0x400000, x86). Early passes (r39-r46) wrote names into all
  three; names for behaviour are read in the unpatched game. [settled; r42_game intro, METHOD.md]
- From r47 on, the working programs are `/CS-Ghidra/Morrowind.Original.exe` and `/CS-Ghidra/TES Construction Set.exe`.
  Beside them sit imports that are never written: `/MW/Morrowind.Original.exe` and `/MW/TES Construction Set.original.exe`
  (MWSE's IDA database; from 2026-12-21 `/MW/Morrowind.Original.exe` holds Greatness7's updated "Astra" IDB, with full
  variable names and unions turned into classes). The change tokens of the `/MW` programs were checked unchanged after
  later passes. [settled; r47_ida_names intro, r49_game_names intro, r57_names intro]
- The patched and unpatched game share their layout: every compared address has the same function start and callers,
  and the size matched for 24 of 27 sampled functions (the rest differ by a few bytes). `/Morrowind.exe` had 511 role
  names in app code when the Original had about 250. [settled; r42_game §0]
- The Code Patch changes 305 functions plus two added blocks (0x736200-0x737000, 3584 bytes; 0x7457b0-0x745ff9, 2121
  bytes); the list is `mcp_changed_functions.txt`. Outside those, behaviour read in either build holds for both.
  70 of the 207 names r42 carried from `/Morrowind.exe` sit on functions the patch changed; 0x5028a0 and 0x505770
  differ most. 0x50e588 (`SelectCompileAndRunScriptSlot`) is a function in `/Morrowind.exe` only. [settled; r42_game §0,
  r43_script §4]
- The `/MW` programs carry the Code Patch's cave labels at 0x736200 and 0x745900 on zero bytes, so those labels
  describe a Code Patch build's layout and can't be checked against the unpatched bytes. [settled; r47_review intro]
- The two Construction Set programs (ours and MWSE's `/MW` copy) have byte-identical code, so every function entry IDA
  knows is a plausible entry in ours. [settled; r49_cs_compare §3]

### 1.2 Naming rules

- `GUESS_` marks a role read with medium or low confidence; keep the prefix when applying such a name. Each early
  name has a one-line plate comment naming its note; the r39 rows' plate texts, which could not be written then, are
  in `r39_plates.tsv`. [settled; METHOD.md, r42_game §3]
- r42's confidence rule: high only where the name came from `/Morrowind.exe` without `GUESS_` on an unpatched
  function, or where the code or an error string was read in the Original; `GUESS_` carry-overs are medium; names
  resting on an earlier note without a re-read are medium or low. Rows marked "bytes differ" are functions the Code
  Patch rewrote and need checking against the Original body. [settled; r42_game §3]
- Where an address appears more than once in `names.tsv`, the later row is its name now. The old `FUN_` name sits
  beside each, so older notes still resolve. [settled; METHOD.md, r46_mwse intro]
- Priority of sources, highest first: Astra, then MWSE's IDA names, then MWSE/CSSE address names, then ours; Static
  asked that MWSE's names win because they map to MWSE's understanding of the game (2026-12-21). The bytes win over
  any label: such fixes carry status `renamed_fix` or `renamed_bytes`. [settled; r47_ida_names intro, r47_review intro,
  r49_game_names intro, r49_game_names §1, r57_names §Mislabels]
- Import rules (r47, extended in r49):
  - A generic name (`ctor`, `dtor`, `getName`, `SetAt`, `loadRecordSpecific`, `GetRTTI`, a single lower-case word, or
    `get/set/is/has` plus one word) gets a class prefix only when the export gives `Class::name` for that address or
    IDA types `this` (`__thiscall` with a typed `this`); otherwise it is skipped. [settled; r47_ida_names §Rules,
    r49_cs_compare §3]
  - Astra's `Class::name` is written `Class_name`, with every `::` as `_` (`ScriptHelpers_MACT_getFight`,
    `NiTexturingProperty_Map_dtor`). [settled; r49_game_names §2, r51_game_functions §Names]
  - IDA's `j_` is dropped; a thunk keeps `thunk_` on its target's name. Read `thunk_X` as "a thunk to X". In r51,
    functions Ghidra itself marks as thunks keep Astra's name without `thunk_`. [settled; r47_ida_names §Rules,
    r49_cs_compare §3, r51_game_functions §Names]
  - A name already used in the program gets `_2`, `_3` or `_<address>` (8 hex digits), e.g. `loadRecordSpecific_004c05c0`,
    `Creature_ctor_0049d410`. [settled; r47_ida_names §Counts, r49_game_names §2]
  - Skipped: placeholders (`sub_`, `FUN_`, `sg_init_sub_*`, `unknown_libname_*`), names starting `?`, characters Ghidra
    rejects, and in r51 also `crt_init_sub_*`, `iostream_init_sub_*` and `SEH_<address>`. Astra classes that are an
    `aliased_method` marker, an anonymous `$n` type or an `_or_` guess are not applied. [settled; r49_cs_compare §3,
    r49_game_names §2, r51_game_functions §Skipped]
  - `strict_mode=off` (or `false`) had to be passed to `rename_function`, because Ghidra's PascalCase naming gate
    rejects MWSE's names and refused the `NiPathController` swap. [settled; r49_cs_compare §3, r49_game_names §Method]
- r57's conventions: `_body` marks the rest of a function Ghidra split off; a plain name ending in an address
  (`getStringField34_00481330`, `zeroField0_00571900`, `getFloatFieldAC_004dcc50`) says only what the body does, and
  its class and the field's meaning are still unknown. [settled; r57_names §batch 1, §Batch 3]
- `ImportIdbData.java` overwrites function names, so the corrected names (the five MWSE fixes, the r57 mislabel
  renames) must be checked after any new run; it already put `isFemale` back on 0x5217e0 once. `ApplyLocals.java` does
  not touch function names. [settled; r49_locals §Applied, r57_names §Mislabels]

Sources: [r42_game](archive/r42_game.md), [r43_script](archive/r43_script.md), [r47_ida_names](archive/r47_ida_names.md),
[r47_review](archive/r47_review.md), [r49_cs_compare](archive/r49_cs_compare.md), [r49_game_names](archive/r49_game_names.md),
[r49_locals](archive/r49_locals.md), [r51_game_functions](archive/r51_game_functions.md), [r57_names](archive/r57_names.md),
[r46_mwse](archive/r46_mwse.md), [METHOD.md](METHOD.md)

## 2. The naming passes

### 2.1 Early passes from the notes (r39 to r46)

| Pass | What it wrote |
|---|---|
| Notes up to r38 (2026-12-07) | 802 function rows, 29 table labels, 86 parameter renames |
| r39 (2026-12-14) | 405 function rows (210 Original, 186 `/Morrowind.exe`, 9 CS; 22 created at addresses with no function) and 16 `confirmed` |
| r40 (2026-12-14) | 402 rows (224 CS, 108 `/Morrowind.exe`, 70 Original; 5 created: the Absorb handlers 0x4627f0-0x462cc0); a real name in place was kept |
| r41 | 25 (17 CS, 7 `/Morrowind.exe`, 1 Original) |
| r42 | 333 (302 Original, 31 CS, four correcting older CS names) |
| r43 | 150 Original (sky and weather, the script interpreter's helpers) |
| r44 | 67 (animation, NIF loading, cell and reference loading) |
| r45 | 152 (magic effect handlers and the player), 75 of them functions created at the effect handler table's entries 0x7884b0 |
| r45 classes | 319: the 87 NetImmerse block types' create functions and constructors, about 50 record and Mobile classes' constructors, destructors and first slots |
| r46 MWSE | 665 (632 renames, 33 thunks) |
| r46 classes | 243 (150 functions created: record loaders, savers and vtable slots) |
| r46 tables | 2512: the 1228 UI element id stubs created and named in both game builds, 56 CS dialog procs and menu command handlers |

[settled; METHOD.md]

- r40's CS file proposed 224 names (184 high, the rest medium), all on `FUN_` addresses; r42's game file 279 (109
  high, 156 medium, 14 low): 207 carried from `/Morrowind.exe` and 72 new, anchored on error strings, named neighbours
  and re-checked earlier notes. [settled; r40_cs intro, r42_game intro, r42_game §0]
- The r39 GUESS check: 40 `GUESS_` functions read, 30 confirmed, 8 corrected, 2 left medium (see section 7.1).
  [settled; r39_backlog §S16]

### 2.2 MWSE's address names (r46_mwse)

- MWSE and CSSE (GPL) name about 830 functions by address in the game (1.6.1820, our `/Morrowind.Original.exe`) and the
  CS. Only the address and identifier were taken, as facts. They were applied as authoritative names (no `GUESS_`)
  where the function had no real name; a 5-byte JMP stub became `thunk_<name>` and its target got the name. Placeholder
  identifiers (`fn`, `search`, `ctor` and the like) were skipped. The extraction lives on Static's computer
  (`~/gh/mwse_addrs.tsv`, `ext.py`). [settled; r46_mwse intro]
- Outcome by row status in `r46_mwse_names.tsv` (871 rows: 734 game, 137 CS): 632 renamed, 33 thunks renamed, 92 kept,
  59 conflicts (a real name of ours that differs), 33 addresses with no Ghidra function, 20 skipped as generic, 2
  duplicates. 131 of the renames replaced earlier `GUESS_` names (section 7.2). [settled; r46_mwse intro, r46_mwse_names.tsv]

### 2.3 Table pass (r46_tables)

The UI element id stubs, CS dialog procs and CS menu command handlers: see section 5.3. 2525 proposals (69 CS, 1228 for
each game program); every game row was "(no function)" when proposed, and the pass then created and named them.
[settled; r46_tables intro, METHOD.md]

### 2.4 MWSE's IDA names (r47_ida_names)

Copied by address from `/MW` into the two `/CS-Ghidra` programs; nothing was written to `/MW`; both saved. A function
is paired when the same address is a function in both programs. [settled; r47_ida_names intro, §Counts]

| | CS | Game |
|---|---|---|
| Unnamed functions (`FUN_`, `thunk_FUN_`, `GUESS_`) given the IDA name | 5180 | 4279 |
| Our own names replaced by the IDA name | 574 | 2347 |
| Our name kept (same name, or a generic IDA name with no typed `this`) | 52 | 297 |
| Skipped: IDA name is a placeholder | 3890 | 4401 |
| Skipped: generic IDA name with no typed `this` | 697 | 824 |

- 235 CS and 232 game names already existed elsewhere in the program and took `_<address>`; most are one IDA name used
  at several addresses. [settled; r47_ida_names §Counts]
- `r47_ida_names.tsv` lists each of our names replaced (2921 rows, `renamed`) and each kept (349, `kept ours`), with
  the IDA name beside it: read it to follow the older notes (r30-r46), which use our old names. `names.tsv` has the 2921
  replacements appended (status `renamed_ida`). The 9459 unnamed functions that took an IDA name are not listed one by
  one; their names can be read from Ghidra (`find_functions`). [settled; r47_ida_names §Files]

### 2.5 The CS from MWSE's IDA (r49_cs_compare)

Counted against the IDA-named functions of the updated `/MW` CS (22,433 listed, 20,750 with a non-placeholder name):

| Result | Count |
|---|---|
| Functions in ours before / after (both include 289 externals) | 10,863 / 22,541 |
| Functions at IDA entries ours lacked, now present and named | 11,518 (7,198 created directly; 4,320 appeared as callees and were renamed from `FUN_`) |
| Created with no name (IDA's name a bare generic with no class) | 165 |
| Existing `FUN_`, `thunk_FUN_` or `GUESS_` given the IDA name | about 770 (678 first pass, 295 second, overlapping) |
| Our `T_name` names re-qualified with the export's class | 44 |
| IDA names left unapplied (generic, no class; or mangled) | 183 |
| IDA mislabel corrected from the bytes | 1 (0x4d3590) |

- Class qualifiers came from the Dec 5 export `exports/ConstructionSet/functions.tsv` (3,131 addresses with
  `Class::name`), else from a typed `this` in the original's prototype, and only for a bare name with no underscore.
  [settled; r49_cs_compare §3]
- Class audit: where ours was `<this-type>_<name>` but the export names another class, the export won (44 names, e.g.
  `RecordHandler_saveAutoBackup` to `RecordsHandler_saveAutoBackup`, `thunk_CreatureBase_getSoundId` to
  `thunk_Creature_getSoundId`, `thunk_undefined4_setOffset` to `thunk_vec3_setOffset`). [settled; r49_cs_compare §3]
- 0x47e0d8 was not created: it lies inside an existing function body. [settled; r49_cs_compare §3]
- The five names r47 flagged (0x531d70, 0x5217e0, 0x440820, 0x440870, 0x4a6b70; game addresses) were not touched in
  the CS pass. [settled; r49_cs_compare §3]
- The 33 MWSE addresses r47 left without a function are among those created, with the slot 1 record loaders that lived
  at IDA entries; r46's table A/B/C names were unchanged. [settled; r49_cs_compare §4.4]
- Written to `/CS-Ghidra/TES Construction Set.exe` only. About 12,500 changes are not listed one by one; `names.tsv`
  carries the 11 rows of `r49_cs_names.tsv`. After the pass about 1,590 `FUN_`, 205 `thunk_FUN_` and 4 `GUESS_` names
  remained. [settled; r49_cs_compare §3]

### 2.6 Astra into the game (r49_game_names)

Astra (Greatness7's IDB, imported into `/MW/Morrowind.Original.exe` on 2026-12-21) takes priority over every earlier
MWSE source. Its class-qualified export is `decomp/mw/Output/functions.tsv`; `decomp/mw/exports/Morrowind/functions.tsv`
(Dec 5) is the r47-era baseline. Only `/CS-Ghidra/Morrowind.Original.exe` was written: 1099 changes, 12782 to 12806
functions, saved. [settled; r49_game_names intro]

| Task | Changes |
|---|---|
| The five confirmed MWSE mislabels | 5 renamed (`renamed_fix`) |
| Namespace audit: our `<Type>_name` differs from Astra's class | 108 renamed |
| Namespace audit: bare generic name, class added | 116 renamed |
| Namespace audit: unnamed in ours, generic Astra name given its class | 626 named |
| G7 delta: renamed since r47 | 158 renamed (`renamed_g7`) |
| G7 delta: new names for functions unnamed in ours | 62 named (`renamed_g7`) |
| G7 delta: functions ours lacked, created and named | 24 created (`created_g7`) |

[settled; r49_game_names §Counts]

- Namespace audit (status `renamed_ns`): of 945 `<Type>_<name>` names, 791 already matched Astra's class, 108 were
  renamed (e.g. `MiscItem_ctor` to `Misc_ctor`, `KillCounter_*` to `PlayerKillStats_*`, `MobileActor_resurrect` to
  `MACT_resurrect`, `Creature_ctor` to `CreatureBase_ctor` at the base-record constructor), 1 was the Probe fix, 27
  `_claude_*` names went to the delta, 18 were left (Astra's class a `j_` thunk label equal to ours, `aliased_method`,
  `$n`, or `_or_`). Of 123 bare generic names (used three or more times, e.g. `getName`, `ctor_args`,
  `saveRecordSpecific`) at addresses where Astra has a class, 116 got it and 7 stay bare. Of 724 unnamed functions with
  a generic Astra name, 626 were named and 98 stay unnamed (no class or an anonymous one). [settled; r49_game_names §2]
- G7 delta: Astra differs from the Dec 5 export in 252 function names (plus one empty). 158 were our r47 names, renamed
  keeping our prefix (e.g. `Attribute_adjustCapSkill` to `Attribute_modSkillCapped`), including the `_claude_` names, the
  D3DX dispatch stubs, weather, DataHandler, Reference and TES3File renames, and the swapped `NiPathController` pair
  (0x744f60 now `ComputePathSpeed`, 0x744fd0 `ComputePathLength`). 62 were `FUN_`/`thunk_FUN_` (e.g. `ui_MenuJournal_*`,
  `ui_MenuMap_*`, `TES3WaterNVLake` helpers). 24 were created: `releaseScene` 0x4331b0, `updateMovementAndAnimation`
  0x523700, `createLightIfUnderLimit` 0x573fd0, nine `ui_Menu*` handlers, three D3DX dispatch stubs, the
  `ComputeMaxCurvature_Bezier`/`_TCB` pair. 3 are among the five fixes; 3 kept ours (0x441c40 `SetWeatherImmediate` for
  Astra's `switchWeather`, 0x5d6a10 `ui_closeJournal` for `closeOrReturnToPage`, 0x5eb760 identical); 2 needed no
  change. [settled; r49_game_names §3]

### 2.7 Astra's functions created in the game (r51_game_functions)

The functions Astra has at addresses where our game program had none (Static asked on 2026-12-21). Only
`/CS-Ghidra/Morrowind.Original.exe` was written and saved. [settled; r51_game_functions intro]

| | Count |
|---|---|
| Real-named functions attempted | 2723 (2713 from `/MW`, 10 only in the text export) |
| Created with `create_function` and named | 2692 |
| Already present as a discovered callee (`FUN_`), then named | 14 |
| Not created | 17 |
| Prototype set | 503 |
| Given a `_<address>` suffix | 2 |

- `get_function_count`: 13060 before, 15766 after (+2706); `find_functions` lists 12806 before and 15512 after; `/MW`
  stayed at 31037. No earlier name changed, the five r49 fixes included. 1129 of the new functions are `*_SEH`
  exception-handling stubs that Astra names after their parent. [settled; r51_game_functions §Counts]
- Skipped `/MW` functions: `sg_init_sub_*` 13200 (216 as `j_sg_init_sub_*`), `crt_init_sub_*` 1365,
  `iostream_init_sub_*` 836, `FUN_*` 341, `SEH_<address>` 70, `sub_*` 58, `j_nullsub*` 2, anonymous `$n`,
  `aliased_method` or `_or_` 25, generic with no class 2. The placeholder kinds only say which compiler stub sits there
  and can be added if wanted. [settled; r51_game_functions §Skipped]
- The 17 not created are MWSE `patch*` entries (where MWSE writes its patches): 7 on NOP padding, 4 on zero bytes, 6 in
  the middle of other code (TSV status `not_created_nop_padding`, `not_created_zero_bytes`, `not_created_mid_code`).
  [settled; r51_game_functions §Not created]
- Body ends (exclusive): 2554 of 2706 match Astra's text export; 152 differ: 128 `patch*` entries in or near patch
  space, and 24 others, 13 of which stop short because a function the program keeps separate starts inside Astra's
  range (e.g. `GUESS_ShowServiceRefusal` after `ui_clickBarter`, a small `FUN_` after several `NiRTTI_ctor_*`). Against
  the `/MW` Ghidra program's own ends only 80 differ (78 `patch*` entries by 2 bytes, `patchResetLipsync` by 16,
  `ui_MenuBook_onTakeBook` by 3). [settled; r51_game_functions §Body ends]
- `ui_MenuJournal_onClickTopic` 0x6361b0 first came out 1 byte long (disassembled one byte off); repaired (delete,
  clear flow, disassemble) and now ends where Astra says (`created_repaired`). [settled; r51_game_functions §Body ends]
- A prototype was set only where every type already existed and Astra gives a calling convention; skipped were the
  `*_SEH` stubs, prototypes with a missing type (mostly `UiElement`, `UIProperty`, `vec3`, `NiStream`, `NiRTTI`), none
  with no convention, and hidden-pointer struct returns. `this` stays `void*`; no types were imported. Library names
  are kept as `/MW` has them (some mangled). [settled; r51_game_functions §Names]
- The r51 rows are in `r51_game_functions.tsv`, not appended to `names.tsv`. [settled; r51_game_functions §Files]

### 2.8 Local variable names (r49_locals)

- Astra names local variables. The exporter in `decomp/mw/idb2ghidra` writes them to `decomp/mw/Output/lvars.tsv`;
  `decomp/mw/ghidra_scripts/ApplyLocals.java` applies them. The Ghidra MCP server has script execution turned off, so
  the script is run from the Script Manager. [settled; r49_locals intro]
- In the IDB, stack variables are members of each function's frame type; each member stores its distance from the
  previous one, so only a running sum gives the offset. All 12977 members still named `var_N` agree with it. There are
  93 register variables, nearly all a second copy of `this`; no Hex-Rays saved variable settings exist, so a register
  variable renamed only in the decompiler has nothing to transfer. [settled; r49_locals §Where]
- Exported: 5192 functions with a named local or argument, 6170 named stack locals, 8583 named stack arguments, 93
  register variables. [settled; r49_locals §Exported]
- Test run on a scratch copy of the game (headless, no MWSE import): 4734 stack locals applied (9 untyped), 1 register
  variable, 590 data types added under `/MWSE`, 0 conflicts; not applied: 4950 stack entries in functions that program
  lacks, 5068 arguments with no parameter at that offset, 66 register variables with no decompiler match, 26 in missing
  functions, 1 entry not below the return address. A second run changes nothing. In `combatWeaponStrike` 0x556f40,
  `scriptOp` 0x505770 and `activateMagic` 0x454a60 every local was applied (6, 24, 3). A one-in-twelve sample suggests
  about 92% of named stack locals are in functions the CS has; hand-set names there are kept and reported as conflicts
  (`--overwrite` replaces them). [settled; r49_locals §Test run]
- Applied 2026-12-22: Static ran `ImportIdbData.java` then `ApplyLocals.java` on `/CS-Ghidra/Morrowind.Original.exe`,
  and `ApplyLocals.java` on `/MW/Morrowind.Original.exe`: 6,169 stack locals and 1 register local in each, no types
  added; 0x556f40, 0x454a60 and 0x401060 show the names in both. The CS program was not given locals. [settled;
  r49_locals §Applied, r51_game_functions §Local names]
- What does not transfer: locals in functions Ghidra has not created; argument names where Ghidra's prototype has no
  parameter at that offset or already has a name; register variables the decompiler merges, splits or removes.
  [settled; r49_locals §Does not transfer]

### 2.9 The last unnamed functions and globals (r57_names)

Written 2026-12-22 into the two `/CS-Ghidra` programs only, both saved; names only (no types, prototypes, functions or
comments); every name read back. 2,945 names in all: `r57_names.tsv` has 2,352 of them (program, address, kind, old,
new, confidence, evidence; 1190 CS functions, 754 CS globals, 117 game functions, 291 game globals); the other 593 are
the game's runtime exit stubs. The rows are not appended to `names.tsv`. `GUESS_` names from this pass: 13 game
functions, 18 CS functions, 2 CS globals; the rest are high. [settled; r57_names intro, §Counts]

How the CS's 1,190 function names were reached:

| How | Count | Read one by one? |
|---|---|---|
| Runtime stubs that register or run an exit callback (`crt_atexit_sub_`, `crt_exit_sub_`) | 337 | no, by byte pattern |
| Small bodies whose bytes say all they do (`StubNoOp`, `constantZero`, `getField10`, `deleting_dtor`, `NiPointer_dtor` + address) | 276 | no, by byte pattern |
| NetImmerse and TES3 classes from vtables (section 5.2) | 239 | no, by rule |
| Matched to a named game function by its bytes, or by size and place beside a match | 196 | the weaker matches only |
| Read in the decompiler, with callers or strings | 142 | yes |

[settled; r57_names §How the CS's]

- The byte match: same length, at least 86% of bytes equal, the best candidate at least 5 points ahead, the differences
  being addresses; lower scores kept only with a second sign (the body agrees, or it stands beside a match). The score
  is in the evidence column. A name taken this way is only as good as the game's name. [settled; r57_names §How the CS's]
- Spot check of a random 20 (exit stubs left out): 19 held (0x443320, 0x4bb0d0, 0x4f6ec0, 0x4fe1e0, 0x501260, 0x527dd0,
  0x528210, 0x54e610, 0x56b9a0, 0x59e1b0, 0x5bdba0, 0x5bea30, 0x5bfce0, 0x5c62f0, 0x5c9cc0, 0x5cef00, 0x5d0cf0,
  0x60c420, 0x60f0c0; the larger 0x59e1b0 and 0x4bb0d0 at their start only). 0x5a6a40 `GUESS_NiDX8SourceCubeMapData_dtor`
  is a destructor of a class with a resource at +0x68, but the bytes don't say which class. [settled; r57_names §How the CS's]
- The game's 710 function names: 593 runtime exit stubs `crt_ios_base_Init_dtor_<object>` and `crt_Winit_dtor_<object>`
  (each loads a static object and jumps to an imported destructor; 42 were already so named; most of the "413 below
  0x660000" were these); 84 read one by one, 25 by byte pattern, 8 matched to named CS functions (segment and triangle
  distance code). [settled; r57_names §The game's 710]
- `ui_clickBarter_body` and six siblings: Ghidra split the body off each service button. 0x5beffa was our
  `GUESS_ShowServiceRefusal`, which described only its first part; it also opens the barter menu. [corrected;
  r57_names §The game's 710 over the earlier GUESS_ name]
- The CS's last 156 editor functions below 0x573000 were read in three batches of 52 (0x408e70-0x4a3880,
  0x4a3b00-0x529b50, 0x52b130-0x571a70), each with callers (through the jump thunks) and neighbours: 147 plain, 9
  `GUESS_`, with 48 thunks, 204 rows in `names.tsv`. Most have no caller (their thunk is unreferenced), so the name
  rests on the body and the class around it. Aids: the `RecordHandler` animation tables at +0x9b10-+0xaba4, the
  `DataHandler` flags from +0xb57c up, the spell failure sound strings, vtables (`SetAppCulled` for the water's hide and
  show), `BNAM` and `KNAM` in the NPC loader (head and hair setters), the cell writer's `NAM5` (map colour). A random
  10 held against the bytes: 0x49eb10, 0x4b23c0, 0x4b48e0, 0x4b4f00, 0x4fe200, 0x509580, 0x539480, 0x54b1a0, 0x552b60,
  0x571a70. [settled; r57_names §batch 1, §Batch 2, §Batch 3]
- Globals: CS 754 (344 IDA labels, 94 vtables by RTTI, 127 one-time guards `sg_init_guard_` in IDA's style, 126
  fields or elements of a named table or structure, 63 read from use); game 291 (133 guards, 141 fields or elements, 17
  from use). [settled; r57_names §Globals]

Sources: [r39_backlog](archive/r39_backlog.md), [r40_cs](archive/r40_cs.md), [r42_game](archive/r42_game.md),
[r46_mwse](archive/r46_mwse.md), [r46_tables](archive/r46_tables.md), [r47_ida_names](archive/r47_ida_names.md),
[r49_cs_compare](archive/r49_cs_compare.md), [r49_game_names](archive/r49_game_names.md), [r49_locals](archive/r49_locals.md),
[r51_game_functions](archive/r51_game_functions.md), [r57_names](archive/r57_names.md), [METHOD.md](METHOD.md)

## 3. Coverage: how much of each program is named

### 3.1 The CS

- At r40: Ghidra counted 9908 functions (289 external), 9619 real code: 1959 SEH unwind stubs `Unwind@...`
  (0x651c20-0x66xxxx); 56 CRT/import stubs at 0x62xxxx (16 named library); 7604 app code at 0x401000-0x61ffff, of which
  1838 `thunk_FUN_` plus 119 named stubs (the 0x401000-0x404a00 table is vtable/jmp stubs), 54 auto-named dialog procs
  (`lpDialogFunc_`, `lParam_`, `lpEnumFunc_`, `_PtFuncCompare_`: named by pattern, not role), 171 with a real or
  `GUESS_` name (89 plain, 82 `GUESS_`), 5462 still `FUN_`. So 171 of about 5650 non-stub app functions (3%) had a role
  name; counting thunks to a named body, 290 of 7604. [settled; r40_cs §1]
- By region at r40 (non-stub bodies, named/total): 0x42-0x45xxxx (dialog procs, prefs) 1-3 of ~25 each;
  0x4cxxxx-0x4exxxx object classes 3-7 of 175-260; 0x50-0x56xxxx 10-12 of 100-230; 0x46-0x4bxxxx (~850) 0-3;
  0x57-0x5axxxx (~725) none but 0x5ae080; 0x5b-0x61xxxx (~1900) none. [settled; r40_cs §1]
- After r49: 22,541 functions (289 external); about 1,590 `FUN_`, 205 `thunk_FUN_` and 4 `GUESS_` left. After r57:
  1,902 `FUN_`/`thunk_FUN_` became 555 (505 without thunks), and after the three last batches no `FUN_` function is left
  below 0x573000; 349 remain above it (library code), plus 2 `thunk_FUN_` whose targets are among them. The 50 thunks
  take their target's name once it has one. `DAT_` globals with a reference went from 1,072 to 563. [settled;
  r49_cs_compare §3, r57_names §Counts, §Batch 3, §What stays]

### 3.2 The game

- At r42: 11570 functions (254 external), 11316 real: 3214 SEH unwind stubs (from 0x727cb0 up), 7720 still `FUN_`, 88
  `thunk_FUN_`, about 40 named stubs/imports/CRT, about 250 named app functions at 0x401000-0x65ffff (69 `GUESS_`, 5
  auto). So about 250 of roughly 4700 app functions (5%) had a role name; r42's file would make it about 460 (10%).
  [settled; r42_game §1]
- Named share by 0x10000 bucket at r42 (`FUN_` left / named; approximate, about +-5): 0x40 203/4; 0x41 102/0; 0x42
  160/1; 0x43 117/0; 0x44 88/0; 0x45 140/3; 0x46 112/14; 0x47 150/12; 0x48 140/1; 0x49 177/5; 0x4a 212/6; 0x4b 148/0;
  0x4c 109/0; 0x4d 131/2; 0x4e 193/9; 0x4f 129/2; 0x50 128/8; 0x51 113/5; 0x52 122/35 (22%); 0x53 124/40 (24%); 0x54
  100/31 (24%); 0x55 88/36 (29%); 0x56 145/10; 0x57 92/21 (19%); 0x58 169/0; 0x59 71/2; 0x5a 62/0; 0x5b 75/0; 0x5c
  67/2; 0x5d 79/0; 0x5e 66/0; 0x5f 67/0; 0x60 73/1; 0x61 56/2; 0x62-0x6b 0 of about 1750; 0x6c 258/3; 0x6d 300/0;
  0x6e 338/0; 0x6f 341/0; 0x70-0x74 1008/0. Only the actor/AI/combat/projectile block 0x52-0x57 was well covered.
  [settled; r42_game §1]
- After r49 12806 functions (`find_functions`), after r51 15512 (`get_function_count` 15766). After r57: functions
  still `FUN_`, `thunk_FUN_` or `sub_` went from 1,754 to 1,045 (1,029 without thunks); below 0x660000, `GUESS_`
  included, from 413 to 17 (13 of them now `GUESS_`); `DAT_` globals with a reference from 1,154 to 710. [settled;
  r49_game_names intro, r51_game_functions §Counts, r57_names §Counts]

### 3.3 What stays unnamed

- Game, 1,029: 4 below 0x660000 (0x650360 releases two of the water's objects, 0x6567a0 serves its shaders, 0x657c50 is a
  method of the water's scene object, 0x53a1b0 is exception clean-up: r109_autoequip_shields_disabled_lists §6); the rest from 0x660000 up, mostly libraries. [open; r57_names §What stays]
- CS, 505 at r57's count: then 156 editor functions below 0x573000, since named in the three batches; 349 above it,
  library code. [settled; r57_names §What stays, §Batch 3]
- The CS render window procedure 0x45a3f0 is too large for the decompiler, so globals used only there were read from
  its instructions, and many are left. [open; r57_names §What stays]
- Unnamed globals: parts of the game's hand effect slots (0x7cefcc-0x7cf0f4), the particle and D3D state blocks,
  string tails. [open; r57_names §What stays]
- 0x7c6181 stays unnamed: it is not a variable but the second byte of the empty string, touched by inlined string
  copies; likewise other references one to eight bytes into a string (0x7b467d, 0x788758, 0x7b1774, 0x7ce6fc).
  [settled; r57_names §Globals]
- `/MW` has functions with no counterpart in ours: at r49, 5253 real-named ones at addresses where ours had no function
  (none new in Astra); r51 then created 2706 of the real-named ones and left the placeholder kinds. [settled;
  r49_game_names §3, r51_game_functions §Counts]

Sources: [r40_cs](archive/r40_cs.md), [r42_game](archive/r42_game.md), [r49_cs_compare](archive/r49_cs_compare.md),
[r49_game_names](archive/r49_game_names.md), [r51_game_functions](archive/r51_game_functions.md), [r57_names](archive/r57_names.md)

## 4. Address maps

### 4.1 The game

The names given are MWSE's or Astra's where a later round gave one; r42's own reading is kept in brackets where it
differs.

- **0x401000-0x41ffff, core and world**: stat objects, GMST getters, global scripts, game date, camera, the main frame
  loop `RunMainFrame` 0x41aaf0, start cell load. 0x4057e0 sets three dwords and 0x40a7e0 copies them (vector helpers);
  0x404630 and 0x40a880 are NetImmerse smart-pointer releases (decrement +4, virtual delete at zero); 0x408b30 and
  0x40cde0 are empty default virtual stubs; 0x40ff20 returns the player via world+0x5c (1739 callers;
  `WorldController_getMobilePlayer`). `_WinMain@16` is 0x416e10. [settled; r42_game §2, r46_mwse §replaced, r57_names §disc]
- **0x420000-0x42ffff**: window and display start-up (loader thread entry, display-mode filter), INI reads; `openBink`
  around 0x424cb0-0x424ee0. [settled; r42_game §2, r57_names §disc]
- **0x430000-0x44ffff, sky, weather, sun, fog**: weather manager; the per-frame driver 0x4100d0
  (`WorldController_updateEnvironmentLightingWeather`) calls ComputeSkyColor 0x43e000, ComputeAmbientColor 0x43ef80,
  ComputeSunColor 0x43f5f0, UpdateSunPosition, ComputeStarAlpha, ComputeLandFogDepth. 0x43ec20 is `updateClouds` and
  0x43ede0 `updateCloudVertexCols` (r42 had them as weather blend helpers, with 0x443290); 0x440c80 is the whole weather
  tick (`updateTick`), 0x441990 the hourly re-roll, 0x440af0 the underwater toggle, 0x440820/0x440870 enable/disable the
  sky, 0x442610 blends two weather colours, 0x444250 blends fog density by hour. [corrected; r47_mwse_ida §8, r47_review
  §Summary over r42_game §2]
- 0x4415e0 holds the moon texture load and "Weather %s texture not found" (r42); MWSE calls it `inactivateWeather`; it
  hides the sky nodes, then picks the current weather from the cell's region (r43's cell-entry reading), so MWSE's name
  covers only the first half. Ours fits (`EnterCellSetCurrentWeather`): it never turns the weather off. [settled;
  r109_autoequip_shields_disabled_lists §6, r42_game §2]
- **0x450000-0x46bfff, magic runtime**: the active spell list 0x454a60-0x455880; the effect-handler table 0x7884b0 with
  its handlers 0x45ff20-0x462cc0 (143 entries, ids 0-142; ids 17-21 and 22-26 share handlers); the resist roll
  0x517e40. [corrected; r47_review §Summary over r42_game §2, §4 (about 98 entries, ~35 named)]
- **0x46c000-0x4a0000, animation, audio, script support, archives**: root motion, footsteps, head tracking
  (0x46ba30-0x46f910); animation groups (0x470df0, 0x492c70); the text expression evaluator (0x478620/0x4790e0);
  warning/log (0x476e20, 0x477400); BSA lookup and path resolve (0x47a600-0x47a960, 0x493580-0x493dd0; 0x4936a0
  `BSALoader_findFile`); the mesh loader 0x47d0c0 (caller of the NIF loader 0x4083d0); the sound manager (0x48b000 per
  frame, 0x48c0d0 remove, 0x48c2b0 AddTmpSound); list helpers 0x47e360-0x47e7d0; the cell manager's builder 0x483620
  and the background cell loader thread 0x48fc90. [settled; r42_game §2, r46_mwse §replaced, r44_cells_names.tsv]
- **0x490000-0x4bffff, records and inventory**: equip/unequip 0x4958b0-0x496710; inventory add/remove 0x497cd0,
  0x499550; armor rating 0x4a0fd0-0x4a1120; race; faction reaction 0x4ad6c0-0x4ad7c0; spell cost 0x4aa700, 0x4aa950;
  dialogue INFO 0x4ae7a0-0x4b2f80 (conditions, response pick, hyperlinks, topics, voice); plugin chunk IO 0x4b6880 read,
  0x4b6ba0 write ("Write Error in TES file"). [settled; r42_game §2]
- **0x4c0000-0x4effff, world loading**: base animation files 0x4c27c0; land (index buffer, height query, layers
  0x4ca3c0-0x4cead0); leveled lists 0x4d0bd0; NPC record load 0x4d6350 (3157 bytes); body part pick; cell record load
  0x4dcbb0, 0x4de380; reference object methods and flags 0x4e4ce0-0x4eee10. The record I/O slots shared by item classes
  sit at 0x4ee930-0x4f1c50. [settled; r42_game §2, r45_classes §3]
- 0x4d51b0, which r42 read as a hint of the cell loader thread, is MWSE's `getThreadSafeStringBuffer`. [corrected;
  r46_mwse §replaced over r42_game §4]
- **0x4f0000-0x50ffff, script engine**: bind, read locals, evaluate conditions; `Script_execute` 0x5028a0; the opcode
  dispatcher 0x505770 (about 32-35 KB; jump table 0x50d648); actor getters 0x50f590-0x50f900. Script-case bodies are not
  Ghidra functions, so they need table labels rather than function names. [settled; r42_game §2, §4, r43_script §4]
- **0x510000-0x51ffff, spells and water**: active spell tick 0x514380, per-effect application 0x516d90, projectile
  spawn 0x5165b0, impact 0x5175c0, touch 0x517b40, the water plane 0x51bb30 (+0x51d790 node, 0x51e240 tiles).
  [settled; r42_game §2]
- **0x520000-0x55ffff, actors, AI, combat** (best covered); **0x560000-0x57ffff, player and projectiles** (the player
  controls 0x568910, 6 KB). [settled; r42_game §2, §4]
- **0x580000-0x5bffff, UI toolkit**: 0x581440 is the menu property lookup ("Menu Error: Memory pointer corrupt");
  0x581f30 is MWSE's `ui_setProperty` (r42: dispatches menu events); 0x581130, 0x581400, 0x581210, 0x5813c0, 0x582de0,
  0x583b60, 0x588980, 0x588be0 have 300-1250 callers each (element and property accessors); 0x58df10 is
  `ui_registerID`. [corrected; r46_mwse §replaced over r42_game §2]
- **0x590000-0x63ffff, menus and UI screens**: tooltip, dialogue, barter, inventory, journal, map, stats, enchanting,
  training, travel, rest, level up, load/save. Named at r42: 0x590d90 (`UI_displayObjectTooltip`), 0x595370
  (`ui_findMenu`, earlier guessed as the dialogue window), 0x5cd2a0 (`updateInventoryCharacterImage`, the paper doll),
  0x5ce130 (`ui_inventory_equipInventoryTileToPlayer`, earlier guessed as an inventory refresh). The UI id stubs fill
  0x593a40-0x64c150. [corrected; r46_mwse §replaced over r42_game §2; r46_tables §Table A]
- **0x64f000**: movie playback. [settled; r42_game §2]
- **Where the game's own code ends**: not at 0x660000. The water code runs on to 0x660fff (`PixelWaterCoupler`) and its
  static initializers through 0x661fff; 0x662000-0x665fff is a texture compressor (called from `compress_image_dxt`) and
  import thunks; 0x667000-0x692fff the Direct3D helper library with its image decoders (the IJG JPEG decoder among
  them, section 7.3); 0x693000-0x726fff NetImmerse; from 0x727000 the C runtime and exception handlers. r42 had put
  import tables at 0x650000-0x66ffff, left 0x670000-0x6bffff unread (inferring libjpeg/png/zlib there from strings at
  0x74c000-0x74f000), NetImmerse at 0x6c0000-0x6fffff and engine and CRT code at 0x700000-0x727bff. [corrected;
  r57_names §Where the game's own code over r42_game §2]
- NetImmerse anchors: 0x6c4460 is the NIF class registry insert (section 5.1); 0x6c3dd0 `ReadNifBlockByClassName`;
  0x6c2680 a material alpha flag setter; the 190-340-caller functions at 0x6c-0x6e are NiObject-style virtual stubs
  with no strings. [settled; r42_game §2, r45_classes §0]
- String areas (r42's read of the 521 error/debug strings): 0x74c000 libraries; 0x7746a4 DirectSound/music errors;
  0x775a34 UI and cursor; 0x7767xx boot, journal, archive; 0x785xxx renderer and screenshot; 0x7864xx sky load errors;
  0x788xxx spell and VFX; 0x789xxx animation, expression, warnings; 0x78a0fc cell loader thread; 0x78a420 sound lists;
  0x78a7c4 AI package init; 0x791aa8 animation group action; 0x791c14 worn list; 0x7920xx ownership and script lookup;
  0x792a34 enchanting. No string-to-function xref sweep was made in r42 (the harness did not expose `get_xrefs_to`), and
  r42's Morrowind.exe-derived rows were not each re-read in the Original. [settled; r42_game §5]

### 4.2 The CS

- 0x401000-0x404a00: the vtable/jmp stub table (procs are always reached through a thunk at 0x401xxx-0x404xxx).
  App code to 0x61ffff; CRT and import stubs at 0x62xxxx; SEH unwind stubs from 0x651c20. [settled; r40_cs §1,
  r46_tables §Table B]
- The editor's own code lies below 0x573000; above it is library code (engine, scene graph, math, MFC/STL). r40 had
  already found 0x5b-0x61xxxx and 0x46-0x4bxxxx bodies stringless and calling only other `FUN_` code; the record side is
  0x4c-0x57. [settled; r40_cs §1, r57_names §What stays, §Batch 3]
- Dialog procs and preferences 0x42-0x45xxxx; object classes 0x4cxxxx-0x4exxxx; save driver, cell, land and compiler
  0x50-0x56xxxx; the script compiler 0x559a10-0x562000 (named by r1/r15/r37: CompileScriptSource,
  CompileScriptExpression, ReadScriptWord). [settled; r40_cs §1, §2.6]
- Object window and cell view helpers 0x435b80-0x43ff60: list pane builders ("Exterior Doors", "Interior Doors",
  "Dialogue Conflicts"), filter/search 0x4370c0 and 0x4378d0, cell name formatters 0x436af0 and 0x436d80 (r40: plausible,
  not read; all CS functions below 0x573000 have names since r57). 0x435b80/0x4360a0 inside that range are the Use Info
  dialog (section 7.1). [settled; r40_cs §2.6, r42_cs §0, r57_names §Batch 3]
- Data: `.data` from 0x68b210 is consecutive vtable slots; `.rdata` 0x673030-0x676b0c holds record vtables (5-91
  slots); the IAT slots of `DialogBoxParamA` 0x6d9d4c and `CreateDialogParamA` 0x6d9e04; `vec3_zero` with its y and z at
  0x6d7198/0x6d719c; strings "Go To Cell" 0x6962fc and "Cell View" 0x6928f0. [settled; r46_tables §Method, §Table B,
  r57_names §Globals, r42_cs §0]
- The script function table is at 0x6c1350 in the CS (12-byte entries: name, alias, opcode; 445 functions
  0x1000-0x11BC) and at 0x7a9540 in the game. [settled; METHOD.md, r43_script §4]

Sources: [r40_cs](archive/r40_cs.md), [r42_cs](archive/r42_cs.md), [r42_game](archive/r42_game.md), [r43_script](archive/r43_script.md),
[r45_classes](archive/r45_classes.md), [r46_mwse](archive/r46_mwse.md), [r46_tables](archive/r46_tables.md),
[r47_mwse_ida](archive/r47_mwse_ida.md), [r47_review](archive/r47_review.md), [r57_names](archive/r57_names.md), [METHOD.md](METHOD.md)

## 5. Classes, vtables and tables

### 5.1 RTTI and the NetImmerse class registry (game)

- MSVC RTTI is almost absent: only 6 `.?AV` type descriptors exist (Attribute, Skill, exception, logic_error,
  out_of_range, type_info). Classes were recovered from the NIF registry, the record vtables and the record factory.
  [settled; r45_classes §0]
- `RegisterNifLoader` 0x6c4460 (earlier `GUESS_RegisterInGlobalHashSet`; IDA `RegisterLoader`) is
  `Register(name string, create function)`: it inserts into the hash set at `DAT_007dde5c` (37 buckets; node = name
  pointer, create function, next), which `ReadNifBlockByClassName` 0x6c3dd0 searches. Its 12983 callers are 20-byte
  static initialisers (push create function, push name, call), one per translation unit, so each pair is registered
  about 200 times; the first copies sit at 0x401330-0x4122ca, 0x41677a, 0x43981a, 0x51b0aa, 0x5ab23a, 0x656e5a. r42 had
  read it as a global RTTI-style hash set with 12969 callers. [corrected; r45_classes §0, §3 over r42_game §2]
- Collapsing the call sites gives 87 distinct (class name, create function) pairs: the complete list of block types the
  NIF reader can instantiate. r44's list of about 110 names from the string pool included RTTI-only names with no create
  function (e.g. NiBone and BSMirroredNode are not registered; NiBSAnimationManager is). [corrected; r45_classes §0, §3]
- Every create function allocates the object, runs the constructor chain, stores the final vtable at [obj], allocates a
  small per-object stream helper (8-0x54 bytes, own tiny vtable), puts it in the stream's block table and calls the
  object's Load virtual. NIF block virtuals: +0xc Load (read), +0x10 link-id resolve (calls RemapNifLinkIds and a
  set-child virtual), +0x14 registers streamables (recurses into children), +0x18 write (uses the writer at
  stream+0x5c), +0x28 an empty post-link default. r44 3a had the read at +0x10 and the link at +0x28. [corrected;
  r45_classes §0, §3 over r44_anim 3a]

### 5.2 Record and engine vtables

- TES3 records: vtable pointers are the only reliable anchor. 431 data labels in 0x746400-0x7b0000 were traced to the
  function that stores them; constructors store the record tag at [obj+4] (e.g. "ACTI" = 0x49544341), and the record
  factory (one caller per constructor) gives the object size from its operator new. Slot counts are the distance to the
  next vtable and can be off by a few where vtables abut. [settled; r45_classes §0]
- All item classes share one Save/Load/Copy layout with slots 0-2 and 9 per class: slot 1 (+0x04) Load, slot 2 (+0x08)
  Save, slot 9 CopyFrom. Naming the ~39 per-class slots 0, 1, 2 and 9 covers the whole game's record I/O. [settled;
  r45_classes §3, r46_classes_names.tsv]
- 0x4f2490, 0x4a60b0 and 0x4a6b70 are Save functions (slot 2 of the Weapon 0x74a7a4, Lockpick 0x748d10 and Probe
  0x748fa0 classes; 6-7 WriteChunk calls, no reads), not loaders as their earlier names said. This also settles r42's
  open pairing: 0x4a60b0 is the lockpick (LOCK), 0x4a6b70 the probe (PROB). The loaders (slot 1) are 0x4f2190 Weapon,
  0x4a5f60 Lockpick, 0x4a6a20 Probe; they had no Ghidra function then and were created by the later passes. [corrected;
  r45_classes §3 over r42_game §3; r46_classes_names.tsv, r49_cs_compare §4.4]
- In the game's `.data` from 0x764004 every pure function-pointer run is a vtable (thousands of consecutive slots).
  [settled; r46_tables §Method]
- r57's vtable rule: 112 tables in the CS and 111 in the game return a class RTTI object in slot 1 (NetImmerse's own
  RTTI). Where both programs already had a name for the same slot, 2,241 agreed; most of the rest differ in spelling or
  run past a table's end. A function goes to the topmost class that has it in that slot; destructors and constructors
  are named from the vtable they set. [settled; r57_names §How the CS's]
- Global data: the game's most-used globals 0x7de6d0 and 0x7de6d4 are the y and z of `data_zeroVec3`; the CS's
  `vec3_zero` likewise. [settled; r57_names §Globals]

### 5.3 Pointer tables, switch tables and call-site pairings

- **No {string, function} or {id, function} table exists in the data sections of either program.** r46 dumped
  `.rdata`, `.data` and `.text`, took Ghidra's full function entry list (11404 game, 10574 CS) and scanned for strided
  tables (2-10 dwords) holding a function entry next to a string pointer or id. Every strided hit in `.rdata` is an MSVC
  exception unwind table ({state, handler}, stride 2 and 9/10). The game's control-name table 0x775768 holds string
  pointers only; 0x7bf5c8 is a switch jump table. So console commands, INI handlers, keybinding actions, AI package
  factories and record factories are bound through call sites (push string, call register) in the game, and the CS binds
  menu ids and dialog ids through switch statements and DialogBoxParam argument pairs. [settled; r46_tables §Method]
- Tables already known: the script function tables (0x6c1350 CS, 0x7a9540 game), the interpreter jump table 0x50d648
  (445 x 4 bytes), the effect handler table 0x7884b0, the NIF registry, the record vtables. [settled; r46_tables §Method,
  r43_script §4]
- **Table A, UI element id getters (game, both builds)**: one 20-byte stub every 0x20 bytes from 0x593a40 to 0x64c150,
  grouped by menu (InterfaceManager 0x593a40, MenuAlchemy 0x598d00, ..., PartTextSelect 0x64bbb0-0x64c150): push the
  element-name string, call `ui_registerID` 0x58df10 (name to 16-bit element id), store ax into a global, return. The
  bytes are identical in `/Morrowind.exe` (all 1228 checked). 0x58df10 has 1359 callers: 1228 stubs and 131 inside
  larger functions (not named). Names `UIId_<string>`; 24 strings used by 2-3 stubs (e.g. MagicMenu_spell_names for the
  Magic, Magic Select and Stat Review menus; MenuBook_button_take_idle for Book and Scroll) carry `_at<address>` (54
  rows). Confidence high. The global each stub fills is the id the menu code uses later, a better anchor for naming
  menu callbacks. [settled; r46_tables §Table A]
- **Table B, CS dialog procs by template id**: 90 call sites of `DialogBoxParamA` (26) and `CreateDialogParamA` (64);
  the pushes give template id and window proc (always a thunk named `lpDialogFunc_<addr>`). Template ids were matched to
  captions from the RT_DIALOG resources (77 dialogs, ids 100-238). 47 distinct procs; 36 had a `FUN_`/`GUESS_` name worth
  replacing (36 functions, 3 thunks). Among them: 0x40efa0 the Cell View window (template 175, via thunk 0x401898);
  0x415a40 Data Files (162); 0x44d470 (was `GUESS_CreateTextureFromFile`) the Landscape Edit Settings proc (203; it
  also opens the Land Texture dialog 230); 0x42c6c0 the Script Edit window (188; compares its SCRIPTEDITMENU ids
  40153-40166); 0x4a7900 the AI package page (154); 0x431100 the Animation page (155); 0x41ef80 the Reference Data page
  (141, position X/Y/Z); 0x4175d0 a one-static message dialog (235, medium). [settled; r46_tables §Table B,
  r46_tables_names.tsv]
- **Table C, the CS main-window command handler 0x444590**: dispatches menu ids 40003-40372 (0x9c43 up) with a
  two-level switch (byte index table 0x447e28, 0x172 entries; jump table 0x447b98, 164 cases); a second pair (index
  0x447fb8, jump 0x447f9c) handles the range above 0x413. Menu ids and text come from the RT_MENU resources (MAINMENU 157
  items, POPUPS, OBJPOPUP*, DLGIPOPUP, DLGTPOPUP, NEWPTMENU, SCRIPTEDITMENU). Every File > Import Data and Export Data
  case (ids 40280-40371) first calls 0x415270 (the tab-delimited .TXT open/save dialog), then one worker: Creatures
  0x4bc730 (import) and 0x4bd3b0 (export); Race/Class text 0x46bc50 and 0x46c300; BirthSign/Region text export
  0x46c8d0; Cell Interiors 0x53a480 and 0x53a9a0; Cell Exteriors 0x53ad40 and 0x53b2c0; Dialogue import 0x4e9410; Hint
  Guide 0x44b870; Find Next 0x4397a0 and Find Prev 0x4399b0; Test Models 0x50a570; Test All/Interior Cells 0x4a25b0 (one
  function for both). The other import/export workers (Book, Weapon, Armor...) already had names, which these cases
  confirm. 16 functions and 14 thunks. Left out: Go To Cell (3 calls), Compare Dialogue Conditions (3), Test/Fix All
  PathGrids (2), 0x4731f0 (shared by Landscape Editing 40191 and Edit Cell Path Grid 40194); most view and edit toggles
  are inline. The render window (0x45a3f0), object window (0x451320) and script edit (0x42c6c0) handlers use compare
  trees, not jump tables. [settled; r46_tables §Table C]
- **Other switch tables**: 301 `JMP [reg*4+table]` sites in the game and 308 in the CS. Large ones with a semantic key:
  the CS object window column formatter 0x43c330 (22 tables, 9-258 cases), the game's `TestInfoConditions` 0x4b0190 (10
  tables, 48-108 cases), the script compilers 0x4f73e0 (game) and 0x559f30 (CS). Their case labels are column or opcode
  numbers with no name table, so no helper was named from them. [settled; r46_tables §Other switch tables]

Sources: [r42_game](archive/r42_game.md), [r43_script](archive/r43_script.md), [r45_classes](archive/r45_classes.md),
[r46_tables](archive/r46_tables.md), [r49_cs_compare](archive/r49_cs_compare.md), [r57_names](archive/r57_names.md),
[r44_anim](archive/r44_anim.md), [METHOD.md](METHOD.md)

## 6. Data labels

- `r49_cs_data_labels.tsv` lists 699 IDA data names in the CS's `.rdata`/`.data` that are not auto labels (globals
  `global_*`, vtables `vtbl_*`, RTTI `sg_*` and others); none was written in r49. [settled; r49_cs_compare §3]
- Of those 699: 372 would name data that has only an auto label in ours (137 `sg_*`, 100 `global_*`, 71 vtables, and
  `tes3_`, `data_`, `ui_` and `g*` globals), listed in `r52_cs_data_labels.tsv`; 7 sit on data ours names differently
  (ours kept: `RenderSceneVtable`, `DataHandlerGlobal`, `AnimationGroupNameTable`, `ArmorTypeToGmstIdTable` and three
  COM argument labels); 240 are import table slots; 80 are IDA's argument-type names (`lpString`, `hWnd`...), not worth
  carrying. [settled; r52_cs §5]
- r57 wrote 344 of the IDA labels after checking addresses from use on about ten variables (registry settings, the
  marker objects, WinMain's windows) and by the bytes for every RTTI object and TES3 vtable. Of the 137 `sg_RTTI_`
  labels, 100 are right, 10 name the wrong class and were given the class the RTTI constructor is passed (0x6d722c
  NiSkinPartition, 0x6d72a0 NiCamera, 0x6d7394 NiParticlesData, 0x6d73ac NiParticles, 0x6d746c NiPalette, 0x6d7650
  NiPointLight, 0x6d770c NiShadeProperty, 0x6d7838 NiTriShapeData, 0x6d7930 NiTriStripsData, 0x6d84a0 NiPosData), and 27
  are not RTTI (only the runtime's init and exit stubs use them, for its stream objects) and were not carried. Ours kept:
  `DataHandlerGlobal` (IDA `tes3_dataHandler`), `RenderSceneVtable` (IDA `vtbl_NetImmerseInstance`). Not carried: import
  slots, argument-type names, string labels, and names that say nothing (`other`, `value`). [corrected; r57_names §The
  IDA labels over r52_cs §5 (all 137 `sg_*` taken as usable)]
- `global_soulGemData` 0x6a3410 is the item field of the first soul gem, not the table's start, which is 0x6a33f8 (now
  `data_itemListSoulgems`, with 0x6a3410 `data_itemListSoulgems_0_item`). [corrected; r58_open §22 over the IDA label;
  names.tsv]

Sources: [r49_cs_compare](archive/r49_cs_compare.md), [r52_cs](archive/r52_cs.md), [r57_names](archive/r57_names.md), [r58_open](archive/r58_open.md)

## 7. Names found wrong, and the verdicts

### 7.1 Earlier names of ours, corrected by a later read

- r39's GUESS check: `GUESS_GetReferenceHeadController` 0x4e4ce0 returns the reference's animation controller
  (attachment type 0; the animation request routine is called on it; IDA `getAnimationDataAttachment`);
  `GUESS_RollPercentChance` 0x47b3b0 is the game's lazily seeded `rand()` (IDA `game_randWithOptionalReseed`);
  `GUESS_ClampActorFatigue` 0x527680 applies a fatigue delta and knocks the actor out at <= 0 (state 0xf, OnKnockout; the
  clamp flag skips the KO test; renamed ModActorFatigue, IDA `incurFatigue`); `GUESS_IsActorStateBlockingSpeechA/B` are
  KnockedDown and KnockedOut. In the CS, the string-taking one of the pair `GUESS_IsValidBookTextCharA/B` is 0x46cf50 (a
  markup state machine over `[ C F L R ]` calling the char test per character; IDA `validateTsvString`) and the char test
  is 0x46cf10 (isalnum, else not below 0x20 as a signed char and not 0x7f; IDA `isPrintableChar`). [corrected;
  r39_backlog §S16, r39_plates.tsv, r39_down_names.tsv, r47_ida_names.tsv]
- CS, three names wrong (H): 0x451320 (was `GUESS_CreateObjectFromFile`) is the real Object Window dialog proc (7.8 KB:
  tab control 0x412, list control 0x411, menus, drag and drop, WM_DROPFILES, mouse capture; calls
  FormatObjectWindowColumn through stub 0x402b3a from LVN_GETDISPINFO). 0x435b80 (proc) and 0x4360a0 (list filler), named
  "cell view", are the Use Info dialog (what uses this record), opened from the Object Window right-click command 0x70
  (template 0xdc, proc stub 0x402d2e). 0x43b6f0 (named ObjectWindowDialog) is the "Cells with Bad Land" list, titled
  "Land Test" for its saved window position. [corrected; r42_cs §0]
- The CS's main Cell View window, not found by r42, is 0x40efa0 (template 175). [corrected; r46_tables §Table B over
  r42_cs §0]
- Game: `GetSecondsPassedValue` 0x50f590 is a generic "float at +0x2c" getter (GetLineOfSight and others call it on
  actors; it also serves actor heights, MobileObject +0x2c); proposed `GetFloatAt2C`. [corrected; r43_script §4,
  r47_review §Summary]
- 0x4fd9c0 `GUESS_DisableScriptAfterError`, 0x4b2f80 and 0x5bfee0 were confirmed as used and not renamed. [settled;
  r43_script §4]
- Magic handlers (game): `GUESS_ApplyRestoreAttributeEffectB` 0x461ec0 is Cure Poison (72); `GUESS_ApplyFortifyAttributeEffect`
  0x462180 is Restore Fatigue (77); `GUESS_ApplyAbsorbEffects` 0x462530 is Fortify Fatigue (82), and the real Absorb
  handlers are the five `Absorb*EffectHandler` names (85-89); `GUESS_ApplyCalmEffectA/B` 0x461800/0x4619e0 are Calm
  Humanoid/Creature (49/50); `EffectHandlerDamageDrain*` are the shared handlers of Drain and Damage Health, Magicka and
  Fatigue (18/23, 19/24, 20/25). 0x461690 (`GUESS_EffectHandlerSound`) and 69 more handler addresses had no function;
  the r45 pass created functions at the table's entries. [corrected; r45_magic §7, METHOD.md]
- 0x51f970 and 0x54ca50, named as constructors ("Construct MACT", "Construct MACH"), are destructors (IDA: `~MobileActor`,
  `~MobileCreature`). [corrected; r47_review §Summary, §patch 2 over r45_classes]
- Names in `names.tsv` that the r47 review found wrong, with the note's own reading right: 0x54a120 equips the readied
  potion or enchanted item, mode 9 (`magicEquipItem`; stored `GUESS_IsWeaponAttackClass`); 0x52f830 is the script Cast's
  action (AI state 0x10, turn, cast animation, release; `aiScriptedCasting`; stored `GUESS_SheatheWhenNotFighting`);
  0x50e040 sets velocity on the physics object (`setLocalVelocity`; stored `GUESS_SetNodeAnimationOffset`); 0x4e5460
  finds attachment type 6 and returns its pointer, the item-data attachment (`getAttachment6ItemData`; stored as a
  script attachment value); 0x442610 blends two weather colours (`WeatherController_lerpAmbientSunrise`; stored
  `ComputeUnderwaterColor`); 0x444250 blends fog density by hour (`WeatherController_getFogDensityMult`; stored
  `ComputeUnderwaterFogAmount`). [corrected; r47_review §Summary, §CONTRADICTED item 4; names.tsv]
- Other review refinements of our names: 0x530750 picks among the weighted reactions (greet, fight, alarm,
  avoid-or-look), so `CheckOtherActorAwareness` hid that; 0x4ffcc0 (our EvaluateScriptCondition) is the general
  expression evaluator; 0x572970 is MobileProjectile vtable slot +0x98 (MWSE `initializeStats`), so "Launch" is loose;
  0x539410 (DropStaleCombatMode) describes behaviour where MWSE names purpose; 0x575100 is our CreateHeldProjectile.
  [settled; r47_review §Summary]
- r42_fight's names around the combat loop: 0x558bc0 the per-actor scan, 0x530750 the reaction chooser, 0x531870/0x531980
  the bounty confrontation, 0x53add0/0x53adb0 distance helpers, 0x530040/0x530390 start and clear a path leg (mode 6),
  0x547e30 point travel with stuck recovery (uses the 1 s timer), 0x56f250 and the timer trio, 0x5704b0 witness
  collection, 0x571190 the registry's active-set rebuild. [settled; r42_fight §5] 0x561a20 clears the movement request
  bits; 0x52fa00 `beginPursuingTarget` paths to a target. [settled; r88_ai_and_combat §3]

### 7.2 Earlier guesses MWSE's address names replaced (r46)

Where they disagree in meaning, the earlier pass guessed wrong and MWSE's name stands. These names were later
replaced again by IDA's and Astra's forms (section 2), so the right-hand column is MWSE's address name, not
necessarily the name in Ghidra now. [corrected; r46_mwse §replaced]

CS: 0x500960 `GUESS_FindExistingCellForMerge` > `RecordHandler_getCellByGridPosition`; 0x4f3360
`GUESS_ChangeDialogueTopicType` > `Dialogue_LoadOver`; 0x485400 `GUESS_WriteWarningsLogMessage` >
`ShowDuplicateReferenceWarning`; 0x4f6620 `GUESS_TES3File_ResolveMasters` > `cs_GameFile_CreateMasterArray`; 0x414e10
`GUESS_BrowseForIconFile` > `RequestIconFilename`; 0x43c260 `GUESS_AddObjectWindowRow` > `AddObjectToWindow`; 0x469b40
`GUESS_RefreshRenderViewAtPosition` > `SendCommandToLoadCell`; 0x43bf60 `GUESS_ConstructObjectWindowTab` >
`TabController_ctor`.

Game (each was `GUESS_` + the first name):

| Address | Earlier guess | MWSE |
|---|---|---|
| 0x5662f0 | MobilePlayer_ctor | MobilePlayer_Dtor |
| 0x52d5b0 | SyncShieldAndLightSlots | MobileActor_offhandAnimState |
| 0x554960 | PickMeleeTargetAtRelease | CombatPhysicalHitDetection |
| 0x52afd0 | RollPickpocketSuccess | MobileActor_Pickpocket |
| 0x4d51b0 | AdjustForLoaderThread | getThreadSafeStringBuffer |
| 0x4ae8a0 | DialogueInfo_dtor | DialogueInfo_dtor |
| 0x4b90f0 | GetFirstReferenceOfBase | RecordsHandler_findEntityInWorld |
| 0x534d70 | SetFollowPackageTarget | AIPackage_setTargetActorAsFriend |
| 0x535730 | SetEscortPackageTarget | AIPackage_setTargetActorAsFriendIfActive |
| 0x49fa50 | Activator_dtor | Activator_dtor |
| 0x4958b0 | EquipItem | Actor_equipItem |
| 0x496710 | UnequipItem | Actor_unequipItem |
| 0x496e60 | FindEquippedArmorForSlot | Actor_getEquippedArmorBySlot |
| 0x496dd0 | FindInventoryItemByRecord | Actor_getEquippedItem |
| 0x496eb0 | GetClassSkillCategory | Actor_getEquippedWeapon |
| 0x496680 | UnequipAllItems | Actor_unequipAllItems |
| 0x53fba0 | SelectActorAnimationGroups | ActorAnimationController_actionDataStateMachine |
| 0x542030 | SetActorModelAlpha | ActorAnimationController_setOpacity |
| 0x540a90 | ApplyActorAnimationSlotRequests | ActorAnimController_selectMovementAnimAndUpdate |
| 0x4abb70 | Alchemy_dtor | Alchemy_dtor |
| 0x470ae0 | RequestAnimationGroup | AnimationData_playAnimationGroupForIndex |
| 0x470320 | AccumulateRootMotionDelta | AnimationData_updateMovementDelta |
| 0x46ba30 | ProcessAnimationRootMotion | AnimationData_setLayerKeyframes |
| 0x4936a0 | FindFileInArchives | BSALoader_findFile |
| 0x4a0450 | Armor_dtor | Armor_dtor |
| 0x4a0fd0 | ComputeArmorPieceRatingAlt | Armor_calculateArmorRatingForNPC |
| 0x4a0f30 | ClassifyArmorWeightClass | Armor_getWeightClass |
| 0x4a1f70 | Book_dtor | Book_dtor |
| 0x4db660 | Cell_dtor | Cell_dtor |
| 0x4db9e0 | SetCellGridX | Cell_setGridX |
| 0x4dba00 | SetCellGridY | Cell_setGridY |
| 0x4dc030 | AddReferenceToCell | Cell_insertReference |
| 0x4e2680 | GetCellDynamicsNode | Cell_getOrCreateActivatorsNode |
| 0x4a2d60 | Clothing_dtor | Clothing_dtor |
| 0x4a3ca0 | Container_dtor | Container_dtor |
| 0x49c280 | Creature_dtor | Creature_dtor |
| 0x4ee200 | LoadNifIntoMeshCache | MeshData_loadKeyframes |
| 0x4ba8d0 | FindTopicByName | NonDynamicData_findDialogue |
| 0x48bd40 | PlaySoundOnReference | DataHandler_addSound |
| 0x48c0d0 | RemoveSoundsForReference | DataHandler_removeSound |
| 0x4b2f80 | AddJournalEntryForTopic | Dialogue_journalAdd |
| 0x4b1e40 | RunInfoResultScript | DialogueInfo_runScript |
| 0x4aaea0 | Enchanting_dtor | Enchantment_dtor |
| 0x417880 | SetupInventoryCamera | Game_initialize |
| 0x4b6e80 | GameSetting_dtor | GameSetting_dtor |
| 0x497bc0 | InventoryAddSingleItem | Inventory_AddItemByReference |
| 0x4d1c90 | Light_dtor | Light_dtor |
| 0x4a8c90 | MagicEffect_ctor | MagicEffect_ctor |
| 0x4a8e70 | MagicEffect_dtor | MagicEffect_dtor |
| 0x455880 | RemoveActiveEffectById | MagicInstanceController_removeSpellsByEffect |
| 0x4553b0 | GetActiveSpellByHandle | MagicInstanceController_getInstanceFromSerial |
| 0x455610 | ClearPackagesTargetingActor | MagicInstanceController_interruptCasting |
| 0x5175c0 | ApplySpellOnProjectileImpact | MagicSourceInstance_projectileHit |
| 0x4a6400 | MiscItem_dtor | MiscItem_dtor |
| 0x570a60 | IsActorDetectedByAnyObserver | ProcessManager_detectPresence |
| 0x570960 | ActorNoticesOtherActor | ProcessManager_detectByActor |
| 0x5702b0 | CollectActorsInRadius | ProcessManager_findActorsInProximity |
| 0x5636a0 | ReattachActorAi | MobManager_addMob |
| 0x52b220 | StartActorSpellCast | MobileActor_setCurrentMagicFromSourceCombo |
| 0x529af0 | ResurrectActor | MobileActor_resurrect |
| 0x5264c0 | GetFacingAngleToTarget | MobileActor_getViewToPointWithFacing |
| 0x526f30 | GetSneakBootWeight | MobileActor_getBootsWeight |
| 0x527a60 | ApplyJumpFatigueCost | MobileActor_applyJumpFatigueCost |
| 0x5567d0 | IsActorInDialogueOrScripted | MobileActor_isAttackingOrCasting |
| 0x52aa50 | ApplyMercantileToPrice | MobileActor_determineModifiedPrice |
| 0x52d0e0 | IsSpellInForceOnActor | MobileActor_isAffectedBySpell |
| 0x54db80 | DoesPlayerHaveDisease | MobileActor_isDiseased |
| 0x52b3d0 | GetActorSpellListForCaster | MobileActor_getSpellList |
| 0x52b3c0 | GetActorSpellList | MobileActor_getCombatSpellList |
| 0x52f790 | SetActorSpellTarget | MobileActor_forceSpellCast |
| 0x52c460 | ActorDropItem | MobileActor_dropItem |
| 0x529d10 | ComputeLuckModifiedChance | MobileActor_persuade |
| 0x557840 | ResolveKnockdownAndKillAftermath | MobileActor_hitStunTestAndReportCrime |
| 0x529540 | IsActorInWater | MobileObject_getBasePositionIsUnderwater |
| 0x562490 | SetLightAttenuation | MobileObject_setLightEffectFalloff |
| 0x56a5d0 | PlayerSkillUse | MobilePlayer_exerciseSkill |
| 0x56a520 | GetSkillTypeBonus | MobilePlayer_getSkillProgressRequirement |
| 0x56bbe0 | OnPlayerSkillRaised | MobilePlayer_progressSkillLevelIfRequirementsMet |
| 0x5688b0 | GetPlayerBountyValue | MobilePlayer_getBounty |
| 0x56a470 | TeachTopicToPlayer | MobilePlayer_addTopic |
| 0x573820 | MobileProjectile_OnContact1 | MobileProjectile_onObjectCollision |
| 0x5737f0 | MobileProjectile_OnContact2 | MobileProjectile_onTerrainCollision |
| 0x573790 | MobileProjectile_OnContact3 | MobileProjectile_onWaterCollision |
| 0x4e4510 | CreateReferenceForBase | Reference_ctor |
| 0x4e45c0 | Reference_ctor | Reference_dtor |
| 0x4e5650 | GetReferenceLastActivator | Reference_getActionReference |
| 0x4e7020 | GetReferenceScriptVariableBlock | Reference_getScriptVariables |
| 0x4e7050 | CreateReferenceScriptInstance | Reference_ensureScriptDataIsInstanced |
| 0x4eba00 | DetachReference3D | Reference_detachDynamicLightFromAffectedNodes |
| 0x4e8b50 | RefreshActorEquipmentVisuals | Reference_updateBipedParts |
| 0x505770 | DispatchScriptFunctionOpcode | Script_executeScriptOpCode |
| 0x50e7b0 | FindActorFlagOrKeyword | Script_getLocalVarIndexAndType |
| 0x4ffb90 | ReadLocalShortVariable | Script_getShortValue |
| 0x4ffc00 | ReadLocalLongVariable | Script_getLongValue |
| 0x4ffc70 | ReadLocalFloatVariable | Script_getFloatValue |
| 0x5028a0 | ExecuteScriptStatements | Script_execute |
| 0x510500 | Sound_dtor | Sound_dtor |
| 0x510a40 | PlaySoundRecordGlobal | Sound_play |
| 0x4aa0e0 | Spell_dtor | Spell_dtor |
| 0x4ac880 | SpellListAdd | SpellList_addByObject |
| 0x4a7350 | Static_dtor | Static_dtor |
| 0x401060 | StatAddToBaseAndCurrent | SkillStatistic_modSkillCapped |
| 0x581f30 | MenuSendEvent | ui_setProperty |
| 0x595370 | GetDialogueWindow | ui_findMenu |
| 0x5be6c0 | RefreshTopicPane | UI_updateTopicsList |
| 0x5f90c0 | ShowGameMessage | showMessageBox |
| 0x50fbb0 | UpdateHudHealthBar | UpdateHealthFillBar |
| 0x50fbd0 | UpdateHudMagickaBar | UpdateMagickaFillBar |
| 0x5cd2a0 | DrawPaperDoll | updateInventoryCharacterImage |
| 0x5c00d0 | AddDialogueMenuButton | UI_createResponseText |
| 0x590d90 | BuildItemTooltip | UI_displayObjectTooltip |
| 0x45cef0 | CleanUpOnCellLeave | cellChange |
| 0x4f1fa0 | Weapon_dtor | Weapon_dtor |
| 0x43ec20 | BlendWeatherSkyColors | WeatherController_updateClouds |
| 0x43ede0 | UpdateSkyLightDirections | WeatherController_updateCloudVertexCols |
| 0x40be50 | AppendMessageToHistory | Font_substituteTextMacros |
| 0x40ff20 | GetPlayerFromWorld | WorldController_getMobilePlayer |
| 0x411050 | GetItemInventorySoundName | WorldController_playItemUpDownSound |
| 0x411000 | GetDaysBeforeMonth | WorldController_getSimulationTimestamp |
| 0x40fa80 | AppendGlobalScript | WorldController_addGlobalScript |
| 0x40fb00 | RemoveGlobalScript | WorldController_removeGlobalScript |
| 0x410b00 | FindAnimationNodeInList | WorldController_applyEnchantEffect |
| 0x5ce130 | RefreshInventoryMenu | ui_inventory_equipInventoryTileToPlayer |

### 7.3 Real names of ours where MWSE differed (r46), and what became of them

- r46 kept 59 real names that differ from MWSE's, for review. Many are synonyms; four looked genuinely different:
  0x401030 GetStatMaxValue vs `Statistic_getBase`, 0x530a20 ComputeFightScoreAgainstTarget vs
  `MobileActor_getActionWeightFight`, 0x486620 UpdateExteriorGridForPlayerPosition vs `DataHandler_updateCellThreadLoader`,
  0x401100/0x401150 StatAddModifier / StatAddDelta vs `Statistic_modBaseWithCaps` / `modCurrentWithCaps`. [settled;
  r46_mwse §kept]
- The r47 IDA pass then replaced 55 of the 59 with IDA's names (e.g. 0x486620 `updateCellThreadLoader`, 0x401030
  `Attribute_getBaseValue`, 0x52c770 `wearItem`), kept 3 of ours (0x537120 ConstructCombatController, 0x514380
  UpdateActiveSpell, 0x529260 PickGreetingResponse; IDA had only the generic `ctor`, `process`, `greeting`), and the
  thunk 0x4044c6 is not listed. [settled; r47_ida_names.tsv]
- The 59 pairs (ours, MWSE), CS: 0x511a20 GetLandHeightAtPosition / `Land_worldPosToTileInfo`; 0x403b66 and 0x5008e0
  FindInteriorCellByName / `RecordHandler_getCellByID` (and its thunk); 0x501500 InitializeReferencesAfterLoad /
  `RecordHandler_LoadFiles`; 0x4044c6 and 0x46b180 ClampDialogNumericControl / `GetClampedDialogItemInteger` (and its
  thunk). Game: 0x556f40 ApplyHitFrameDamage / `MACT_combatWeaponStrike`; 0x519110 ApplyEffectStatDelta /
  `AttributeSpellEffect`; 0x528000 ClearWeaponDrawnState / `MobileActor_unreadyWeapon`; 0x555290 ComputeHitChance /
  `CombatHitRoll`; 0x453630 UpdateFrameTimer / `WorldController_updateDeltaTime`; 0x554c30 FindActorHitByCombatSweep /
  `CombatTouchMagicHitDetection`; 0x53add0 DistanceBetweenActorsMinusHalfHeights / `getDistanceToActorBounds`; 0x5415f0
  AttackStateTick / `ActorAnimationController_swingAnimationStateMachine`; 0x53f2d0 SelectMovementGroup /
  `ActorAnimationController_selectActorAnim`; 0x5411c0 BeginAttackSwing / `ActorAnimController_startAttackAnimation`;
  0x537120 ConstructCombatController / `CombatSessionVanilla_ctor`; 0x5379e0 PickBestShield /
  `CombatSession_changeEquipment`; 0x48bbd0 IsSoundPlayingOnReference / `DataHandler_getSoundPlaying`; 0x486620
  UpdateExteriorGridForPlayerPosition / `DataHandler_updateCellThreadLoader`; 0x4b29e0 PickDialogueResponse /
  `Dialogue_getFilteredInfo`; 0x4b0190 TestInfoConditions / `DialogueInfo_filter`; 0x406f40 GetControlActionState /
  `InputController_keybindTest`; 0x49a080 ComputeInventoryBurden / `Inventory_calculateContainedWeight`; 0x4d0bd0
  PickLeveledListEntry / `LeveledItem_resolve`; 0x466950 SummonEffectCommon / `TriggerSpellSummonEvent`; 0x518460
  UpdateSpellEffectOnTarget / `MagicSourceInstance_SpellEffectEvent`; 0x454a60 CreateActiveSpell /
  `MagicInstanceController_activateSpell`; 0x4556c0 RemoveActiveSpellsOfType / `MagicInstanceController_clearSpellEffect`;
  0x516d90 ApplySpellEffectsToTarget / `MagicSourceInstance_spellHit`; 0x514380 UpdateActiveSpell /
  `MagicSourceInstance_process`; 0x570600 RollSneakDetection / `ProcessManager_detectSneak`; 0x5704b0
  CollectNpcsWithinAlarmRadius / `ProcessManager_checkAlarmRadius`; 0x5568f0 ProcessWeaponHitResult /
  `MobileActor_applyPhysicalHit`; 0x530470 AddEnemy / `MobileActor_startCombat`; 0x527580 CanActorAct /
  `MobileActor_isNotKnockedDownOrOut`; 0x527bc0 RecomputeActorCapacity / `MobileActor_calcDerivedStats`; 0x528f80
  SayActorVoiceLine / `MobileActor_playVoiceover`; 0x529260 PickGreetingResponse / `MobileActor_startDialogue`; 0x530a20
  ComputeFightScoreAgainstTarget / `MobileActor_getActionWeightFight`; 0x52c770 EquipNpcLight / `MobileActor_wearItem`;
  0x52cb70 EquipWeaponSlot / `MobileActor_setReadiedWeapon`; 0x528050 CanActorDrawWeapon / `isWeaponAnimNotCreatureAttack`;
  0x5373b0 ChooseMeleeAttackType / `getWeightedRandomAttackDirection`; 0x4da330 ComputeNpcDisposition /
  `NPCorNPCInstance_calculateDisposition`; 0x4d9a20 AutoEquipNpcItems / `NPCInstance_reevaluateEquipment`; 0x4e4a10
  ClearReferenceExtraData / `Reference_removeAllAttachments`; 0x50edd0 MoveReferenceToCellAndPlace /
  `game_relocateReference`; 0x50e5a0 RunResultScript / `Script_DoCommand`; 0x401030 GetStatMaxValue / `Statistic_getBase`;
  0x4012b0 StatGetCurrentOverMax / `Statistic_getNormalized`; 0x401100 StatAddModifier / `Statistic_modBaseWithCaps`;
  0x401150 StatAddDelta / `Statistic_modCurrentWithCaps`; 0x43ef80 ComputeAmbientColor / `WeatherController_updateAmbient`;
  0x43e000 ComputeSkyColor / `WeatherController_updateColours`; 0x43f5f0 ComputeSunColor / `WeatherController_updateSunCols`;
  0x40f610 RunGlobalScriptsAndAdvanceWorld / `WorldController_mainLoopBeforeInput`; 0x40fbe0 RunGlobalScriptList /
  `WorldController_processGlobalScripts`; 0x4100d0 UpdateSkyAndWeatherPerFrame /
  `WorldController_updateEnvironmentLightingWeather`. [settled; r46_mwse §kept]
- 0x4012b0 returns current over base (its role was medium in r39 S4). [settled; r47_review §Summary]

### 7.4 MWSE addresses that had no Ghidra function (r46)

33, mostly vtable slots or inlined entries. CS: 0x5be250 `ClusterAccumulator_RegisterObject`, 0x4049bc
`Object_SetScale`. Game: 0x5c3d90 `AttemptCreateEnchantedItem`, 0x60e260 `OnClickRepairOrRecharge`, 0x4f1380
`Object_LoadMesh`, 0x6cf200 `ClusterAccumulator_RegisterObject`, 0x4abd90 `Alchemy_loadObjectSpecific`, 0x4a1270
`Armor_getSlotName`, 0x4a38e0 `Clothing_getSlotName`, 0x4f54f0 `Game_readSettings`, 0x5233b0
`MobileActor_onObjectCollision`, 0x523310 `MobileActor_onTerrainCollision`, 0x523590 `MobileActor_onActivatorCollision`,
0x55aaf0 `MobileCreature_calcWalkSpeed`, 0x5615a0 `MobileObject_onActorCollision`, 0x5615c0
`MobileObject_onObjectCollision`, 0x5615e0 `MobileObject_onTerrainCollision`, 0x561600 `MobileObject_onActivatorCollision`,
0x56a120 `MobilePlayer_onDeath`, 0x5679e0 `MobilePlayer_updateScenegraph`, 0x4da5e0 `NPCBase_isGuard`, 0x5438f0
`PlayerAnimationController_syncRotation`, 0x4e81a0 `Reference_getSceneGraphNode`, 0x4ff700 `Script_loadRecordSpecific`,
0x40d3b0 `Statistic_getCurrent`, 0x5ac7f0 `CloseBookMenu`, 0x613a60 `CloseScrollMenu`, 0x5e8040
`UI_MenuMagicSelect_onCancel`, 0x59b9f0 `UI_closeAlchemyMenu`, 0x615520 `UI_closeRepairServiceMenu`, 0x610420
`UI_closeRestMenu`, 0x621c60 `UI_closeSpellmakingMenu`, 0x61b870 `UI_closeMenuSetValues`. They have since been created
(r49 in the CS; r51's creation of Astra's functions in the game). [settled; r46_mwse §no function, r49_cs_compare §4.4,
r51_game_functions §Counts]

### 7.5 MWSE's and IDA's labels that were wrong

- The five MWSE mislabels, confirmed against MWSE's own exports and fixed by the bytes in the game program
  (`renamed_fix`): 0x4a6b70 is `Probe_saveRecordSpecific` (MWSE wrote `Probe::saveRecordSpecific` with a copy-pasted
  `this=Lockpick*`, and we had first followed that this-type); 0x531d70 is `MACT_aiActionAvoidWeighting` (the bytes
  compute r42's avoid-fighters step-away score: 100 for a fighter within 640 that is not an ally, leading to
  `aiBeginStateAvoid`; MWSE said `aiActionLookAtWeighting`, Astra already corrected it); 0x5217e0 is
  `MACT_isBipedCreature` (returns the creature's biped bit, 0 for NPCs; MWSE and Astra both say `isFemale`); 0x440820
  is `WeatherController_enableSky` and 0x440870 `WeatherController_disableSky` (MWSE had ToggleSkyOff/On swapped; the
  bytes of 0x440820 show the sky and clear the hidden flag; Astra already corrected it). [corrected; r49_game_names §1,
  r47_ida_names §doubts over r47_review §Summary (0x440820 M, 0x4a6b70 L)]
- 0x5217e0 keeps `MACT_isBipedCreature` after the 2026-12-22 `ImportIdbData.java` run put `isFemale` back and it was
  fixed again. [settled; r49_locals §Applied]
- CS 0x4d3590 (MWSE `Actor::isBiped`, ours `isBiped_004d3590`) opens the file it is given through the NiFile reader and
  parses tab-separated rows up to CR LF into a repair-item record, like `importArmorFromTSV` 0x4c3900; it pairs with the
  exporters 0x4d3b30 and 0x4d3d10. Named `importRepairItemFromTSV`. [corrected; r49_cs_compare §3 over the IDA label
  (r47_ida_names §doubts)]
- CS 0x4014bf, which r49's class audit moved from `Cell_dtor_2` to `Skill_dtor_2` on the export's word alone, is a
  thunk to the Skill destructor 0x4d72d0, now `thunk_Skill_dtor`. [settled; r49_cs_compare §3, r58_open §22, names.tsv]
- r57 found, and r58 confirmed from the bytes (H), these CS mislabels; renamed 2026-12-22 in the two `/CS-Ghidra`
  programs only (`renamed_bytes`, 58 rows with the thunks and suffixes the wrong names had forced; the `/MW` imports keep
  the old names, and a new `ImportIdbData.java` run would bring them back):
  - Seven `GetRTTI` functions give the wrong class; each is one instruction returning a static class object, and the
    constructor that fills the object is given the class name. They return: 0x5b32e0 NiObjectNET (was named NiNode; its
    object is the parent handed to NiAVObject and NiProperty), 0x5be770 NiClusterAccumulator (NiLines), 0x5c0960
    NiSkinData (NiPalette), 0x5c7330 NiBSPNode (NiRTTI), 0x5ceb20 NiRotatingParticles (NiStringExtraData), 0x60efa0
    NiMorphData (NiMaterialColorController), 0x613180 NiMaterialColorController (NiFloatController). Four right names
    had to take an address suffix because of them. [corrected; r58_open §22, r57_names §Mislabels]
  - 0x443170 (`readRegistrySettingsAndGetProcAddress`) reads no registry: it looks up six multiple-monitor functions of
    user32, as the Windows SDK's stub header does (now `initMultipleMonitorStubs`); 0x4433b0 (`validateDisplayMode`) is
    that header's MonitorFromRect stub (calls it, or tests the rectangle against the screen size); 0x443500
    (`loadDisplaySettingsFromSystem`) its GetMonitorInfo stub (calls it, or fills the structure from the work area for
    the header's fake monitor handle). r47 had flagged the IDA name `NetImmerseInstance_readRegistryAndGetProcAddress`
    on what it took for the CS's save-preferences function. [corrected; r58_open §22, r57_names §Mislabels,
    r47_ida_names §doubts]
  - Eleven destructors named for another class: 0x4d6430 `Cell_dtor` is Class's, 0x4d72d0 `Cell_dtor_2` Skill's,
    0x4f9b90 `Cell_dtor_3` GameSetting's, 0x4e4670 Faction's, 0x4ee510 DialogueInfo's, 0x4e1a80 `strstreambuf_dtor`
    Alchemy's, 0x4f2a60 `_Locimp_dtor` Dialogue's, 0x4ceeb0, 0x4d19a0, 0x4d3010 `PhysicalObject_dtor` Lockpick's,
    Probe's and RepairTool's, 0x610c50 `NiParticleModifier_dtor` NiLightColorController's. Each writes its own class's
    vtable, which only that class's constructor also writes, and the loaders in it are named for that class, so none is
    a body shared by several classes (r57 had allowed that some might be). [corrected; r58_open §22 over r57_names
    §Mislabels]
- The game's 27 `bink_*` functions at 0x67d000-0x692fff (and `bink_process_frame` 0x6777ab below that range) are the
  Independent JPEG Group's decoder inside the static Direct3D helper library, not Bink (Bink is imported from its DLL).
  Signs: state numbers 202-207 checked at each step, an error number stored before a call through the first field, the
  memory manager in the second field, the 8x8 transform's 13-bit constants, the library's decompressor setup order;
  nothing reads audio, frames or alpha. Astra's `JPEG_fillBitBuffer` 0x68aad0 is right. Renamed to the library's
  names with a `jpeg_` prefix (`renamed_bytes`). r57 had inferred this from the neighbouring strings only. [corrected;
  r58_open §22 over r57_names §Mislabels; names.tsv]

| Address | Old name | What it is (name now has a `jpeg_` prefix) |
|---|---|---|
| 0x6777ab | bink_process_frame | jpeg_start_decompress |
| 0x67dbb3, 0x67dbc3 | bink_div_shift, bink_mul_shift | jdiv_round_up, jround_up |
| 0x67ec48 | bink_check_fast_path | use_merged_upsample |
| 0x67ecb9 | bink_setup_frame_params | jpeg_calc_output_dimensions |
| 0x67eea8 | bink_init_quant_tables | prepare_range_limit_table |
| 0x67ef17, 0x67f212 | bink_decode_frame, bink_init_decoder | master_selection, jinit_master_decompress |
| 0x67f0c4, 0x67f1f1 | bink_close_decoder, bink_free_decoder | prepare_for_output_pass, finish_output_pass |
| 0x689bef | bink_init_plane_decode | jinit_d_main_controller |
| 0x68a82e | bink_init_block_decode | jinit_d_coef_controller |
| 0x68be0d, 0x68bfc4 | bink_select_idct_method, bink_init_idct_context | start_pass and jinit_inverse_dct |
| 0x68c25f | bink_init_output_buffer | jinit_d_post_controller |
| 0x68ceaa | bink_init_video_decode | jinit_color_deconverter |
| 0x68d4a3 | bink_init_fast_path_decode | jinit_merged_upsampler |
| 0x68e418, 0x68eeaa | bink_init_alpha_decode, bink_init_audio_decode | jinit_2pass_quantizer, jinit_1pass_quantizer |
| 0x690a38, 0x690d4d, 0x690f0b | bink_idct_4x4_highprec, _2x4_simple, _dc_only | jpeg_idct_4x4, 2x2, 1x1 |
| 0x690f48, 0x691fb5, 0x692417 | bink_idct_8x8_dispatch, _scalar, _mmx | jpeg_idct_islow: choice, C, MMX |
| 0x690f94, 0x692acf, 0x692e2a | bink_idct_4x8_dispatch, _scalar, _mmx | jpeg_idct_ifast: choice, C, MMX (8x8 too) |

[corrected; r58_open §22, names.tsv]

### 7.6 Names still in doubt

- Both re-read: 0x4f0ff0 is `isClone` and 0x4ca9e0 `getPositionOfPatchVertex`. [settled; r106 §7]
- Name differences from r47's review that "need a re-read first": 0x4f0ff0 (ours `GUESS_FindLoadedReferenceById`, IDA
  `isClone`) and 0x4ca9e0 (ours QueryTerrainHeightAtPosition, IDA `getPositionOfPatchVertex`, which the r47 pass put in
  place). [open (M); r47_review §patch 2 item 9, names.tsv]
- 0x4083d0: r42 read it as the NIF loader that the mesh loader 0x47d0c0 calls (ours `GUESS_LoadNifMeshRoot`); IDA
  names it `loadCursorNif`. IDA is right: its one caller is `loadCursors`. [corrected; r109_autoequip_shields_disabled_lists §6 over
  r42_game §2]
- The lipsync names are settled by a later read: 0x50f560 is the lipsync level getter and 0x4706a0 its setter
  `setLipsyncLevel` (clamps to 0-1, leaves -1 alone), not a voice position (`GUESS_GetActorVoicePosition`) and a blink
  amount (`GUESS_AnimationData_setEyeBlinkAmount`); 0x470780 is MWSE's `animateLipsync`, not r44's
  `GUESS_UpdateEyeBlinkController`. [corrected; r48_harmful §3, r47_review §Summary over r44_anim_names.tsv and the
  earlier names in names.tsv]
- IDA names that looked odd to the r47 pass: `getName` on a static's model getter (unchecked). [open (L); r47_ida_names
  §doubts]
- 0x5a6a40 `GUESS_NiDX8SourceCubeMapData_dtor`: a destructor of a class with a resource at +0x68; which class is not
  shown by the bytes. [open (L); r57_names §How the CS's]
- Existing CS names that look wrong, not changed (r57; the program is the CS by the neighbouring rows): 0x56a0e0
  `SoundGen_dtor` frees a binary tree node after calling itself on the children at +4 and +8, and the tree's reset
  0x56a730 calls it, so it looks like the tree node's destructor; the sound generator's is apparently
  `SoundGen_dtor_0056d500`. 0x4d6340 `getAttributeBonus` and 0x4d6310 `getSkillBonus` each take a sex (0 or 1) and
  return a float at +0xd0 or +0xc8, else 1.0; 0x540370 scales an NPC's x and y by the first and z by the second, so
  they look like the race's weight and height. 0x52c770 `vanilla_NPCBase_getRaceId` reads the head (the loader's `BNAM`
  string at +0xc, or the object at +0xd4), and the NPC writer puts its result in `BNAM`. [open; r57_names §Existing names]
- r47 asked that the other constructor and destructor names from r45/r46 be audited the way 0x51f970 and 0x54ca50
  were; r57/r58 did so for the CS destructors above, and r49's namespace audit re-qualified game names by class, but no
  round audited the game's ctor/dtor names one by one. [open (L); r47_review §patch 2 item 7]
- The `CDAPFN` prefix of `GUESS_CDAPFN_*` 0x411b80-0x411c90 is SafeDisc's (section 8). [open (M); r57_names §disc]

Sources: [r39_backlog](archive/r39_backlog.md), [r42_cs](archive/r42_cs.md), [r42_fight](archive/r42_fight.md), [r43_script](archive/r43_script.md),
[r44_anim](archive/r44_anim.md), [r45_classes](archive/r45_classes.md), [r45_magic](archive/r45_magic.md), [r46_mwse](archive/r46_mwse.md),
[r46_tables](archive/r46_tables.md), [r47_ida_names](archive/r47_ida_names.md), [r47_review](archive/r47_review.md),
[r48_harmful](archive/r48_harmful.md), [r49_cs_compare](archive/r49_cs_compare.md), [r49_game_names](archive/r49_game_names.md),
[r49_locals](archive/r49_locals.md), [r51_game_functions](archive/r51_game_functions.md), [r57_names](archive/r57_names.md),
[r58_open](archive/r58_open.md), [METHOD.md](METHOD.md)

## 8. The disc check and copy protection (game)

- The disc check is no function of its own but part of `_WinMain@16` 0x416e10, at 0x416e59-0x41703b (H). Each drive is
  listed (`GetLogicalDriveStringsA`) and asked its type (`GetDriveTypeA`, 5 = CD). On a CD drive it looks for the disc's
  autorun program file (name at 0x776d6c; `_access` mode 0, so only that it exists) and keeps the drive letter in
  `global_cdDriveLetter` 0x7c6d8c. No CD drive: the message at 0x776e5c, and it quits. No disc: the message at 0x776dec,
  and each Retry lists the drives again (0x416f48-0x41703b). [settled; r57_names §disc]
- `openBink` reads the drive letter too (0x424d39, 0x424ee0), so a movie can come from the disc. [settled; r57_names §disc]
  App (as of r57): reads movies only from the install's `Video` folder.
- `GUESS_CDAPFN_*` 0x411b80-0x411c90 are four levels of a copy protection kit's hooks; their property tables are
  exports (0x775f08, 0x776018, 0x776128 among them). The `CDAPFN` prefix is SafeDisc's. [open (M); r57_names §disc]
- For naming only; the app needs none of it. [settled; r57_names §disc]

Sources: [r57_names](archive/r57_names.md)

## 9. The r47 review: earlier findings checked against MWSE

### 9.1 Method and counts

- r47_review re-checked the r30-r46 findings that name a function, struct offset, field, flag or value against the
  `/MW` programs (MWSE's IDA import: names and typed signatures, no behaviour), MWSE's source (read for facts only:
  field offsets, enum values, patch addresses) and, where those disagree with a note, the bytes of the game. Most IDA
  entries are names and signatures only, so a name match confirms what a function is, not what it computes. "Our name
  at the time" is the last row in `names.tsv` and the pass files, not the live Ghidra name. [settled; r47_review intro]
- Verdicts: CONFIRMED (IDA and MWSE agree), REFINED (they agree and add a type, field name or better name),
  CONTRADICTED (they disagree; the code was re-read), NO DATA. Counts: 79 confirmed, 17 refined, 23 contradicted, 5 no
  data (124 rows, in `r47_review.tsv`). [settled; r47_review intro]
- r47_mwse_ida worked from the IDA export Static sent (functions.tsv, names.tsv, comments.tsv, structs.tsv, types.h):
  comments are mostly argument and type labels at call sites and there are no cross-references, so it answers names
  and field layouts well and formulas poorly. Confidence there: H a name read directly, M one link inferred from label
  order, L a guess. r48's notes were written from the same export, so they confirm names but are not an independent
  check of MWSE. [settled; r47_mwse_ida intro, r47_review §Still needing, §Summary]

### 9.2 Combat and magic rows

- Confirmed (H) by name: 0x517e40 the per-effect resist roll; 0x518460 the per-effect updater; 0x519850 the stat change
  helper; 0x537d40 FindSpellWithEffect; 0x537e50 the counter table lookup; 0x537c50 and 0x5380f0 (names only; r40's
  "dead wiring" claim stays on r40's own byte read); 0x538240 the situational buffs; 0x538330 the potion pick; 0x538940
  the enchanted-item block; 0x538b80 the attack-spell score; 0x54a670 TryCastSelfSpell; 0x52c9b0 abilities, diseases
  and curses start as running effects; 0x52cf40/0x52d010 applied at combat start (`startCombat` 0x530470) and removed by
  `stopCombat` 0x558720; 0x52d0e0 the in-force test; 0x4aa950 cast chance with the magicka check flag; 0x454a60
  CreateActiveSpell; 0x5280f0 AttachNextArrow; 0x5272c0 the fatigue regen name (rest routine 0x52b610 is
  `restRecoverStats`). [settled; r47_review §Summary]
- 0x50f7b0/0x50f7c0: 24 effect slots at actor +0x2f0, 4 bytes each, indexed by MWSE's effect-attribute enum (1
  Sanctuary, 2 Resist Magicka, 3-5 Fire/Frost/Shock, 6-10 the other Resists, 11 Chameleon, 12 Resist Normal Weapons, 22
  Paralyze, 23 Invisibility, 24-27 Fight/Flee/Hello/Alarm; r48 adds 0 AttackBonus and 21 Blind); 0x50f7c0 is a raw dword
  store. [settled; r47_review §Summary]
- The slots are integers: a Resist or Weakness handler (0x462f20 checked) passes the integer type tag and the updater's
  integer branch (0x519110) adds the float delta truncated toward zero; removal subtracts the stored value. r40 1.2 had
  called them a float accumulator. The cast-time magnitude is still `rolled x (1 - r / 100)`. [corrected; r48_harmful §2,
  r47_review §CONTRADICTED 1 over r40_combat 1.2] App (as of r48): `92_wg_combat.js` stores `Math.trunc(share)`.
- The active-effect node byte +0x10 is "harmful": `activateMagic` 0x454a60 fills it from the effect's flag 0x10
  (Harmful); +0x11 is isSummon (MWSE isIllegalSummon, from the IllegalDaedra flag 0x8000), then duration (word +0x12)
  and unresisted magnitude (word +0x14). Effect-table bit 0x20 is ContinuousVFX, not a damage-over-time marker; bits 0x8
  NoMagnitude and 0x1000 AppliedOnce are as r40 read. So every harmful effect with a row in the counter table (0x787950)
  is a counter candidate, not only 14, 15, 16, 18, 23, 27. [corrected; r48_harmful §1, r47_review §Summary over
  r40_combat 2.3]
- CombatSession (0x538f00) fields: +0x1c item, +0x20 spell, +0x28 next action, +0x2c spell score, +0x30 potion score,
  +0x40/+0x44 cast cadence timer and threshold, +0x48/+0x49/+0x4a has-potions/spells/enchanted flags; MWSE's action
  values 1-10 match r42's list; r40's "+0x3c spell list" is the deque starting at +0x34. The Code Patch adds a potion
  cooldown stamp at CombatSession +0x6, absent in the unpatched game. [settled; r47_review §Summary]
- 0x538d60: the werewolf term tests the foe's flag bit 10 only, for an NPC below the level limit. [settled;
  r47_review §Summary] App (as of r47): `77_wg_ai.js` wolfFlee does the same.
- 0x5568f0: MWSE's damage code scales by (100 - slot 12) / 100 with a floor at 0, as r40 1.5. [settled; r47_review
  §Summary]
- 0x7884b0: all 143 entries resolve to handlers whose IDA names fit the effect ids (90-99 Resist, 49-56 Calm to Rally
  pairs, 102-116 summons, 120-131 Bound with 126 the skipped extra spell, 117 fortify attack bonus); ids 17-21 and 22-26
  share handlers. [settled; r47_review §Summary]
- 0x563240: MobManager +4 gravity -627.2, terminal velocity -4005.5, climbable slope 46 degrees and its cosine, +0x24
  ProcessManager. [settled; r47_review §Summary]
- 0x561020: +0x64 is `thisFrameDistanceMoved`; the +0x12c triple is the actor's walk destination (action data +0x60), a
  point. [settled; r47_review §Summary]
- 0x555290 (r48_combat): slots 0 AttackBonus, 1 Sanctuary, 11 Chameleon, 21 Blind, 22 Paralysis, 23 Invisibility match
  MWSE's enum; 0x556660 name and role agree (its use of current Strength rests on r48's read). [settled (M); r47_review
  §Summary]

### 9.3 AI rows

- Confirmed (H): 0x52eaa0 actor +0xa8 scanTimer and +0xac scanInterval; 0x558bc0 the scan; 0x530a20 the fight score with
  Fight, Flee, Hello, Alarm slots at +0x350/+0x354/+0x358/+0x35c; 0x530df0 the greet score; 0x531870 reads the Alarm stat;
  0x531980 the bounty confrontation; 0x531e70 mode 4; 0x530470 AddEnemy; 0x558720 EndActorCombat; 0x571510 the AI
  distance (fraction x 6000 + 1000); 0x5330a0 writes the destination at actor +0x12c; 0x54a7a0; 0x5704b0 witness
  collection; 0x559120 RunCombatTick. [settled; r47_review §Summary]
- r42's "+1.0" scan period is from the bytes; the offset is 0.1 s times the number of actors the process manager held
  when this one was made. [settled; r47_review §Summary, r58_open §17]
- 0x52d770 is the guard test (class id guard): only guards confront for a bounty. 0x5588f0 is our IsValidEnemy;
  0x556320 AddHostilityBetweenGroups. [settled; r47_review §Summary]
- 0x56dd20 reads the player's KnownWerewolf global (MACP +0x690), not the transformed flag. [settled; r47_review §Summary]
- Behaviour state values (MWSE): 0 hello, 2 idle, 3 attack, 4 avoid, 6 flee, 8 walk, 9 alarmed, 12 greet, 0x10
  scripted cast, -1 undecided; r42 called 6 "path travel" (the state a flee leg runs in) and 9 "pursue or arrest".
  [settled; r47_review §Summary]
- Actor flag bits: 2 active, 10 werewolf, 14 spell readied, 16 in combat, 17 attacked, 29/30 PC hidden/detected;
  movement word bits 11 swimming and 13 flying. MWSE form flags: 0x2 modified, 0x20 deleted, 0x400 persistent, 0x800
  disabled, 0x2000 blocked (r41's header mask 0x2420 = deleted, persistent, blocked). MACT+0x228 is `actorType` (0
  creature, 1 NPC, 2 player); ForceSneak and its siblings are MACH+0x565..0x568. [settled; r47_review §Summary,
  r47_mwse_ida §8]
- Bit 20 is the arrest-in-progress bit: `aiCancelArrest` 0x531c30 clears it; it is set by `crimeWitnessed` (0x53111a)
  and the arrest's own step 0x531a00, not by the arrest start 0x531980. Bit 27 ("unaware") is set by a weapon hit, a
  projectile hit and a harmful spell when the victim has not detected the attacker (0x5572fc, 0x573b55, 0x5174e4).
  [settled; r58_open §17, r47_review §Summary]
- The group's start-combat reason values (0x556de0): 0 responding to an attack, 1 began the attack, 2 arresting the
  player, 3 a friend was killed, 255 none. r47 had read them as 1 aggressor, 0 assaulted, 2 crime, 3 murder (M-H).
  [corrected; r58_open §17 over r47_review §Summary]
- 0x53a460 is a ProcessManager timer poll; ProcessManager +0x19 is the re-decide byte (MWSE only guesses "force new
  actions"); +4 planner list, +0x1c critical section, +0x58 count, +0x5c planners, +0x82c AI distance (0x56f250). 0x53a200,
  which MWSE names a path planner constructor and r42 read as building the 5 s / 3 s / 1 s timer set, builds a global
  timer list (0x7cfb20) that no object owns. [corrected; r58_open §17 over r47_review §Summary (class unsettled)]
- MWSE patches the random path-grid node pick at 0x549e76 (flee) and 0x5339d8 (wander) because the unpatched game
  crashes on a path grid with no nodes; r42 2.3 covered only "no path grid". [open (M); r47_review §Summary,
  §Still needing]

### 9.4 Script, sky, animation, cell and CS rows

- 0x505770 is the dispatcher; 443 of the 445 opcode names in r43's table equal MWSE's list at the same numbers. The two
  MWSE lacks are CenterOnCell and CenterOnExterior (0x10D6, 0x112A); r43's names stand on the function table. [settled;
  r47_review §Summary, r58_open §18]
- Sky: 0x43ec20 r43_sky's cloud chain (`updateClouds`, applied in r46); 0x440c80 the whole weather tick; 0x441990 the
  hourly re-roll. Weather controller +0xc is `daysRemaining`, +0x174 `hoursRemaining`. [settled; r47_review §Summary,
  r47_mwse_ida §8]
- Animation: the reference travel distances at +0x3AA and the movement and weapon rates at +0x4D8 and +0x4DC, the slot
  arrays and offsets of r44 1a, the head look target fields and the blink countdown match MWSE. 0x540a90's name agrees
  with r44's role. [settled; r47_review §Summary]
- The animation state byte +0x9a is `animGroupIdle2`, the second idle group (`selectActorAnimIdle` 0x53ded0), not a
  wander flag. It has two readers: 0x53f2d0 picks an idle only while it is 0, 0x53e020 ends that idle and clears it.
  [settled; r109_autoequip_shields_disabled_lists §6, r47_mwse_ida §8]
- 0x53fba0 is `actionDataStateMachine`. 0x745b78 (r44's PlayGroup path) is `patchPlayGroup`, Code Patch code, so the
  PlayGroup flag reading there may be the patch's. 0x5295d0 (`MACT::jumpingFalling`), 0x527a60 (`fatigueUseJump`) and
  0x526f70 (`calcNPCWalkSpeed`) exist as functions. [settled; r47_mwse_ida §8]
- Lipsync and blink fields of the actor's animation data: +0x2e8 head geometry, +0x2ec lipsync level, +0x2f0 countdown to
  the next blink, +0x2f4 the head morph's clock, +0x2f8/+0x2fc talk morph start and end, +0x300/+0x304 blink morph start
  and end. r44 1g had +0x2e8 as a controller, +0x2ec a mode and +0x2f8 the blink return. [corrected; r48_harmful §3,
  r47_review §patch 2 item 6 over r44_anim 1g]
- Cells and land: 0x4872a0, 0x48eb70, 0x489050 (H) and 0x48fc90 (M) and the offsets match r44_cells; r45_ltex's offsets
  match, and 0x4cac10, 0x4c97c0, 0x4cec60, 0x4caf40 fit r45's roles (M). r45's VTEX rule (same plugin only, 0 is
  default) is not in MWSE; it stays on r45's byte reads. [settled; r47_review §Summary, §Still needing]
- CS: 0x538f00 writes slot +0x10 (IDA: the two vtable slots are `save` and `saveRecordSpecific` 0x537e40); 0x5369f0 is
  the CS loader whose game twin 0x4de380 has the same name; 0x547bb0's game twin 0x4eee10 is `setDisabled`; ZNAM sets
  the disabled flag in both loaders; 0x5386e0 is the reference block writer. [settled; r47_review §Summary]
- Code Patch labels: about ten `/MW` labels agree with ours by name only (0x736370, 0x7365e0, 0x736680, 0x7366d0,
  0x736ae0, 0x736ba8, 0x736ce0, 0x736d60, 0x745b78, 0x745fc0); eleven differ (0x736200, 0x736a20, 0x736a70, 0x736d00,
  0x736d14, 0x736f80, 0x745e30, 0x745990, 0x7362e0, 0x736be0, 0x736ed4) and were never compared with the bytes of
  `/Morrowind.exe`. [open (L); r47_review §Summary, §Still needing]

### 9.5 Checks handed to Ghidra by r52_misc, and where they were answered

| Address | Question | Answer |
|---|---|---|
| 0x736d60, 0x736d88 (patched) | Fix 24's clock in `ChooseCombatAction` 0x538f00 | The float 0x7c6708, seconds the world has been simulated, rounded to whole seconds and kept in 16 bits (stamp on the fight session +6); a drink is allowed at a difference of 6 or more [settled; r58_open §1] |
| 0x40e8a0 | Are world controller +0xe0 (teleporting disabled) and +0xe1 (levitation disabled) reset at a new game and written to the .ess? | Not answered [open; r52_misc §For your Ghidra, r67_teleports §1] |
| 0x48c0d0 | Which list a carried light's loop sound is in | StopSound goes through three lists: lights' sounds, loops and record sounds, voices and one-shots [settled; r58_open §25] |
| string 0x7b4314 | `[MenuStates]` numbers | `ui_saveMenuPosition` 0x596fa0, `ui_loadMenuPosition` 0x5972c0 [settled; r58_menus §2] |
| 0x5f57b0 | HUD bars' corner anchor | Not an anchor: the fill bars' click handler, which opens the stats menu [settled; r58_open §21] |
| 0x5a9300 | Do race or class edits call `calcActorAutoSpells` 0x4d78f0? | Every review edit ends in the birthsign OK routine (0x5a9300 to 0x5a9150), which picks the auto-calculated spells again [settled; r58_open §19] |

Sources: [r47_mwse_ida](archive/r47_mwse_ida.md), [r47_review](archive/r47_review.md), [r48_harmful](archive/r48_harmful.md),
[r52_misc](archive/r52_misc.md), [r58_open](archive/r58_open.md), [r58_menus](archive/r58_menus.md), [r67_teleports](archive/r67_teleports.md)

## 10. The name tables in this folder

These files stay in `cs-ghidra/` unchanged. Program names in the early files are the "TES CS" project's
(`/Morrowind.exe`, `/Morrowind.Original.exe`, `/TES Construction Set.exe`); from r47 on, `/CS-Ghidra/...` or a short
`cs`/`game`.

| File | Rows | What it holds |
|---|---|---|
| [names.tsv](names.tsv) | about 10,000 | Every name written into Ghidra, beside the old name (program, address, old, new, plate, params renamed, status). The later row for an address wins. Status values include `renamed`, `renamed_ida` (r47), `renamed_ns` and `renamed_g7` (r49 game), `renamed_fix` (the five MWSE mislabels), `renamed_bytes` (r57/r58 mislabels), `created`, `created_g7`, `confirmed`, `kept`; also a block of parameter renames and table labels. r51 and r57 rows are not in it |
| [r1_signatures.tsv](r1_signatures.tsv) | 445 | The script functions by opcode (0x1000-0x11BC): name, alias, statement arguments, reference prefix rule, basis (from r1_compiler) |
| [r39_backlog_names.tsv](r39_backlog_names.tsv) | 53 | r39 backlog proposals (41 `/Morrowind.exe`, 12 CS): current, proposed name, confidence, role |
| [r39_down_names.tsv](r39_down_names.tsv) | 31 | r39 knockdown/fatigue proposals (Original) |
| [r39_ranged_names.tsv](r39_ranged_names.tsv) | 57 | r39 ranged combat proposals (`/Morrowind.exe`) |
| [r39_settle_names.tsv](r39_settle_names.tsv) | 71 | r39 settle-pass proposals (`/Morrowind.exe`) |
| [r39_spells_names.tsv](r39_spells_names.tsv) | 47 | r39 combat spell choice proposals (`/Morrowind.exe`) |
| [r39_wear_names.tsv](r39_wear_names.tsv) | 32 | r39 weapon and shield wear proposals (`/Morrowind.exe`) |
| [r39_plates.tsv](r39_plates.tsv) | 421 | Plate comments for the r39 names that could not be written then (210 Original, 199 `/Morrowind.exe`, 12 CS) |
| [r40_combat_names.tsv](r40_combat_names.tsv) | 54 | r40 combat and resist proposals (Original) |
| [r40_cs_names.tsv](r40_cs_names.tsv) | 224 | r40 CS proposals (184 high): record class vtable slots, loaders, savers |
| [r40_mcp_a_names.tsv](r40_mcp_a_names.tsv) | 61 | Code Patch pass A: functions the patch changes (`/Morrowind.exe`), with fix numbers |
| [r40_mcp_b_names.tsv](r40_mcp_b_names.tsv) | 68 | Code Patch pass B (47 `/Morrowind.exe`, 21 Original) |
| [r40_mcp_c_names.tsv](r40_mcp_c_names.tsv) | 7 | Code Patch pass C (barter haggle and similar) |
| [r41_cs_names.tsv](r41_cs_names.tsv) | 18 | r41 CS loaders and savers (17 CS, 1 Original) |
| [r42_cs_names.tsv](r42_cs_names.tsv) | 31 | r42 CS dialog procs and corrected names |
| [r42_fight_names.tsv](r42_fight_names.tsv) | 24 | r42 combat-loop helpers (Original) |
| [r42_game_names.tsv](r42_game_names.tsv) | 279 | r42 game coverage pass: 207 carried from `/Morrowind.exe`, 72 new (Original) |
| [r43_script_names.tsv](r43_script_names.tsv) | 110 | Script interpreter helpers (Original) |
| [r43_sky_names.tsv](r43_sky_names.tsv) | 42 | Sky and weather (Original) |
| [r44_anim_names.tsv](r44_anim_names.tsv) | 18 | Animation (Original) |
| [r44_cells_names.tsv](r44_cells_names.tsv) | 51 | Cell manager, loader thread, cell and reference loading (Original) |
| [r45_classes_names.tsv](r45_classes_names.tsv) | 325 | NIF create functions and constructors, record and Mobile class ctors, dtors and slots (Original) |
| [r45_magic_names.tsv](r45_magic_names.tsv) | 154 | Effect handlers by id, with "no function" rows (Original) |
| [r46_classes_names.tsv](r46_classes_names.tsv) | 277 | Record class slots 1 Load, 2 Save, 9 CopyFrom etc., many at addresses with no function then (Original) |
| [r46_mwse_names.tsv](r46_mwse_names.tsv) | 871 | MWSE address names applied (734 game, 137 CS) with status renamed, thunk_renamed, kept, conflict, missing, skipped_generic, dup |
| [r46_tables_names.tsv](r46_tables_names.tsv) | 2525 | UI id stubs `UIId_*` (1228 per game build), CS dialog procs and command handlers (69) |
| [r47_ida_names.tsv](r47_ida_names.tsv) | 3270 | Each of our names the IDA pass replaced (`renamed`) or kept (`kept ours`), beside the IDA name; the five doubted ones marked |
| [r47_review.tsv](r47_review.tsv) | 124 | The r47 review: note, address, our name at the time, IDA name, IDA signature, verdict, confidence |
| [r49_cs_names.tsv](r49_cs_names.tsv) | 12 | Examples of the r49 CS pass (created thunks, class audit renames) |
| [r49_cs_data_labels.tsv](r49_cs_data_labels.tsv) | 699 | MWSE IDA data labels in the CS (`.data`, `.rdata`, `.idata`), not compared or written in r49 |
| [r49_game_names.tsv](r49_game_names.tsv) | 1099 | Every r49 game change: address, old, new, why (fix, namespace, G7) |
| [r51_game_functions.tsv](r51_game_functions.tsv) | 2723 | Astra functions created in the game: address, name, Astra's end, Ghidra's end, status |
| [r52_cs_data_labels.tsv](r52_cs_data_labels.tsv) | 372 | The IDA data labels that would name CS data with only an auto label in ours |
| [r57_names.tsv](r57_names.tsv) | 2352 | r57 names: program (cs/game), address, kind (function/data), old, new, confidence, evidence (byte-match score, rule) |
| [mcp_changed_functions.txt](mcp_changed_functions.txt) | 307 | Functions of `/Morrowind.exe` the Code Patch changes: start, end, bytes changed, name; plus the two added blocks (from r33's byte comparison, 2026-12-08) |

[settled; folder listing, r46_mwse intro, r47_ida_names §Files, r51_game_functions §Files, r57_names intro, r33 via
mcp_changed_functions.txt header]

Sources: [r46_mwse](archive/r46_mwse.md), [r47_ida_names](archive/r47_ida_names.md), [r49_cs_compare](archive/r49_cs_compare.md),
[r51_game_functions](archive/r51_game_functions.md), [r52_cs](archive/r52_cs.md), [r57_names](archive/r57_names.md)
