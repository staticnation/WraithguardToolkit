# Open questions across the cs-ghidra notes

Gathered 2026-12-23 when the notes were consolidated by topic: every question still open after all rounds (q1 to q7,
r1 to r67) are applied. Each topic's section lists its questions; the facts already settled are in that topic's file,
where an open fact is tagged `[open ...]`. Columns: the round(s) that raised it (a tag like r58_open §7 is section 7 of
`archive/r58_open.md`), the question, its confidence when noted (H/M/L; open or unread = never read), the Wraithguard code
that depends on it (`.js` files are in `viewer-shell/ui/src`), and priority by app impact where a note gave one.
The earlier list, swept 2026-12-21 with its Settled by column and the applied-in-the-app list, is kept unchanged as
`archive/OPEN-2026-12-21.md`.

Ghidra checks still waiting (PLAN.md row 13, behind the ZNAM default): does anything in the CS call 0x547bb0 from a
dialog? The second check, whether Morrowind.exe's reference loader 0x4de380 reads ZNAM in plugins as well as saves, is
answered yes by r65 §7 with r44_cells §2 (see records_and_files.md).

## Records, plugin and save files ([records_and_files.md](records_and_files.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| tes3 SAVES.md; stack 79 | The save loader's minimum and layouts for Play's `.ess` export: which records and `PCDT` subrecords it needs (SNAM, NAM9, ENAM, LNAM, AADT, KNAM, ANIS, WERE left out), the record order, `ACDT` past the vitals, `PNAM` past the flag word, the header `GMDT`'s three unknown floats and day, `GAME`'s `GMDT` past the cell, the player `NPC_`'s `FLAG`; for step 2, how a changed reference's `FRMR` names its plugin and whether `MNAM` marks save records. Read the loader beside the player record's writer 0x566770 (TODO.md "Play's .ess export") | L | toolscore/src/save_ess_write.rs, ui/src/95_wg_play_save.js `essSnapshot` | H |
| r41_cs 2; PLAN 13 | Does anything in the CS call 0x547bb0 (setDisabled, flag 0x800) other than the loader 0x5369f0, and is any caller reached from a dialog (the reference dialog 0x41ef80 first)? None would mean the CS cannot set ZNAM. (The second PLAN 13 check, whether the game reads a plugin's ZNAM, is answered: yes, r65_leveled_spawns 7.) | M | ui/src/17_cell.js `hideStartsDisabled`, ui/src/02_body.html `#p_startdis`, editcore/src/verify.rs `save_flag` | M |
| r2_load_prefs 1 | Which reference counts as first for an NPC placed twice (expected: the first instantiated, by cell load order) | M | places.rs | L |
| r25 R25-9 | The persistent flag's default for a new NPC_ (dialog init path not found) | M | places.rs | L |
| r23 5; r13 7 | Persistence is positional (before NAM0); the tail of the cell loader was not read fully | M-L | places.rs |  |
| r13; r23 5; r25 21 | First brush stroke: what LAND the CS makes (r23 reads DATA = 9, no VCLR, no VTEX, medium) | M | 72_wg_landbrush.js | L |
| r42_cs 5; r23 5 | How the CS writes LAND on re-save (VNML from recomputed normals, VHGT steps and clamp) | M | Editor | L |
| r42_cs 4; r41_cs 3 | What triggers the CS's on-demand read of a master's LAND and PGRD from the stored offsets | M |  |  |
| r41_cs 3 | Role of 0x50f620 (looks like the plugin-wide pass that runs 0x503a40 / 0x503b50) | L |  |  |
| r13 CS | Meaning of the CS editing flag form 0x4d8 bit 3 that gates whether land layers are read | L |  |  |
| r13 4 | The 17x17 per-vertex template byte of 1 (DAT_006d3180) | L |  |  |
| r45_ltex a | A plugin with LTEX after LAND gets unmatched textures (derived from the code, not tested with data) | M | gardenfell LTEX |  |
| r45_ltex d | Two LTEX with the same INTV in one plugin: the first in global list order wins | L-M | gardenfell LTEX |  |
| r45_ltex 4; TODO | Count of Tribunal/Bloodmoon tiles whose textures depend on cross-file INTV (data, needs the masters) | M | gardenfell LTEX | L |
| r45_ltex 2 | Whether the CS clears LTEX INTV between files on load; how often a used master LTEX is left unwritten on save | L/M |  |  |
| q1_save a | Which of the data handler's +8 and +0xc object lists holds which record types | M | editcore build.rs `cs_order` |  |
| q1_save a | Name of the sound-list loop after the RACE list (mode toggle 0x573890/0x5738a0) | open |  |  |
| r41_cs 3 | Does SavePluginFile's call to 0x4f3f90 strip dialogue hyperlinks at every save? | M |  |  |
| r3 1a | Value of DIAL stub DATA's 3 padding bytes (+0x15..+0x17): zeros or stale memory | L |  |  |
| r2_load_prefs 4; r3 1b | Class of the stub's tag 0x47494e41 ('ANIG', subrecord 'AGTY'), and of the stub overriders 0x49ba60 (vtable 0x67360c) and 0x56d5b0 (vtable 0x676b0c) | L |  |  |
| r46_classes 1.1 | The game's shared SaveWithHeader 0x4eeab0 masks header flags with 0x420 | M |  |  |
| r4 Recommendation | Which spelling of an interior cell name is kept when two plugins differ only in case | M |  |  |
| r13 6 | Whether a 64-byte CELL NAME is terminated (depends on the buffer being zeroed) | open |  |  |
| r44_cells 1.2 | An AMBI inside an exterior CELL would overwrite the land pointer and grid x/y slots | M |  |  |
| r5 Save | Flag 0x40 is the CS's "moved" flag on a reference (inferred from the setter and FUN_005384b0) | M |  |  |
| r5 Save | A CS-saved plugin that only edits a moved reference re-emits MVRF + CNDT in the home cell (code path; no real plugin inspected) | M | editcore build.rs |  |
| r44_cells 1.2 | Game: a moved reference whose FRMR finds no object is created new and its move dropped (pending record flagged 8) | L-M |  |  |
| r44_cells 1.2 | Game lazy pass: the cell's moved-out id list +0x54 keeps a reference moved away by another plugin from coming back | M |  |  |
| r13 1 | Which extra-data kind each of the CS's 12 clear helpers (FUN_0053ced0) clears | M |  |  |
| r25 R25-8 | What a reader does with a PGRD whose PGRC is longer than the one-byte edge counts say | M | 54_wg_pathgrid_edit.js | L |
| r2_load_prefs 3 | A game-side equivalent of the CS's constant-effect forcing (no "forced Self range" string in the game) | M |  |  |
| r3 2 | SPEL post-load: the exact range replacement (helper 0x403a85) and the 100 cap's semantics | M |  |  |
| q1_save c; r2_load_prefs 3 | ENCH Constant Effect: which two 16-bit fields are zeroed (cost and charge assumed) | M |  |  |
| q3_q6_dialogue_load | FUN_00549a80: meaning of bit 3 of +0x4c for CONT, NPC_ and CREA (trapped soul check) | open |  |  |
| q3_q6_dialogue_load | Does the game's dialogue window clip INFO text over 512 characters on display? | unread |  |  |
| q3_q6_dialogue_load | Book export: how high-bit bytes fare in the C locale's `isalnum` | M |  |  |
| r3 6; r5 2 | Weapon types 128-249: the crash on the player's first hit and the animation group path (derived, not run); what the CS does later with a negative type | M-H/M |  |  |
| r44_cells 2.1 | MNAM (flag 0x2000) as a save-game marker; field names of the save-only subrecords | M/L |  |  |
| r46_classes 4 | Roles of record vtable slots 13, 16, 17, 20, 32, 45, 49, 50, 57, 60, 64, 65, 68, 70, 74, 75, 78; slot-9 CopyFrom semantics beyond APPA and BODY; NPC/Creature instance interfaces | L |  |  |

## The world: cells, land, water and doors ([world_and_cells.md](world_and_cells.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r23 §5; r13; r25 R25-7 | First CS brush stroke: does the LAND the CS writes then have DATA = 9 with no VCLR and no VTEX? Which of 0x5158a0 / 0x516000 is the height brush (r25 names 0x516000)? | M | 72_wg_landbrush.js; places.rs `flat_land` | L |
| r23 §5 | No joining of land across cell edges (mesh builder 0x4cc490 sees only its own cell's arrays) | M-H |  | L |
| r44_cells §1.1 | Exterior cache eviction (0x48fa00): only cells outside the ring mask, oldest first by a plain array shift; slot state values 0-4 | M-H |  | L |
| r44_cells §1.1 | Ring load order from the table at 0x789ff0 (centre, edge neighbours, 3x3 corners, outer ring) | M |  | L |
| r58_open §29 | Ring-mask bit 0x80 = north-east (by the pattern only) | M | none | L |
| r44_cells §1.1 | A missing exterior cell on a shift gets a synthetic one via 0x4c1730 when within +-99999 | M |  | L |
| r44_cells §1.4 | When exactly a left cell is unloaded (0x4bab00 only as the cache decides) | M |  | L |
| r44_cells §1.3 | Persistent-part references split to +0x30 (NPC_, CREA, NPCC, CREC) and +0x40 (others) | M-H |  | L |
| r44_cells Limits; OPEN.md | Helpers not read in code: 0x4dba10 / 0x4dba60 (reference searches), 0x4dc480, 0x4c1730, 0x4ce0e0 (roles from callers and Astra names only) | M/L | 18_cellpreview.js | L |
| r44_cells Limits | How 0x4dd6a0 handles the +0x54 list; meaning of bits 4/8 of a moved record | L-M |  | L |
| r44_cells §1.3 | Moved records swept by the respawn/expiry pass 0x4e29b0 | M |  | L |
| r44_cells Differences 3 | A replaced reference is found only in the loading cell's three lists, top-byte-zero FRMR matching by low 24 bits | M-H | ordercore refs (Preview) | L |
| r44_cells Differences 6 | Does the Preview leave a moved reference with a missing destination in its home cell, as the game does? | M | cellviewer/commands.rs `refsMoveDropped` | L |
| r44_cells Differences 1 | Do real mods omit LTEX for the land they edit (so the Preview's load-order fallback shows)? | H (code) | gardenfell-world world.rs `ltex_for` | L |
| r65_leveled_spawns §6 | The caller of `isLocationMarker` 0x4f1030 (vtable slot asked before 3D is made) | M |  | L |
| r67_teleports §4 | A left cell's references keep their variables and their scripts go on when it loads again | M |  | L |
| r52_misc §14; r67_teleports §3 | What sets door flags 0x400 / 0x800 (likely the collision jam in `VsMovingActivators` 0x551af0) | M |  | L |
| r67_teleports §3 | Direction in which a non-player touched by a moving door leaf steps aside | M |  | L |
| r52_misc §9 | Does the AI ever ask an NPC to use a load door? | unread | 95_wg_play.js | L |
| r52_misc §9 | `sWerewolfRefusal` for containers and other things (not read in full) | M | 95_wg_play.js | L |
| r56_land_blend §6 | When the CS redoes the neighbours' texture blending while painting | M |  | L |

## The Construction Set's script compiler ([script_compiler.md](script_compiler.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r1_compiler §Q4; r15 §1a; r33 | What does a bare name that is only another script's local (lookup case (d), type 'V') compile to: a reference with no index (r1, inferred) or the "script.var" ('M') form writing the record's shared locals (r15)? r33 found the unpatched game's 'M' read uses the reading script's own local. | M | check.rs `advice` (other-script-local warning) | M |
| r22 §4 | Recompile All on a script that no longer compiles: is its bytecode really replaced by an empty output (code size 0, no locals) and marked modified? Code path read, outcome not run. | M | none (no recompile-all in the app) | L |
| r7 §2, §3 | GetFactionReaction (0x1153) in an expression: the game's evaluator FUN_004790e0 parses no faction operands; what FUN_00505770 then uses as faction1 / faction2 was not traced. OPEN.md points to r43_script, which only lists the handler. | M-L | editcore mwscript (expression form writes no amount) | L |
| r1_compiler §Q5; r11 row 38 | What the game does with a comma byte copied raw into a compiled expression. | I | check.rs `cs_expression` (comma warning) | L |
| r11 row 3 | Aftermath of a line of 512+ characters: the reader overruns into the neighbouring word buffer and compiling carries on; is the script then refused (error flag 0x6d61c0) or stored? | M | check.rs `line_checks` | L |
| r11 row 9 | Can a very long id in an error message overflow FUN_00559a10's 260-byte buffer and crash the CS? | M | none (note only) | L |
| r15 §4 (r11 row 24) | Exact message the CS gives for `(` glued before an id and `->` (the stale previous word is looked up). | M | check.rs `quirks` | L |
| r11 row 23 | A second `->` on an if / while / set line fails with "Could not find variable or function" (rule read, not run). | M | check.rs `line_checks` | L |
| r11 rows 4, 5, 8, 20 | Outcomes of leading-symbol dropping, non-word characters ending a word, the dotted `ref.var` id check, and `set x to-1` / `to5` giving an empty expression: decompile read, aftermath not run. | M | check.rs `line_checks`, `quirks`, `refid_words`, `cs_expression` | L |
| r11 row 26 | `short s`, `float f` and similar: the declared name points into its own keyword and can never be found. | M-H | check.rs `check_script_start` | L |
| r11 row 28; q4_q5_script_runtime §Q4a | No per-type local count limit and no name-length limit besides the 4096-byte name block. | M | compiler.rs (MWEdit's 255 / 32 limits, stricter) | L |
| r11 row 31 | int slots truncate (`2.5` reads 2, `1e3` 1, `0x10` 0, `5abc` 5); float slots read `1e3` as 1000 but no hex. | M-H | check.rs `cs_slots` (`literal_cut`) | L |
| r1_compiler §Q3; q4_q5_script_runtime §Q4b | A variable in a pure number (atof / atoi) slot reads as 0 with no message: inferred from atof / atoi, not run in the CS. | I | check.rs `cs_slots`, `cs_refuses` | L |
| r1_compiler §Q1, §Legend | Signatures of 0x1030, 0x1031, 0x1060, 0x1061 (outside the case lists, inferred Set/Mod `val`), and the AI functions' trailing reset word (only measured, not parsed). | I | data.rs AI flags | L |
| r22 §5 | Do 0x13A-0x141 (ToggleFogOfWar .. OutputObjCounts) take the same emit-opcode-only path as the other console words? | M | data.rs console group | L |
| r11 row 1; r15 §3 | CR-only script text: does a `;` comment really swallow everything up to the next LF (the rest of the file)? | M | check.rs lone-CR and comment warnings | L |
| r15 Ranked differences | PositionCell given a region name compiles and the game silently does nothing (stated, not shown read). | open | check.rs (needs cell and region lists; not done) | L |

## The game's script interpreter ([script_runtime.md](script_runtime.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| Play 2026-12-26 (stack 76) | `animateLipsync` 0x470780 while speaking: is the clock (Talk Stop - Talk Start) x level, or Talk Start plus that? | M | 18_cellpreview.js `WgBlink.time` | L |
| Play 2026-12-26 (stack 76) | The joystick: where its on flag (this+0x18f0) comes from, how its axes move and turn the player (0x568910), and how DirectInput numbers an XInput pad's buttons. | L | 95_wg_play.js `JOY_STD`, `pad` | M |
| Play 2026-12-26 (stack 60+) | `ref->Enable` / `ref->Disable` on an id placed only in cells not loaded (CharGenClassNPC on the ship and dock): which reference does the game bind when several are placed, and is it found across unloaded cells? Play keeps the call by id and does it on the first reference when that cell loads. | L | 73_wg_scripts.js `call`, `bindScene` (`_idOff`) | M |
| r12 row 17 | A killed script (size field +0x3C set to 0) stays dead for the session; is it revived when the data is re-read (a save load), or only by a restart? | M | 73_wg_scripts.js dead-script map (Reset clears it) | |
| r12 row 18; r10 §5 | An out-of-range local index (more locals than an old save holds) logs "Trying to access / set ..." and then reads or writes anyway: confirmed only from the strings and branches, not run. | M | Editor: a warning when a script's local count changes (needs the save) | |
| r12 row 5 | `set` of an overflowing value to a long gives 0x80000000 through ftol: the exact edge value was not confirmed. | M | 73_wg_scripts.js `fit()` | |
| r12 row 6 | A float local or global is stored as a 32-bit float and compared in extended precision against a double literal, so `if ( f == 0.1 )` after `set f to 0.1` is false: read, not run. | M-H | check.rs `cs_expression` warning; 73_wg_scripts.js Math.fround | |
| r12 row 7 | Short and long globals are stored as a float and truncated on read, not on write (`set g to 2.7` keeps 2.7). | M | 73_wg_scripts.js (globals cut on write) | |
| r22 §6 | Does the CS let a literal, a global or a `ref.var` through as GetSquareRoot's operand inside an expression (where the game's evaluator then fails the script)? | M | check.rs (GetSquareRoot info not done) | |
| r22 §6 | Random's 0..32767 range is the CRT rand's, taken from the runtime, not read in the exe. | M | 73_wg_scripts.js `rand15` | L |
| r58_open §30 | With Random last in a condition (`if ( 50 > Random 100 )`) is the comparison kept? In `set`, is an operator after a Random under 256 lost (0x47912b-0x479164)? Does a maximum that is a multiple of 256 read as 0 (a division by zero) in a condition? | M | check.rs `game_bugs` (warning not added) | L |
| r12 row 13 | Is there any limit on the length of an elseif chain in the game? None was found (Left/Right eval are the condition errors); not tested in game. | M-L | check.rs warning at 20 elseifs ("very long chains are fragile") | |
| r12 row 24; r10 §5 | `ref.var` read on a ref with no script instance returns 0: the read path (evaluator case 'R') was inferred from the write path. | M-H | 73_wg_scripts.js `readRemote` | |
| r10 §5 | Does `ref.var` work on a ref in an unloaded cell that still has a script block in the data handler's cell list? | L | | |
| r12 row 21 | Is a `ref->` id resolved once at bind time (0x500510 with its second argument set, from FUN_004fdb00) and cached in the compiled code, or looked up on each run? Inferred from the xref and the patch-in-place code. | M | check.rs `cs_placed`; 73_wg_scripts.js `target()` | |
| r12 row 31 | Does the frame function (0x41aaf0) really skip all scripts while the game window is inactive (GetActiveWindow test, flag 0xb4dd)? | M | | |
| r12 row 26 | A script on an item inside a container or NPC runs only while its owner ref runs (0x49a4c0), never on an unloaded ref. | M-H | Checker: optional info for scripts on items | |
| r12 row 27 | Which menus set MenuMode (world+0xd6): the list of menus was not read one by one. | M | 73_wg_scripts.js `menuOpen()` | |
| r12 row 29; r39_settle §7 | What sets OnActivate's event bit 2 when the player activates, and what bits 1 and 2 each mean (r39_settle labels 1 "activated", 2 "another event"; the OnActivate case reads 2). | M | 73_wg_scripts.js `_activate` | |
| r39_settle §7 | GetAttacked (actor flag 0x20000) is never cleared by code; does the save loader or an actor rebuild overwrite the whole flag word? | M-H | 73_wg_scripts.js `A.attacked` | |
| r42_fight §3 | OnPCHitMe is never cleared by the engine in any function read; not every user of the string 0x7b1cf8 was searched. | M-H | | |
| r22 §3 | Enable on an NPC or creature: the details of the AI re-attach and placement re-init (0x5636a0). | M | | |
| r43_script §2.2, §3 | Does DontSaveObject stop SetDelete's "modified" mark? The SetDelete case reads "always marks", the DontSaveObject line lists SetDelete among the calls it affects. | M | | |
| r43_script §2.2 | Does the scale setter (ref vfunc +0x124) clamp the value? | M | 73_wg_scripts.js scale map | |
| r34 | SetAngle's own change (0x506e55-0x506eca) was not compared between the unpatched and patched builds. | unread | 73_wg_scripts.js SetAngle | |
| r43_script §2.2 | GetStartingPos / GetStartingAngle follow the stored placement block that Position and SetPos write; what Move and MoveWorld do to that block was not decoded. | M | 73_wg_scripts.js `_startAt` | |
| r15 §1c; r43_script §2.2 | PositionCell: is the name compared with the player's current cell (r15) or the ref's (r43), and can a named exterior cell match through 0x4ba9b0 (r15) or only an interior (r43)? Is the vfunc +0x20 string the plain cell name? | M | 73_wg_scripts.js `positioncell` (cell check open, TODO.md "Scripts against the game") | |
| r43_script §3 | Fall: what the actor's vfunc +0x50 called with 1 does (fall / knock-down handling assumed). | M | | |
| r43_script §2.2 | PlayGroup / LoopGroup: what the optional flag argument does inside 0x470ae0 (the case does not read the flag as an integer). | M | 73_wg_scripts.js flag 0/1/2 handling from the docs | |
| r52_misc §7; r37 §1 | Does the unpatched StopSound mute a carried torch's loop (the Code Patch's fix 95 note says so)? Which of 0x48c0d0's lists does a held light's loop go into? | L | 73_wg_scripts.js `stopsound` | L |
| r22 §2 | What a negative stack count means past the readers (AddItem with a negative count flips the stack sign). | M | | |
| r37 §1 | GetWeaponType on a lockpick or probe: what the byte at record +0x5c holds for them. | L | | |
| r10 §2 | Are constant-effect and ability instances in the actor's active-effect list (actor+0x1c4) that GetEffect walks? | L | | |
| r43_script §2.4 | ModHealth / ModMagicka / ModFatigue add to the base through 0x401060: does the current value move with it? | M | 73_wg_scripts.js (max += v, hp += v) | |
| r46_todo §2 | PlaceAtMe in an exterior: does the terrain-height check 0x48e410 lift or clamp the copy's z? | M | 73_wg_scripts.js `placeatme` | |
| r46_todo §2 | PlaceAtMe: does the copy take all three of the anchor's rotation floats (anchor+0x2c)? | M | 73_wg_scripts.js `placeatme` (keeps the heading only) | |
| r46_todo §2; r43_script §2.5 | The placed ref's script instance (0x4e7050) is created at placement; does its script first run on the next script pass? | M | 73_wg_scripts.js `placeatme` | |
| r43_script §3 | ShowRestMenu: the bed and setting conditions under which it prints "not allowed" instead (0x56f810). | M | | |
| r52_misc §6 | Are the world controller's teleport and levitation switches (+0xe0, +0xe1) saved in the .ess and reset by a new game (`resetStateOnLoadGame` 0x40e8a0)? | L | 73_wg_scripts.js, 93_wg_magic.js | M |
| r43_script §3 | SetPCVisionBonus writes through 0x56b830 (the Mod form's setter): call site read only. | M | | |
| r43_script §3 | ClearInfoActor (0x4b2170): it clears the actor stored on the current info line; callee not decoded. | M | | |
| q4_q5_script_runtime §Q5 | Where plugin INFO text, BOOK text and record names are loaded with a size (probably table-driven); no run-time limit was found. | M | verify.rs:429 (INFO 512), verify.rs:413 (BOOK 29000) | |

## Dialogue, the journal and books ([dialogue_and_journal.md](dialogue_and_journal.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| q3_q6_dialogue_load §"Matching IDs" | Which record tags the CS's global object table (FUN_0049a390) holds, so "Matching IDs" covers exactly them | unread | verify.rs `object_tags` | |
| r10 §4 | Does the "Dialogue CompileAndRun" compile (mode 2) go on after a bad statement (retry loop at 0x4f737d) or abort? | L-M | | |
| r10 §4 | Is there really no per-function restriction on result scripts (no mode-2 deny list beyond the mode==1 tests)? | M-L | | |
| r14 §1 | Sticky delete: does any code path clear INFO bit 5, or does a redefinition without DELE always stay deleted? | M-H | dialogue.rs `resolve` | L |
| r14 §3; OPEN.md (r14 49) | Is the global dialogue list (world +0x3c) that hyperlink marking walks in load order (list append unchecked)? | M | dialogue_graph.rs `matches`, 52_wg_dialogue_views.js | L |
| r14 §3 | Display-time link rule: a live link only when the speaker has a passing response and the player knows the topic | M-H | dialogue_graph.rs `segments`, `links_of` | L |
| r8; r9 §2 | Voice topic table address: 0x793328 (r9, 8-byte entries) or 0x79332c (r8) | L | | |
| r52_dialogue §1.2 | Rank Requirement (function 2): the reading of the favored-skill count test | M | | |
| r52_dialogue §1.2 | PC Clothing Modifier (function 42): summed value of worn armor and clothing, read through a mislabeled slot | M | | |
| r52_dialogue §3, §6 | Are new or already heard topics colored, by another pass than the pane builder 0x5be6c0? | M / unread | | |
| r52_dialogue §6 | The player's topic list at a new game | unread | | |
| r52_dialogue §4, §6 | The Intruder voice line's caller | L | | |
| r52_dialogue §5 | Lip sync reads levels as mono: does a stereo voice file index at half speed? | M | | |
| r40_mcp_a | /Morrowind.exe Code Patch fix 84: what the patched Service Refusal test (0x4b1242, 0x745a30) does with the service type choice | M | | |

## NPC and creature AI ([ai_and_actors.md](ai_and_actors.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r58_open 10; Play 2026-12-26 | What counts as one of the wander's six path failures (where 0x533f10 / 0x5333b0 raise and clear the counter; what the pathfinder returns on no path). Play counts a leg given up against a wall and a point the grid has no way to, and an arrival resets it (TODO.md) | open | 73_wg_scripts.js wander, 77_wg_ai.js `wanderPoint` | L |
| r8 intro | Morrowind.esm overrides of the AI GMSTs (e.g. fAIFleeHealthMult, fAIFleeFleeMult) were not checked; the notes give exe defaults | M | 77_wg_ai.js (reads the load order's GMSTs) | |
| r8 §1; r39_down §1 | Meaning of the actor short +0x36c that must be 0 for a greeting (reset by PushActivePackage, set to iGreetDuration on a swim knockout) | L | 77_wg_ai.js `greet` | |
| r16 §1a; U5 | Disposition of an NPC record with no NPDT block (the constructor's value, not traced) | L | 77_wg_ai.js disposition (term not used) | L |
| r16 §1d | Actor-to-actor separation: no constant found, actor collision (0x53e270) not traced; the Preview's ROOM 56 has no game backing | L | 77_wg_ai.js `ROOM` | |
| r32; r33; r40_mcp_a | How the unpatched walk (no race term) and the race-weight scaled body and steps (0x524033) combine; the "heavier races faster" net is the Code Patch's word | H reads, net open | 77_wg_ai.js `speeds` (walk x race weight) | |
| r9; r45_magic §5.1 | Swim walk: does it use fSwimWalkBase / fSwimWalkAthleticsMult (r45) or are they dead with the Run pair used for both (r9)? | open (notes disagree) | 71_wg_walk.js, 77_wg_ai.js `speeds` | |
| r9; r45_magic §5.1 | fWereWolfRunMult: animation rate only (r9, 0x540a90) or also a running werewolf player's speed (r45)? | open (notes disagree) | | |
| r40_combat §4.1 | What sets actor flag bit 2 (in the processed set; "active") | M | | |
| r50_stealth §2 | `canReachPosition` 0x528630: meaning of actor flag bit 1 and of the base predicate at vfunc [10] (cannot swim?) | M | 77_wg_ai.js crimes | L |
| r46_classes §2.2 | Meaning of package vtable slots 1-3 (Update, Navigate, Process/check) | L | | |
| r39_settle §3; r46_todo §1; r46_mwse | Which package class owns each target setter, 0x534d70 and 0x535730 (r39's Follow / Escort names were guesses; by address range they sit in Escort's and Follow's code) | L (inferred) | | |
| r44_anim §2 | The request that carries a wander idle's loop count (assumed 0, so it plays once) was not read | M | 77_wg_ai.js `chooseIdle` | L |
| r47_review | The unpatched game crashes on a path grid with no nodes in the random node pick (wander 0x5339d8, flee 0x549e76), per the MWSE patch; not read in the exe | M (MWSE patch) | 77_wg_ai.js (skip) | L |
| r42_fight §2.4 | How the flee endings (fFleeDistance without sight, Flee 0 drop, 3 s re-decision) combine in play | M | 77_wg_ai.js `flees` | |
| r52_services §11 | The two auto-calculated reputation GMSTs' names (iAutoRepFacMod, iAutoRepLevMod), placed by their position in the table | M | ordercore::autocalc | |

## Combat ([combat.md](combat.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r10 intro; r39_down 2, 3; r39_settle 6; r39_spells 6 | Morrowind.esm's shipped values of the combat GMSTs (fFatigueBase/Mult, fFatigueReturnBase/Mult, fEndFatigueMult, fUnarmoredBase1/2, iBlockMinChance, fHandToHandReach, fFatigueSpellBase/Mult, fAIMagic*, fCombatDelay*, iMaxActivateDist) and the global WereWolfClawMult: no real ESM was available | unverified | 92_wg_combat.js (reads GMSTs from the loaded plugins) |  |
| r39_settle 8 | Does 0x454a60's own filter make non-equipped constant-effect items matter in the end-of-combat removal walk 0x52d010? | M | 92_wg_combat.js `resist`, `enchApply` |  |
| r39_backlog S4; r39_wear 1.1 | The settings flag (game +0x2e4)+0x24 bit 2 that exempts the player from fatigue knockout and weapon wear: is it the god-mode / cheat toggle? | M |  |  |
| r39_down 1a, "Remaining" | Purpose of the short +0x36c set to iGreetDuration on a swim-state knockout | L |  |  |
| r39_down 1b, "Remaining" | KnockOut group's key names and positions (Start, Loop Start, Loop Stop, Stop inferred from the mode code); KnockDown group length (animation data) | M-H |  |  |
| r39_down 3 | Fist damage under werewolf form: fWereWolfHandtoHand (1244) setting Hand to Hand not re-read | unread |  |  |
| r40_combat 6 (Q4) | Origin of actor flag +0x10 bit 2 (only its tests read; the actor tick and fatigue return skip actors without it) | M |  |  |
| r39_wear 1.3, 5 | When no armor piece is worn at all, is the blow really unreduced (no Unarmored rating, no 0.25 floor, no minimum 1)? | M-H | 92_wg_combat.js armor |  |
| r39_wear 1.3, 5 | Armor wear flag read as the low byte of the attacker pointer (1-in-256 quirk) | L |  |  |
| r39_wear 1.5, 5 | Does a broken weapon / armor piece / shield stay in the inventory (only unequip read)? | M-H |  |  |
| r39_wear 1.2 | Does the equip path 0x4958b0 refuse a 0-condition weapon? | L |  |  |
| r39_wear 1.1, 5 | Would a creature carrying a weapon entry wear it? | L |  |  |
| r39_wear 2, 5 | Strafe speed 0.75 x walk speed (one factor mapping not disentangled) | M-H | 92_wg_combat.js strafe |  |
| r39_wear 3.2, 5 | Actual Equip duration (Equip Start to Equip Stop is NIF data) | L |  |  |
| r39_ranged 1 | Ranged weapon scores 0 when the SHOOTER swims / is under water (r39_ranged) or when the TARGET swims (r39_spells 1.4)? | M | 92_wg_combat.js bows |  |
| r39_ranged 1 | Thrown weapon needs the ThrowWeapon group (0x470a50 test); stack condition under 0.001 skipped | M |  |  |
| r39_ranged 1, 4, 7 | Thrown reach (1000 x weapon speed) and the doubled thrown damage (own chop added as ammo) rest on one read each | H-M | 92_wg_combat.js thrown |  |
| r39_ranged 2 | Arrow re-attach at the end of Follow Stop (0x5415f0 cases 5-7) | H-M |  |  |
| r39_ranged 3, 7 | Projectile start fallback (0.9 height up, 0.7 width forward); no lifetime, hidden beyond max(view distance, 4912) | M-H |  |  |
| r39_ranged 3, 7 | Gravity 22.5 in units / s^2 (not run in the engine) | M-H | 92_wg_combat.js arrows |  |
| r39_ranged 7 | Per-object flag bookkeeping after a hit (0x4e5460 / 0x4fd7f0, bits 0x10 / 0x20) | L |  |  |
| r39_spells 1.1 | The option byte [*0x7c67e0 + 0xb375] that presets the combat mode and stops the potion / spell / item scans | L |  |  |
| r39_spells 1.2 | Is the in-force test 0x52d0e0 called on the caster (ECX not shown)? | M-H |  |  |
| r39_spells 1.4 | Meaning of 0x5293b0(50.0) in the mode-5 stale test (caster submerged?) | M-L |  |  |
| r39_spells 1.4 | Enchanted-item scoring 0x538940: source-type bytes not matched to names | M |  |  |
| r39_spells 6 | The health-damage reaction 0x5577f0 | M |  |  |
| r40_combat 2.3, 6 | Which effects set byte +0x10 of the active-effect node (probably effect-table bit 0x20: 14-16, 18, 23, 27) | M | 92_wg_combat.js AI cures |  |
| r40_combat 2.4, 6; r50_stealth 5 | What vfunc +0x170 of the base record is (probably "can fly") | M |  |  |
| r40_combat 2.4; r58_open 17 | With the 3 s re-decision pulse, how often do the mode-specific buffs (Levitate, Sanctuary, Shield, Chameleon, Invisibility) actually fire? | M | 92_wg_combat.js pulse |  |
| r40_combat 2.5, 6 | Repeat-casting of mode 8 / 6 until magicka 0 rests on a byte-pattern search for other writers of +0x20 / +0x28 | M-H | 92_wg_combat.js |  |
| r58_open 24 | The weapon's part in the Touch spell's reach | M |  |  |
| r39_settle 9f | StopSound on torch loops (remove-sound test behind a virtual call) | L | 73_wg_scripts.js StopSound |  |
| r39_backlog U5 | Faction-rank term and the no-NPDT default in disposition | M / L | 77_wg_ai.js disposition (term not used) | L |
| r39_backlog U7 | Book text bytes 0x80-0xFF: valid only if the CRT's isalnum accepts them (locale dependent) | unresolved | verify.rs:795 |  |

## Crime, guards and stealth ([crime_and_stealth.md](crime_and_stealth.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r48_crimes §1.1 | Which virtual call gives the victim's faction for an Attack event (an NPC target)? | M | | |
| r48_crimes §1.3 | The bodies of the other crime callers not read: `onActorCollision` 0x573b35 (with `detectAttack` 0x573b17), `ui_onLeaveMenuMode` 0x5957c2, `spellHit` 0x516d90 (0x5174af, 0x5174c9: a harmful spell's crime), `changeWerewolf` 0x56dbf5 | M | `73_wg_scripts.js` `commitCrime` | |
| r58_open §11; r46_todo §3 | Does `detectPresence` 0x570a60 stop at the view-distance global through its sight test 0x53b200 (r46_todo), or has it no distance limit at all (r58_open "no distance limit")? | M | `95_wg_play_rest.js` `seen()` | |
| r46_todo §4; r48_guards §2.1; r58_open §17 | In the arrest walk's step 4 (0x531a00), whose flag bit 20 is set: the player's (r46_todo) or the guard's own (r58_open's list of setters)? | M | `WgScripts.arrestStep` | |
| r48_guards §2.2 | Which list on `worldController` `stopCombatAfterArrest` 0x531b60 walks ("the processed list") | M | | |
| r48_crimes §8.1; r48_crimes §1.3 | `isTargetAttackable` 0x5588f0: the exact arithmetic of "the flying target is higher above the ground than the attack reach allows" (exteriors, fCombatDistance) | M | `77_wg_ai.js` crimes / arrest walk | L |
| r16 §1c; r52_rest_level §2.1 | iWereWolfFightMod in the fight score 0x530a20: added for any NPC (kind 1) against a werewolf (r16) or only for guards (r52_rest_level)? | L | `77_wg_ai.js` `fightScore` | |
| r50_stealth §1.2 | Who reads the observer's flag bits 29 and 30 that the sneak roll sets? | L | | |
| r50_stealth §4 | That no path other than the ordinary combat flee makes a witness run from a crime | M | | |
| r48_crimes §8.3 | The `.ess` layout used for the bounty-suspended byte and the bounty (`PCDT` `PNAM` first four bytes, bit 0x400; `CNAM` the bounty) checked against a real Morrowind save | M | `toolscore::save_ess`, `dialogue_state_from_save`, `fromSave` | |
| r52_dialogue §7.1 | The vanilla wording and INFO ids of the guard's arrest greeting and its Choice lines (the load order read had mods over some guard lines) | M | `95_wg_play_talk.js` | |
| r8 §3; r48_crimes §6 | Which values Morrowind.esm sets for the crime and sneak GMSTs (only the exe defaults were read) | open | `CRIME_GMSTS` (taken from the load order) | L |
| r16 §1c; r8 §3 | iFightAlarmMult (0x4a0): no code reader found; is it truly unused? | M | | L |
| Play 2026-12-25 (TODO.md) | Open's trespass: in `open` 0x45fb40, does the alarm at 0x45fdd1 come after the lock-or-trap-data test, or is it raised for any owned door or container? | unread | `95_wg_play_fight.js` `openAt` | |

## Magic ([magic.md](magic.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r30 §"Map of the code (what"; r46_classes §2.1 | Active spell +0xb8: the caster reference (r30) or the target reference, with the caster at +0xbc (r46)? Also the meaning of +0x10 and the per-effect state +0x104..+0x124 | M |  |  |
| r46_classes §2.1 | The magic manager's three maps (+0x8, +0x18, +0x28) and count +0x14: structure read, keys inferred | M |  |  |
| r45_magic §2 | Effect flag bits 0x2, 0x40, 0x80, 0x100, 0x2000 (differ between groups, not decoded) | L |  |  |
| r30 §1 | `FUN_0052f790`'s re-aim skips (+0xc0, +0xdd in {0x12,0x13}, +0xdc in {3,5,6,9,0x10}) and whether the release is the cast animation's key; a dead or dying caster cancels | M | 73_wg_scripts.js Cast (animation delay not modeled) | L |
| r39_spells §2.1; r45_magic §2 row 48 | Sign of the Sound accumulator (+0x33c) in the cast chance: does the Sound handler store a positive or negative value? | M | 92_wg_combat.js | L |
| r39_spells §2.1 | The player test flag `[0x7c67dc+0x2e4]+0x24 & 4` that makes every cast chance 100 (unnamed) | open |  |  |
| r39_spells §4; r39_spells §6 | The ESM's values of fFatigueSpellBase and fFatigueSpellMult (the shipped game may charge no spell fatigue) | unread | Preview charges no spell fatigue |  |
| r30 §3 | The area test in 0x5702b0: 3D squared distance to the body centre (z + height/2)? (decompile garbled) | M | 73_wg_scripts.js `areaActors` (feet position; fights' area too since 2026-12-26: 92_wg_combat.js `area`) | L |
| r58_open §24 | The weapon's part in the reach of an actor's Touch | M | 95_wg_play_fight.js `castStep` | L |
| r39_spells §3; r40_combat §1.6 | Clamp flags of 0x519850 per effect kind (Damage floor 0; Drain/Restore cap, no floor; Fortify no cap), so the Restore heal clamp | M-H | 92_wg_combat.js | L |
| r39_spells §3; r40_combat §5 | The health-damage reaction 0x5577f0: exact steps (death, knock-out, hostility toward the caster) | M |  |  |
| r40_combat §1.3; r45_magic §2 rows 37-38 | Disintegrate Armor/Weapon (0x460780, 0x4608c0): the wear code, and that they skip 0x518460 entirely | M |  |  |
| r45_magic §2 row 4 | Fire/Frost/Lightning Shield: the add after the roll is an integer-style add on the stored word | M |  |  |
| r45_magic §2 row 84 | Fortify Maximum Magicka (0x4626e0): how it raises the maximum-magicka multiplier (0.01/0.001 scale) | M-L |  |  |
| r45_magic §2 row 0 | Water Breathing: the drowning timer in the per-frame actor update | unread |  |  |
| r45_magic §2 row 12; r52_followups §3 | Lock: which containers are refused (base vfunc +0x174 "cannot lock"; test not identified) | M | 93_wg_magic.js, 73_wg_scripts.js `lock` |  |
| r46_todo §6 | Light: the reversal at expiry (colour subtracted again) was not traced; whether runtime flag 0x800 is ever set for Light itself | M | 93_wg_magic.js | L |
| r46_todo §6 | Night Eye: how the exterior paths (ComputeAmbientColor 0x43ef80, UpdateSkyAndWeatherPerFrame 0x4105c6) use the value | M | 93_wg_magic.js | L |
| r52_magic §"Slow Fall (0x45f840, updateConstantVelocity 0x55e7a0)" | Slow Fall above 200: how the bobbing looks in play | M | 71_wg_walk.js jump | L |
| r45_magic §2-3; r52_magic §"Remove Curse (0x461d40, clearSpellByCastType 0x4556c0)" | Dispel and the Cures (read as one-shot) use the same remover 0x4556c0 as Remove Curse, which rolls every frame the effect runs: do they also re-roll each frame? | M | 93_wg_magic.js |  |
| r45_magic §2 rows 137-142 | Which creatures 138-142 are in the shipped data (wolf, bear, bonewolf, Creature 04/05) | M |  |  |
| r52_followups §1 | How a worn constant enchantment's source runs before the actor has a mobile | open | 92_wg_combat.js `resist`, `enchApply` |  |
| r39_spells §2.3; r60_enchanted_items §1-2 | Is the (110 - Enchant) charge scale applied to an NPC's cast-on-strike cost with its own Enchant, or only for the player? | M |  |  |
| r52_misc §6 | Are the world controller's +0xe0 (teleport) and +0xe1 (levitation) bytes written to the .ess and reset by a new game (`resetStateOnLoadGame` 0x40e8a0)? | L | 73_wg_scripts.js, 93_wg_magic.js | M |
| Play 2026-12-25 (TODO.md) | Which repair ends Invisibility: the callers of `cancelInvis` 0x52d200 for the repair (0x60e260 or the paid `ui_onRepairService` 0x6155c0) and recharge ones | unread | `95_wg_play_services.js` `useTool` | |
| Play 2026-12-25 (TODO.md) | Spellmaking and Enchanting (MenuSpellmaking 0x6205d0, MenuEnchantment 0x5c1390, MenuSetValues 0x61a3d0, 0x5c3d90): the effects offered, ranges, value limits, running cost, cast types, one's own roll and what the made record holds; the GMST defaults | unread | `95_wg_play_craft.js` | M |
| Play 2026-12-25 (TODO.md) | How a constant Damage Attribute or Skill of a disease or blight ticks on the player (0x464bb0's caller for constant effects), and whether a cure gives it back (Corprus's worsening) | unread | `95_wg_play_fight.js` `illApply` | M |
| Play 2026-12-25 (TODO.md) | Sun Damage: fMagicSunBlockedMult's default (GMST 1495 in the exe's table) and how 0x464bb0 rolls a constant effect's magnitude (Play takes the least) | unread | `93_wg_magic.js` `sunScale`, `95_wg_play_fight.js` `constants` | |

## The player: movement, cameras, skills and character creation ([player_and_progress.md](player_and_progress.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r45_magic §4; r39_backlog §S1 | Movement bits 0x1000 / 0x4000: "jumping" and "falling" are Astra's names; the code only shows both as airborne bits the jump refuses | M | 71_wg_walk.js | L |
| r45_magic §4 | Are the player bytes +0x5b0 (controls), +0x5b1 (jumping), +0x5b2 (looking), +0x5b5 (weapon), +0x5b6 (magic) the targets of the DisablePlayer* commands? (by use, not by name) | M | | |
| r45_magic §4 | Gamepad axis: speed fraction abs(axis) x 0.02 capped at 1, and Run injected above 98 | M | | |
| r45_magic §4 | What the values of the state byte +0xe0 mean (set to 3 by a move key; sneak moves 3 -> 2, 0 -> 1) | M-L | | |
| r52_rest_level §1 | MobilePlayer field layout taken from MWSE (+0x56c, +0x58c, +0x5b9, +0x5bb, +0x5d8, +0x5e8, +0x5ec), not each read | M | 95_wg_play.js | |
| r45_magic §5.1 | Ash-storm wind (fStromWindSpeed, fStromWalkMult) bending the walk vector inside 0x53e270 | M | | |
| r47_mwse_ida §7; r39_backlog §S3 | MWSE names MobManager +0x10 terminalVelocity, the clamp reads +0x18: is +0x10 a vector whose z is +0x18? | L | | |
| r62_first_person §6 | Which animation states the three bytes are that hold off a first / third person switch while above 0x7f | M | | |
| r52_followups §6 | The third-person offset turning with the look direction (flat combined with swim or fly tilt, 0x542e60) | M | 95_wg_play.js `third` | |
| r52_rest_level §4.1, §7; r40_mcp_a fix 195 | Who writes a skill's type (+0xc) after character creation; does it stay "misc" until a reload in vanilla? | M | | |
| r52_rest_level §4.2 | The amount passed per action is the SKIL record's UDAT use value | M | 95_wg_play.js | |
| r52_rest_level §4.3, §7 | Skill and use value of the exerciseSkill calls not read: 0x52cfb9, 0x59d187, 0x5a6777, 0x5b5971, 0x5c4cb6, 0x5d1ea8, 0x6003b5, 0x600427, 0x60049c, 0x6004cd, 0x60e81c, 0x60ecb2 | M/L | 95_wg_play.js | |
| r52_rest_level §4.4, §7 | Skill raises from books | unread | | |
| r52_rest_level §4.4 | A save stores level progress in one byte (UESP) | M | .ess work | |
| r52_rest_level §7 | `EnableLevelupMenu`'s own path (0x50b936) | unread | | |
| r52_rest_level §1, §7 | Which option sets the world controller byte +0xe3 that gates the rest autosave | unread | | |
| r50_play_research §3.1 | Other writers of CharGenState (`CharGenDisable`, dialogue results) | M | | |
| r50_play_research §3.1, "Unread" | Vanilla texts and waits of the chargen scripts with message boxes (read Morrowind.esm alone; `nopopup-chargen.esp` is in the served order) | unread | | |
| r50_play_research §3.2 | Which branch of the name menu's OK shows sNotifyMessage37 | M | | |
| r50_play_research §3.2 | What sets the birthsign OK's flag that moves the player to Seyda Neen (-10198.9, -71534.2, 232) | L | | |
| r50_play_research §3.2; r52_misc §12 | Class pick list filter (playable flag; the decompiler mistypes the field) and the heads / hairs filter, both from OpenMW | M | 95_wg_play.js chargen (P2) | M |
| r52_misc §12; r45_magic (effect 84) | Fortify Maximum Magicka adds 0.1 per point to the magicka multiplier (+0x2e4) | M | 95_wg_play.js chargen magicka | M |
| r50_play_research §3.4, "Unread" | Retail Morrowind.ini `[Question 1]` to `[Question 10]` values | unread | Play reads the user's ini | |
| r50_play_research §3.5 | The create-class menu's contents and edit buttons (`ui_buildCreateClassMenu` 0x5b8d40) | M | 95_wg_play.js chargen (P2) | |
| r50_play_research §4; r52_sky §2 | A new game re-reading every plugin global through `resetAlteredData` (so the plugins' GLOB values win) | M | | |
| r50_play_research §4 | Nothing beyond the `player` record's shirt, pants and shoes is added at the start; the release fee is a dialogue result | M | | |

## Items, services and leveled lists ([items_services_and_lists.md](items_services_and_lists.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r52_services Unread | The enchanting and spell-creation success rolls | unread | | |
| r52_services Unread | Do intimidate or taunt start combat on the spot? | unread | | |
| r52_services §3 | Taunt: what `m` is when the roll equals the target exactly (a leftover value) | L | | |
| r52_services §4 | Service refusal: each service button filters the Service Refusal persuasion dialogue (index 7) first; confirm instruction by instruction | M | | |
| r52_services §2 | After an offer, disposition changes by `iBarterSuccessDisposition` / `iBarterFailDisposition` as a temporary change undone at Goodbye; confirm | M | | |
| r52_services §9 | Spellmaking and enchanting price per effect (formula, constant-effect duration, fEnchantmentChanceMult chance); only the running sum read in assembly | M | | |
| r52_services §10 | The barter on-sale test's vtable +0x9c: is it the weight? | M | | |
| r52_services §6 | Is the world controller's mobile-actor list (+0x33c) every simulated mobile (who recovers during travel)? | M | | |
| r40_mcp_a fix 2 | Code Patch Mercantile fix in `determineBarterPrice` 0x52aa50: 0 for a 0-value item, modifiers halved, cap branch removed | M-H | | |
| r46_classes §2.4 | Inventory, ItemStack and ItemData layouts and method names | M | | |
| r39_wear | Does `Actor_equipItem` 0x4958b0 refuse a weapon at 0 condition? | L | | |
| r37 §3; r40_mcp_a fix 66 | How many rings the game lets an actor wear (two read; Code Patch fix 66 adds a third for cast-on-use rings) | M | commands.rs `auto_equip` (one ring) | |
| r40_mcp_a fix 23 | Unequipping the lower of two identical rings removes both | M | | |
| r30 §5 | In 0x4958b0, equipping a light removes a weapon unless its animation group is 0x8c or 0x8d (r39_settle §6 reads these as thrown-weapon groups) | M-L | | |
| r52_followups §1 | How the NPC and creature clone code's auto-equip (and so constant effects) runs before the actor has a mobile | open | | |
| r39_settle §8 | Does 0x52d010 (end of combat) also drop effects of unequipped constant-effect items? Depends on 0x454a60's own filter | M | | |
| r52_misc §2; r10 §3 | Is armor condition scaling applied by the callers of 0x4a0fd0 / 0x4a1120 rather than inside them? | M | 92_wg_combat.js `armorRating` | |
| r30 §5 | NPC torch: the player-side float 0x56b8a0 (player +0x5c8) in the "is dark" test; Night Eye or a light bonus? | L | npc.rs torch rule | |
| r30 §5 | NPC torch: does an interior with the behave-like-exterior bit return not-dark in 0x524d00? | M | npc.rs torch rule | |
| r30 §5 | NPC torch: is state 0x10000 (torch put away) combat or a readied weapon? | M-L | npc.rs torch rule | |
| r30 §5 | NPC torch for beasts and creatures (0x524e40 has only the base-form check +0x16c) | open | npc.rs (`!beast`) | |
| r30 §5 | App: torch only at night outdoors from 20:00 to 6:00 with the dusk ramp, an interior torch when the cell's ambient sum is under 0.8 at any hour, and the first light in inventory order (any light, unpatched) | H | viewcore/src/npc.rs `choose_kit` | |
| r37 §3 | App: `auto_equip` and `choose_kit` differ from 0x4d9a20 (weapon pick, rings, raw rating, beasts, shield); one pass for both | H | commands.rs `auto_equip`, npc.rs `choose_kit` | |
| r52_followups §3 | Lock (0x45f9a0): which test refuses some containers | open | 93_wg_magic.js `lock` | |
| r52_misc A reference's lock | Is the loader flag that skips the KNAM locked-bit step the save-loading flag? | M | | |
| r65_leveled_spawns §1 | Disabled lights and activators get their 3D and stay hidden | M | | |
| r65_leveled_spawns §2 | A leveled item placed in the world shows nothing (no mesh) | M | 95_wg_play_spawn.js | |
| r65_leveled_spawns §3, §4 | After Dispose of Corpse the body's time runs on, so the scan frees the list and a respawning body lives again when its time is up | M | 95_wg_play_spawn.js | |
| r58_open §13 | App: containers with the Respawns flag lose their changed contents at the month's turn when `MonthsToRespawn` reaches 0 (missing in Play as of r58_open) | H | Play | |

## Animation and NIF models ([animation_and_nif.md](animation_and_nif.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r52_anim 2; Play 2026-12-26 | The "rate" in `onWalkToTarget` 0x53ed30's arrival (max(64, speed x frame time x rate)): the speed scale +0x34 or the animation rate +0x4d8? And which callers use the test (Play: walks to a fixed point only, TODO.md) | open | 73_wg_scripts.js `go`, 77_wg_ai.js `arrived` | L |
| r19 §5; r24 §4 | Do any per-class NIF block loaders compare against a version loaded from the stream (the immediate-compare scan cannot see that)? | M-H | gardenfell-nif | L |
| r6 §1 | A failed NIF load: is the mesh always skipped (not partly loaded) at every caller? Checked on 0x4083d0 only. | M | | |
| r6 §1 | CS NIF header and version logic (0x5ae080): same as the game's? Strings match; logic not decompiled. | M | | |
| r6 §2; r44_anim §3b | A non-.1st file with 2 roots: does 0x47d0c0 reject it ("Only one root object allowed on file") or use the first root? Do all consumers take only root 0? | M | gardenfell-nif (Verify note) | L |
| r26 §7; r44_anim §3b | Does vanilla ship the X<name>.NIF / .KF files in Morrowind.bsa, or are they always made by the game's extraction? Does 0x47d0c0 test for an existing X file? | M | world.rs `kf_beside`, `x_twin` | L |
| r26 §7; r44_anim §3b | What does the extracted X<name>.NIF hold: the mesh with keyframe controllers and text keys removed (r26) or with its controllers (r44)? | M | world.rs `x_twin` | L |
| r26 §1 | A bare-shape root (no NiNode): does its own transform apply under the wrapper node? | L | viewcore nif.rs `node_trafo` | L |
| r44_anim §3b | Bounding-box nodes: what does virtual +0x98 do on the nodes listed at 0x789498 (0x472b70)? | M-L | | |
| r44_anim §3b | General mesh loader: really no stripping of NiStencilProperty or rewriting of property flags? | M | | |
| r28 §2 | NiSortAdjustNode SUBSORT: is the node's sub-accumulator (+0xb4) the same alpha accumulator class? | M | 06_gl.js sort groups | L |
| r28 §2; r27 §1 | The geometry's DisplayInternal "register, else render" (inferred from both ends, not read). | M-H | | |
| r45_classes §1.2 | Vtable slot 1 (+0x04) role: type query? | L | | |
| r44_anim §3b; OPEN.md (TODO Creature; r19) | Skinning: NiSkinInstance / NiSkinData loaders and the bone-name lookup (0x410b00) | unread | viewcore, gardenfell-nif | L |
| r44_anim §3b; r44_anim §"Open items" | Creature groups missing in its own file: fallback to its base's animation; does a Biped creature use the NPC skeleton? | L | viewcore | L |
| r44_anim §3b | NPC skeleton per race / sex from BODY records (not re-read) | M | viewcore npc.rs | |
| r46_classes §2.3 | `bindRootAndBones` 0x46b950: which bones go to +0x14.. | M | | |
| r28 §"What a slot is"; r40_mcp_a (fix 132) | Does the unpatched SplitSkeletonBodyParts also drop all three sequences when one list matches no bone (r28 read the Code Patch build)? | M | viewcore anim.rs | L |
| r24 §3a | Sequence activation: is the root's controller parked in the manager (+0x2c) so its translation is not applied, and the root motion read separately? | M | | |
| r19 §4; r52_anim §"Still unread" | A looping movement group with no Loop keys: does it default Loop Start := Start, Loop Stop := Stop (r19's reading)? | M | viewcore anim.rs `windows` | L |
| r44_anim §1d | Kind 2 (creature attacks) key column Start / Hit / Stop, and kinds 4 (Shield) and 5 (PickProbe) key lists | M | | L |
| r44_anim §1d; r47_mwse_ida §8 | Script PlayGroup / LoopGroup flag to request-mode mapping in the unpatched game (r44 read it in the Code Patch's 0x745b78) | M | 73_wg_scripts.js | L |
| r44_anim §1b | Movement word bits 8, 11, 12, 13 (walk fallback, swimming, airborne) | M | 77_wg_ai.js | L |
| r44_anim §1b | `GetMovementGroupStanceOffset`: stance offset mapping not re-read | M | | L |
| r44_anim §1b; r44_anim §"Open items" | Is IdleStorm (17) ever selected? | L | 77_wg_ai.js `chooseIdle` | L |
| r38 §2; r39_backlog §S10; r52_anim §5 | Do weapon attacks play on Upper only (r38) or on all three slots (r39_backlog "attack/cast/hit")? | M | 92_wg_combat.js, viewcore anim.rs | M |
| r29 §4; r38 §2; r39_backlog §S10 | Which slots SpellCast (and SpellTurnLeft / Right) play on | M | viewcore anim.rs | L |
| r52_misc §8; r29 §6 | OpenMW's torch / shield rule (one left-hand slot, torch at night or dark interiors) as described | M | viewcore npc.rs | L |
| r44_anim §1e | Global option flag world+0x2e4 -> +0x24 bit 0x10000 that forces animation rate 1.0: what is it? | L | | |
| r9 §3 | Do creature meshes get a head controller (and so head tracking)? | M-L | 77_wg_ai.js | L |
| r52_followups §7 | Head bone: order of the turns (about X then Z) and which field turns which axis | M | 77_wg_ai.js | M |
| r52_anim §"Still unread" | Where the ranged aim angle (anim +0x1c) is set | unread | 92_wg_combat.js | |
| r47_mwse_ida §3; r48_harmful §3 | Talk / Blink Start / Stop times read from the head mesh's text keys by `setHead` 0x4704b0 | M-H | 18_cellpreview.js `WgBlink` | L |
| r62_first_person §1 | First-person body rotation: does the (1 - k) x pitch turn take pitch away (sign of the arc cosine operands)? | M | | |
| r62_first_person §"Not read" | What sets `postAttackHandRecoilTimer` | unread | | |
| r62_first_person §"Not read" | The arm camera's lights (lead `attachLightEffectToThirdPersonSceneNode` 0x56bb30) | unread | | |
| r62_first_person §2 | Arm camera identity (import field names shifted by one) and clear flags 6 = keep colour, clear depth and stencil | M | | |
| r62_first_person §5 | First-person weapon group set at action 2: is that "Equip Stop"? | M | | |
| r63_paper_doll §2 | Paper doll: the flags of the shield / light branch by weapon | M | 95_wg_play_menus.js `figure` | |
| r63_paper_doll §4 | Shape of the window element the 512 x 512 picture is stretched to | M | 95_wg_play_menus.js `figureFrame` | |
| r63_paper_doll §6 | The stock skeleton file's Inventory group times vs the visibility windows of a skeleton's own shapes | M | viewcore npc.rs `&figure` | |
| r63_paper_doll §8 | Which head the player has before the race menu (prison ship start; race chosen without a head) | unread | 95_wg_play_menus.js | |

## Sky, weather and rendering ([sky_weather_and_render.md](sky_weather_and_render.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r23 §3 | Unit of dt in the weather transition step (world +0x2c): seconds assumed | M | 25_sky.js (no crossfade yet) | L |
| r43_sky §2; r52_sky §4 | Per-weather colour blenders 0x443350..0x443df0 vs `lerpSun*`/`lerpFog*` 0x442bd0..0x443ed0: exact roles and names not re-read | M |  | L |
| r27 §3; r23 §2 | Is the "SunGlare" quad (+-200, tx_sun_flash_grey_05) attached and drawn at all? r27 found no attach call; r23 put it under the sunVisNode with the disc's colour and alpha | M | 25_sky.js glare | L |
| r27 Status | Vanilla Morrowind.ini value of Sun Glare Fader Angle Max (code default 15; ini may say 30) | open | 25_sky.js glare (`sunGlareFaderAngleMax`) | L |
| r43_sky §3 | Glare fader fade rate (about 4 per second) after the occlusion test | M | 25_sky.js glare | L |
| r43_sky §3 | Star vertex alpha 0x43d5f0: halo vertices (grey 245) alpha 0 | M |  | L |
| r43_sky §3 | Star dome rotation multiplier chain (hour/24 x pi/2 + fmod(daysPassed, 4) x 0.25 x 2pi), read from disassembly only | M-H | 25_sky.js | L |
| r52_sky §1; r43_script §3 | `getMoonPhase` 0x442500 (GetMasserPhase / GetSecundaPhase): returns 0..4 and reads Secunda for either index (r52_sky), or phase 0..7 of Masser (r43_script)? Callers not read | M |  | L |
| r52_sky §1 | Which ini key (Fade Start Angle / Fade End Angle) feeds which angle field of the moon's angle factor | M | 25_sky.js moons | L |
| r52_sky Still unread | The moon quad's size on screen | unread | 25_sky.js moons | L |
| r52_sky §2 | A new game takes the plugins' GLOB value for DaysPassed after `resetAlteredData` re-reads plugin globals | M | 25_sky.js | L |
| r52_sky Still unread | Which weathers besides Clear share update 0x446de0; does blight jitter its wind (0x44efb0)? | unread | 25_sky.js, 44_wg_precip.js | L |
| r43_sky §4 | Rain update 0x44ab50 not re-read: spawn rate (target - active) x dt / Entrance Speed, code defaults (diameter 300, height 150..200, entrance 5, max 200, land fog depth 1.5), pools from 0x43c030 | M-H | 43_wg_rain.js, 44_wg_precip.js | M |
| r43_sky §4 | Ash storm / blight update (0x44ddb0, 0x44efb0): wind jitter, cloud node facing, storm alpha (w - T)/(1 - T) | M-H | 44_wg_precip.js | M |
| r43_sky §4 | Blight disease roll per frame (w x frequency x dt) and its key names | L-M |  | L |
| r23 §1 | Fog depth to distance: sign of the near term; what "far" is for the main camera | M | 25_sky.js `openmwFog`, `underwaterFog` | L |
| r23 §4 | Water plane: no per-frame material change found (not every caller checked) | M | 26_water.js, 06_gl.js | L |
| r23 §4 | The pixel-shader "NVWater" water path | unread | 26_water.js | L |
| r26 §4 | A shape with no vertex colours in its data under a NiVertexColorProperty (expected: nothing to use) | open |  | L |
| r58_open §29 | Cell ring bit 0x80 = north-east (by the pattern) | M |  | L |
| Play 2026-12-25 (TODO.md) | Snow: the code defaults of 0x4502a0's fields +0x318..+0x32c (Diameter, Height Min and Max, Entrance Speed, Max Snowflakes, Threshold, Ripples Per Flake), the spawn chance a frame, where a flake starts (0x452300), a flake past Low Kill (0x4525d0), the flake's draw | unread | `25_sky.js` `SNOW_DEFAULTS`, `44_wg_precip.js` | |
| Play 2026-12-25 (TODO.md) | Snow Ripples: the ring sprite a flake makes in the water (0x4525d0's water test): its texture, size, life, and how Per Flake, Scale and Speed act | unread | `44_wg_precip.js` `_snowStep`, `43_wg_rain.js` `rainHit` | L |

## Menus, HUD, load screens and videos ([ui_menus_and_video.md](ui_menus_and_video.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r50_play_research §1.1, §"Unread (topic 1)" | What `startMovie`'s "state after" flag (byte at +0x28: 0 after the new-game intro, 3 for the others) means | unread | viewer-shell/bink, Play videos | M |
| r50_play_research §1.1 | Does `openBink` fill the screen (stretch, not letterbox)? Inferred from the two divisions only | M | Play videos | |
| r50_play_research §1.5, §"Unread (topic 1)" | The credits call has one extra push: are its Esc and repeat flags what the table shows? | M | Play videos | |
| r50_play_research §1.3 | Does the script after `PlayBink` run in the same frame the video ends? | M | `95_wg_play_talk.js` `runResult` | |
| r50_play_research §1.2 | Is the second `PlayBink` argument (global 0x7ceba8) exactly close-on-Esc? Written by the shared parameter reader, not PlayBink-specific code | M | Play videos | |
| r50_play_research §2.1 | Do all four FindFirstFile calls in `initLoadScreens` use the same pattern (0x787938) for both passes? | M | 95_wg_play.js load screen | L |
| r50_play_research §2.2, §"Unread (topic 2)" | How the splash looks on non-4:3 screens (full-screen quad, stretched; a widescreen patch could change it) | unread | 95_wg_play.js load screen | L |
| r50_play_research §2.3, §"Unread (topic 2)" | Which caller uses `sLoadingMessage1`; the exact texts per step of a save load | unread | 95_wg_play.js load screen | L |
| r50_play_research §2.3 | The loading bar centered (0.5, 0.5) when `MenuNotify3` is up: read once | M | 95_wg_play.js load screen | L |
| r50_ui §3, §8; r52_misc §11 | The activate / item tooltip rows per item type (taken from OpenMW and GMST labels, not read in the exe); the door and container tooltip lines | M | 95_wg_play.js `tipFor`, item tooltip lines (P2) | M |
| r52_misc §11 | The target's health bar: fNPCHealthBarTime and fNPCHealthBarFade (from OpenMW) | M | 95_wg_play.js HUD | |
| r52_misc "Tooltip and compass" | The HUD compass turning with the heading in the north-up local map box (not read in the exe) | M | 95_wg_play.js | |
| r50_ui §3 | The crosshair: `menu_target.nif` loaded in `TES3Game_initialize` and drawn at screen center in the Menu camera scene | M | 95_wg_play.js | |
| r50_ui §2 | The nesting of the HUD bars' block (`MenuMulti_fillbars_layout`) and how its rows place it | M | 95_wg_play.js HUD | |
| r58_menus §1.2, §7 | Which tile background (`menu_icon_*`) goes with which state | M | 95_wg_play_menus.js | |
| r58_menus §7 | Which pictures the frame and scroll NIFs name (taken from the texture names) | M | | |
| r58_menus §1.4, §7 | The code page table 0x775a3c for bytes above 127 (Windows-1252 to page 437): listed as not read in full | M | | |
| r58_menus §7 | The race menu's camera (`ui_MenuRaceSex_setupScenegraph` 0x60aeb0, `_renderHead` 0x60c730) | unread | 95_wg_play.js chargen (P2) | |
| r64_maps §1 | The map light's direction sign (from the west, 45 degrees up) | M | `06_gl.js` `mapPicture` | |
| r64_maps §5 | Are people left out of the game's map picture? | unread | `06_gl.js` `mapPicture` | |
| r64_maps §5 | Fog-of-war blob placed at the square's corner: which way up | open | `95_wg_play_map.js` | |
| Play 2026-12-25 (TODO.md) | The console's commands: the command table (strings "coc", "tgm", "tcl" near MenuConsole's Enter handler) and each handler: where coc stands the player in a room, tgm's spell and cost rules, tcl's speed, ra's heal or revive | unread | `95_wg_play_options.js` `COMMANDS` | M |
| Play 2026-12-25 (TODO.md) | An item dragged out of a container onto the world: does the game allow it, and is it a take then a drop? | unread | `95_wg_play_menus.js` `letGo` | L |
| Play 2026-12-25 (TODO.md) | MenuQuantity: its builder, the slider's start, its words and keys, and whether a click on a container's stack asks | unread | `95_wg_play_menus.js` `askCount` | |
| Play 2026-12-25 (TODO.md) | MenuSave and MenuLoad (`ui_registerID` 0x58df10's callers), QuickSave and QuickLoad (actions 32, 33 near 0x40f0d0), and the checks before a save is written (`sSaveGameDenied`) | unread | `95_wg_play_save.js` | M |
| Play 2026-12-25 (TODO.md) | A quick key's book while knocked down: whether the game opens it | unread | `95_wg_play_quick.js` `why` | L |
| Play 2026-12-25 (TODO.md) | MenuAudio: the order, GMST words and defaults of its five sliders, and which sounds Voice and Footsteps scale | unread | `95_wg_play_options.js` `show` | L |
| Play 2026-12-25 (TODO.md) | The HUD weapon slot's picture for bare hands (Play shows `icons\k\stealth_handtohand.dds`) | unread | `95_wg_play.js` `HAND_ICON` | L |
| Play 2026-12-25 (TODO.md) | The HUD slot's mark for an enchanted item: its picture and size (Play puts the inventory's `menu_icon_magic` under the icon) | unread | `95_wg_play.js` `drawSlots` | L |
| Play 2026-12-25 (TODO.md) | The Mark spell's map marker: its texture and size, and whether the world map shows it | unread | `95_wg_play_map.js` `markAt` | L |

## Sound ([sound.md](sound.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r37; r39_settle; r52_misc §7 | Does StopSound silence a torch an NPC carries: which of 0x48c0d0's three lists holds a held light's loop sound (behind a virtual call, not settled statically) | L | 73_wg_scripts.js | L |
| r58_open §27, "Still open" | Which sounds the default (creature-less) Swim Left / Swim Right generators name in Morrowind.esm (data, not code) | unread | 91_wg_animsound.js `sound()`, 71_wg_walk.js `step`, world.rs `creature_sound_gens` | L |
| r44_anim §1f; r16 §5d | Meaning of the foot-sound skip for actor+0x10 bit 10 (werewolf flag) while running with no weapon drawn; r16 had read that bit with the run bit as the sneak change | L | 91_wg_animsound.js | |
| r44_anim §1f | The key-volume factor world+0xb4ec -> +0x60 applied when the cell's flag bit 1 and a global bit are set ("interior volume mult"): its name and condition | L | | |
| r44_anim §1f | How the sound manager's distance gates animation sound events when the camera is far | M | | |
| r16 §5d | Where DefaultLand / DefaultLandWater (Game object +0x318 / +0x31c) are played | unread | | |
| r10 | What FUN_005f73d0 (called on the player's miss: target health sound/UI) does | unread | | |
| r52_dialogue §6 | The caller of the Intruder voice line | L | | |
| r52_dialogue §5 | Lip sync levels are read as mono: does a stereo voice file index at half speed | M | | |
| r40_mcp_a §D | Code Patch fix 163 (bow sound glitch) in 0x46f4e0: the exact repeat rule before and after | M | | |
| r40_mcp_a §D | Code Patch fix 7: StreamMusic at full volume cutting the old track (unpatched), 1000 ms fade and music state byte +0x350 (patched), master byte kept | M | | |
| r40_mcp_a §D | Code Patch fixes 183/116: sea water sound volume (linear vs dB), NearWaterRadius / NearWaterPoints clamps | M-H | | |
| r40_mcp_a §D | Code Patch fix 113: the item-type Up/Down sound table before and after (axes, thrown, potions) | M | | |
| r40_mcp_b | FUN_0060ee80 (sound volume/pitch pick, rand % 41 + 60 percent in the patch) and FUN_005620d0 (state-switch damage sounds / 250): what they play | L | | |
| r40_mcp_c | Code Patch fix 38: `skillraise` given the player reference at 0x56bbe0 | L | | |
| consolidation (no round read it) | Which music the game picks during play (explore and battle tracks, when it switches) | unread | | |
| consolidation (no round read it) | How region sounds (REGN SNAM chances) are rolled and played at run time | unread | | |

## The Construction Set's editor tools ([cs_editor.md](cs_editor.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| q2_q7_limits §Q2; r2_load_prefs §5; r17; r25 §R25-9 | What a new NPC gets by default in the NPC dialog's init, the persistent flag included | open | 53_wg_record_forms.js; places.rs `PERSISTENT_TAGS` | M |
| r25 §R25-9 | Does anything force NPC_ or CREA references persistent? None found; the CS takes the flag from the base record's check box (FUN_00547910) | M | places.rs | |
| r21 §3 | NPC dialog: which of 0x3ed / 0x3ee is disposition (0..100) and which reputation (0..255); read from record offset order | M | 50_wg_editor_record.js `CS_RANGES` | M |
| r21 §3 | NPC rank (a combo): no clamp call seen in the NPC proc | M | 50_wg_editor_record.js | L |
| q2_q7_limits §Q2; r21 §3 | The clamp helper: q2 and r18 read FUN_0046b180 (thunk 0x4044c6), r21 names FUN_0046d580 for the NPC dialog: one helper or two? | M | | |
| q2_q7_limits §Q2 | Clamp calls whose dialog and field are not identified: control 0x405 -32768..32767 (0x430443) and full signed range (0x430471); 0x3ea/0x3eb 0..255 (0x42edb5/0x42ee11); 0x427 0..100 (0x420cd6); 0x400 0..2^31-1 (0x4210ac) | M | 53_wg_record_forms.js | |
| q2_q7_limits §Q2; r24 §1a | Creature Attack 1-3 min/max (0x4af-0x4b4): clamped 0..2147483647 and coupled (q2), or no clamp (r24)? | M | 53_wg_record_forms.js (attack boxes, min 0 only) | |
| r24 §1b | Wander dialog read as seven idle boxes (0x3ed-0x3f3) where the record has eight (Idle2..Idle9); meaning of a package's reset byte in the CS; any limit on the number of packages or travel destinations | M | 53_wg_record_forms.js `WgForms.AI` | |
| r24 §1b | Clothing dialog (137): biped row count (7 assumed, as Armor); the female part's sex filter; whether the Head and Hair dialogs also filter on Playable | open | 53_wg_record_forms.js biped grid, head/hair pickers | |
| r18 §3 | Weapon damage typed over 255 is cut to a byte on save (WPDT): not decoded | M | | |
| r21 §2 | Spell/Enchanting/Alchemy OK handlers: no silent early return on zero effects (every message box read, not every branch); ENCH and ALCH record loaders not traced (loading appears silent) | M / M-L | verify.rs "no magic effects" (Enchanting, Alchemy still errors as of r18) | L |
| r18 §4 | What the game does in play with a spell whose max magnitude is below its min (negative range) | unread | verify.rs magnitude warning | |
| r17 §1 | The game at run time with a class skill listed twice (which list sets the major/minor type) | L | | |
| r17 §2 | The game with a race height of 0 or less (NPC scale) | L | verify.rs race height/weight warnings | |
| r3 §4b | Render window keys whose meaning is unresolved: T (message 0x40e), Ctrl+Shift+Space+R, 0, 1, 5-9, H, A, M, L, W, B, Backspace, Pause, Shift, F2-F5; arrow / PageUp / Home details | L (arrows M) | Editor | |
| r3 §4b; q7_pathgrid_keys | Are the modifier flags read with GetAsyncKeyState (r3) or GetKeyState (q7, Ctrl at 0x45a56d)? | M | | |
| r3 §4b | Do Edit menu items send the same command ids as the keys (0x9cd5-0x9cd7, 0x9cfc)? | open | | |
| r2_load_prefs §7 | The duplicate helper FUN_00465da0 copies position, rotation and scale (if not 1.0) but not owner or other extra data | M | Editor paste | L |
| r42_cs §3, §6 | Render window selection box and snap-to-angle code paths not located | L | Editor | L |
| q7_pathgrid_keys | Path grid drag: X/Y lock and Z vertical inferred from the move helper's flags (0x403ad0 not decompiled); no auto-link on right click inferred (callee 0x403396 not decompiled) | M | 54_wg_pathgrid_edit.js | |
| r2_load_prefs §6 | Fix invalid points: which point of an exact duplicate pair is removed (the later one in the loop) | M | verify.rs `path_grid` | L |
| r2_load_prefs §6; r3 §5 | Fix invalid points marks the grid modified (vtable +0x14) when it fixed any; r2's "a grid loaded only for the test is unloaded" against r3's walk, which loads none | M | | L |
| r25 §R25-7; r23 §5; r13 | Landscape brush: radius x 128, falloff, 640-unit fade, 5080 skip and Land Mult x 4.0 read in part; vertex-colour and texture strokes not read; the first stroke (r23 reads DATA 9, no VCLR, no VTEX; r25 still calls it unanswered) | M | 67_wg_land.js; 72_wg_landbrush.js; places.rs `flat_land` | L |
| r42_cs §7 | Object Window: the Body Part "Part" header, the headers at 0x69437c, 0x6944d4, 0x694558, the header indexes from 8 up, and the centred flags of Creature Type and Weapon Name | M | columns.rs | |
| r42_cs §"Filter (M)", §7 | No text filter box in the 1.2 Object Window (inferred from the proc having no edit-control handling) | M | 50_wg_editor_objects.js | |
| r42_cs §"Double click, drag, menus (H)" | Container, NPC and Creature inventory lists: which dragged types they take (items incl. leveled items, per r42) is decided in each dialog's own 0x407 case, not read | M | 50_wg_editor_objects.js | M |
| r52_cs §6; r42_cs §6 | Does placing a reference add one to the use count (form+0x40, +0x128)? | M | Object Window Count column (not yet applied) | |
| r42_cs §"Count and users (M)", §7; r41_cs §4 | Use Info: the per-type fields each object list reads, the cell-list rule (+0x30 vs +0x40 by target type), the row display details | M | 50_wg_editor_uses.js | L |
| r41_cs §4 | Text Search (0x4378d0 / 0x4370c0): what each list searches (medium read) | M | | |
| r42_cs §6; q2_q7_limits §"Column titles" | The main Cell View window (interior/exterior switch, columns) not located; strings 0x6928f0 / 0x6962fc | open | 50_wg_editor_cells.js | |
| r49_cs_compare §4.1 | Dialogue Name Conflicts: the id lookup's case rule; Cells with Bad Land: exact float compare and only land with the height-data flag | M | | |
| ida_mwse_cs_names §"The report lists (TODO: the" | Door::getDisplayName 0x43a110 and the Type column's compareObjectsByType 0x43b010 / formatObjectTypeDisplayText 0x43b0d0: named by address, not read | M | | |
| r49_cs_compare §2 | Do any of the 77 re-laid-out templates interact with code that sizes child windows from the template (the report procs do not) | M | none | L |
| r59_text_tables §1 | Export "New": do the active plugin's records carry the modified bit from load (setter not read)? | M | texttables.rs | |
| r52_cs §4.2; r59_text_tables §5 | Hint Guide (0x44b870): its file format | unread | | |

## The Morrowind Code Patch ([code_patch.md](code_patch.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r32 "Checked in Ghidra"; r33 | Fix 73: how the race-weight scale of the body and its steps combines with the unpatched walk (the net "heavier races faster" is the patch's word, not traced) | M (reads H) | `77_wg_ai.js` `speeds` | |
| r40_mcp_a C; r40_mcp_b | AddEnemy 0x530470 (0x530661): is the branch fix 179 (creatures and summons added as enemies) or fix 119 (the Attack voice line), and what else does it gate | M | | |
| r40_mcp_a C; r40_mcp_b | 0x5357e0: a follow / escort test that now returns 0x527580 (r40_mcp_a) or an encoding-only 2-line setter (r40_mcp_b) | L-M | | |
| r34 | SetAngle's own change (0x506e55-0x506eca) not compared with the original | unread | `73_wg_scripts.js` SetAngle | |
| r37 §1; r32 "Open" | GetWeaponType (fix 158): what a lockpick or probe holds at record +0x5c | M | (no GetWeaponType in the Preview) | |
| r40_mcp_a A; r37 §2 | Fix 141: the per-function token widths and whether the 0x41-0x54 tag mis-scan is what the patch notes call "65 to 84" | M | `check.rs` `game_bugs` | |
| r58_open §30 | `set` with a Random under 256: is the operator after it lost; a multiple of 256 reads as 0 in a condition (division by zero?) | M | `check.rs` `game_bugs` | L |
| r40_mcp_a A; r37 §2 | Console 0x5028a0: is the replaced flag-0x400 toggle ToggleCollisionBoxes; what the ToggleWater rewrite does | M | | |
| r40_mcp_a A | Fix 97 (operand skipper and cursor in 0x4fdb00, 0x4fe910, 0x500510): the fix tie | M | | |
| r40_mcp_a A, C | Equip (fix 166/180): 0x50b3a6 calls 0x54a168, 0x4658f0's guard skipped: meaning | L | | |
| r40_mcp_a D; r32 "Open" | PlaceAtPC in third person and Drop (fix 46 with 125/118/160): 0x45d460 / 0x736570, 0x45d7a0, 0x4664c0, 0x466760 | L-M | | |
| r40_mcp_a A | GetWaterLevel (fix 83): what the patch's call to 0x51d760 changes | M | | |
| r40_mcp_b; r40_mcp_c | Cave stubs with no callers still unlinked (0x7366e8, 0x736b40, 0x736e00, 0x736e48, 0x736ec0, 0x736ee0, 0x745ae8, 0x745e70, 0x7451c0, 0x745030-0x745550) | open | | |
| r40_mcp_b/c; r40_mcp_d | About 66 Code Patch functions (menus, tooltips, barter UI, spellmaker, enchanting menu) compared but not read | M/L | `19_wg_codepatch.js` (none of them) | L |
| r40_mcp_a Z | Changed functions with no fix found: 0x402730, 0x406f40, 0x40f610 (cave 0x736c00), 0x416e10, 0x41b26e, 0x463740, 0x4652c0, 0x4897e0, 0x4e9610 | L | | |
| r40_mcp_b; r40_mcp_c; r40_mcp_d | Read but unplaced: 0x5590e0, 0x5568f0, 0x557840, 0x550df0, 0x5616a0, 0x56a620, 0x56ae70, 0x56bbe0, 0x57f610, 0x567990, 0x54a120, 0x5a2f00, 0x59e0b1, 0x61be04, 0x5d1ad0, 0x717320, 0x5620d0: which fix each belongs to | M/L | | |
| r40_mcp_a B; r32 "Open" | Fix 6: the fortify totals (0x78a420) and the 0x749408-kind exception, read at M-H | M-H | (not modeled) | |
| r40_mcp_a B | Fix 8: the exact calm test (handler value vs effect +0xc) before StopCombat | L (fix H) | | |
| r40_mcp_a B | Fix 10: reflected Absorb uses the stored original caster (+0x128) | M | | |
| r40_mcp_a B | Fix 9: Fortify Attribute as ability scaled by duration (0x745f00 / 0x745f50) | L-M | | |
| r40_mcp_a B | Fix 18: unclamped setter and additive combine, 0x7365d0 / 0x736770 | L | | |
| r40_mcp_a B; r40_mcp_b | Fixes 21, 25, 37, 79, 194: behaviour read, the fix tie and full effect inferred | M | | |
| r40_mcp_a B; r40_mcp_c; r40_mcp_d | Fix 124: creature magicka / fatigue skipping the NPC formula; is 0x55a510's change part of it | M-H / L | | |
| r40_mcp_a B | Fix 74 in 0x4eb160 (0x4eb499): the additive Strength term moved after the multipliers | L | | |
| r40_mcp_b | Fix 99: Light falloff 10 / r^2 (patched) vs 3 / r (unpatched); fix 99 or 27 | M | Light effect, if the Preview models it | |
| r37 §3 | Fix 190: does the end-of-combat strip (0x52d010) skip the player | M-L | | |
| r40_mcp_b; r47_review | Fix 24: the extra magicka restoratives (0x736da0, item kinds 0x51, 0x4c) and the limit used | M | `92_wg_combat.js` | |
| r40_mcp_a C | Fix 15 (steal from a knocked-out NPC) and fix 149 (both death flags) | M / L-M | | |
| r40_mcp_a C; r40_mcp_b | Fix 191 (ghost shield; `PickBestShield` +0x30 -> +0x34) and fix 150 (cave 0x736348 in the armor-slot pick) | M / L | | |
| r40_mcp_a C; r40_mcp_b; r40_mcp_c | Fix 134 / 165: AIActivate start 0x5363f0, light equip 0x52c770, 0x525230's arguments, package event 0x565090 | L-M | | |
| r40_mcp_a C; r40_mcp_b | Fix 76 (lower-weapon request skipped, 0x745de0) and 0x568910's caves 0x7459a0 / 0x745a10 (71 / 76) | L-M | | |
| r40_mcp_a C | Fix 195: skill category applied at character creation (0x4012d8, 0x496eb0) | M | | |
| r40_mcp_a C | Equipment fixes 157 (gloves with bracers), 66 (on-use ring slot), 23 (identical rings), 47 (spell deselection) | M | | |
| r40_mcp_a C; r40_mcp_b; r39_settle | Service and barter fixes 2, 77, 33, 34, 65, 170, 52, 19 | M / L | | |
| r40_mcp_a C; r40_mcp_b | Fix 84: per-service refusal (0x745a30 in `TestInfoConditions`; sites 0x5beffa-0x5bf60a) | M | dialogue | |
| r40_mcp_a D | Fix 1: the MCP save signature (hash of "Hrnchamd"), 0x4e5560's flag and 0x495690's list tweak (fix 1 or 102) | M-H / L | | |
| r40_mcp_a D; r40_mcp_b; r40_mcp_d | Animation: fix 163 (bow sound), 187 (0x6b5640, 0x6b6f70), 101's number for 0x46fd80, 0x6c1b00, 0x725de0, 0x54d330 | M / L | | |
| r40_mcp_a D; r40_mcp_b | Sound: fixes 183 / 116, 7, 181, 109, 38, and 0x60ee80 / 0x745b10 | M / L | | |
| r40_mcp_a D; r40_mcp_b | Rendering and camera: fixes 128, 27, 29, 39, 98, 130 / 133 (0x40f2a0), 89 | M / L | | |
| r40_mcp_a D; r40_mcp_b; r40_mcp_c | UI: fixes 4 (calendar), 136, 256, 94, 153, 127, 11, 85, 113, 122, 106 / 70, 105, 36 | M / L | calendar, if the Preview shows dates | |
| r32 "Open" | Fixes 26 (gloss maps) and 35 (reflection on skinned meshes): not read in code | unread | Preview rendering | |
| r32 "Done" | Fix 189 (land above 32767 units): not read in code | unread | `verify.rs` `land_too_high` | |
| r40_mcp_a intro | 0x4ad400: rewritten with the same behaviour | M | | |

## The Ghidra project: names and maps ([ghidra_project_names.md](ghidra_project_names.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r52_misc §For your Ghidra; r67_teleports §1 | Are the world controller's +0xe0 (teleporting disabled) and +0xe1 (levitation disabled) reset at a new game (`resetStateOnLoadGame` 0x40e8a0) and written to the .ess? | open | 73_wg_scripts.js, 93_wg_magic.js | M |
| r47_review §Summary, §Still needing | The unpatched game crashes on a path grid with no nodes in flee and wander (MWSE patches the random node pick at 0x549e76 and 0x5339d8): confirm in the Original | M (MWSE patch) | 77_wg_ai.js (skip) | L |
| r42_cs §0 | The CS Cell View's interior/exterior switch: how it works (the window proc is 0x40efa0, template 175, found by r46_tables; the switch itself is unread) | open | | L |
| r46_tables §Table B | Dialog calls whose template id is a register (`GUESS_OpenNewObjectDialogForTab`, `OpenObjectEditDialogFromRow`, the render window creator) and object-edit tab pages that share a generic proc: which template each serves | open | | L |
| r46_tables §Table C | Menu commands not paired with a worker: Go To Cell, Compare Dialogue Conditions, Test/Fix All PathGrids, 0x4731f0 (Landscape Editing 40191 and Edit Cell Path Grid 40194); the compare-tree handlers of the render window 0x45a3f0, object window 0x451320 and script edit 0x42c6c0 were not extracted | open | | L |
| r42_fight §5 | 0x561a20 (stop movement?) and 0x52fa00 (combat approach with no line of sight?) | M / L | | L |
| r47_review §patch 2 item 9 | 0x4f0ff0 (ours `GUESS_FindLoadedReferenceById`, IDA `isClone`) and 0x4ca9e0 (ours QueryTerrainHeightAtPosition, IDA `getPositionOfPatchVertex`, now in place): re-read the bodies before trusting either name | M | | L |
| r47_review §Summary, §patch 2 item 9; r42_game §2 | 0x4083d0: the general NIF loader the mesh loader 0x47d0c0 calls (r42) or IDA's `loadCursorNif`? | M | | L |
| r47_review §Summary; r47_mwse_ida §8 | 0x4415e0: MWSE's `inactivateWeather` covers only the sky-node hiding; the body also picks the current weather from the cell's region and loads moon textures. Settle the name | M | | L |
| r47_review §Summary; r47_mwse_ida §8 | Animation state byte +0x9a (`animGroupIdle2`, second idle group): its readers were not re-read | M | | L |
| r47_ida_names §doubts | IDA's `getName` on a static's model getter looks wrong | L | | L |
| r47_review §patch 2 item 7 | Audit the game's other constructor and destructor names from r45/r46 against the vtables they write (as done for 0x51f970, 0x54ca50 and the CS destructors) | L | | L |
| r47_review §Summary (NO DATA), §Still needing | Eleven `/MW` Code Patch labels differ from ours (0x736200, 0x736a20, 0x736a70, 0x736d00, 0x736d14, 0x736f80, 0x745e30, 0x745990, 0x7362e0, 0x736be0, 0x736ed4): compare against `/Morrowind.exe` bytes | L | none (names) | L |
| r51_game_functions §Body ends | 24 non-patch function ends differ from Astra's export; 11 not explained (e.g. `ui_onSelectMortar`, `ui_onSelectRetort`, `ui_onSelectAlembic` 89 bytes longer) | open | | L |
| r49_locals §Applied | Astra's local names were applied to the game programs only; apply them to the CS program? | open | | L |
| r57_names §What stays | Four game functions below 0x660000 (0x53a1b0, 0x650360, 0x6567a0, 0x657c50): what they do is clear, what they are for is not | open | | L |
| r57_names §What stays | Globals left unnamed: those used only in the CS render window proc 0x45a3f0 (too large to decompile); the game's hand effect slots 0x7cefcc-0x7cf0f4, particle and D3D state blocks | open | | L |
| r57_names §How the CS's, §batch 1-3 | Classes of the r57 `GUESS_` names (13 game, 18 CS functions, 2 CS globals; e.g. 0x5a6a40 `GUESS_NiDX8SourceCubeMapData_dtor`, a dtor of a class with a resource at +0x68) and of the plain names ending in an address | L | | L |
| r57_names §Existing names | CS names that look wrong, not changed: 0x56a0e0 `SoundGen_dtor` (a tree node's destructor?), 0x4d6340 `getAttributeBonus` / 0x4d6310 `getSkillBonus` (the race's weight and height by sex?), 0x52c770 `vanilla_NPCBase_getRaceId` (reads the head, `BNAM`) | open | | L |
| r57_names §disc | `GUESS_CDAPFN_*` 0x411b80-0x411c90: is the copy protection kit SafeDisc? | M | none | L |
