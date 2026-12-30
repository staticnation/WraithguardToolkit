# Open questions across the cs-ghidra notes

Gathered 2026-12-23 when the notes were consolidated by topic: every question still open after all rounds (q1 to q7,
r1 to r75, r77, r79, r81, r83, r85, r86, r87, r88, r89, r90, r91, r92, r93, r95, r97, r99, r101) are applied. Each topic's section lists its questions; the facts already settled are in that topic's file,
where an open fact is tagged `[open ...]`. Columns: the round(s) that raised it (a tag like r58_open §7 is section 7 of
`archive/r58_open.md`), the question, its confidence when noted (H/M/L; open or unread = never read), the Wraithguard code
that depends on it (`.js` files are in `viewer-shell/ui/src`), and priority by app impact where a note gave one.
The earlier list, swept 2026-12-21 with its Settled by column and the applied-in-the-app list, is kept unchanged as
`archive/OPEN-2026-12-21.md`.

PLAN.md row 13 (ZNAM) is answered: nothing in the CS but its loaders touches the flag (r68_cs_editor §1), and the game reads
a plugin's ZNAM (r65 §7 with r44_cells §2; see records_and_files.md 6.4).

## Records, plugin and save files ([records_and_files.md](records_and_files.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r2_load_prefs 1 | Which reference counts as first for an NPC placed twice (expected: the first instantiated, by cell load order) | M | places.rs | L |
| r73_reading_list §5 | A dead actor's reference in a save with health 0 and no ACSC: does it lie dead or die again; the numbers of the death groups past Death5 | unread / M | save_ess_write.rs | M |
| r73_reading_list §5.3; r97_saved_effects | SPLM, left: what TNAM names, the item id at SPDT +84 beside +124, and an export with a Fortify loaded in the game (state 8 is wrong there, 5 is right: r97 §1) | M | save_ess_write.rs `splm`, 95_wg_play_save.js `essActive` | M |
| r23 5; r13 7 | Persistence is positional (before NAM0); the tail of the cell loader was not read fully | M-L | places.rs |  |
| r42_cs 5; r23 5 | How the CS recomputes the normals it writes back as VNML on re-save (VHGT's steps and clamp are read: r69_open_rows §9) | M | Editor | L |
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
| q3_q6_dialogue_load | Does the game's dialogue window clip INFO text over 512 characters on display? | unread |  |  |
| q3_q6_dialogue_load | Book export: how high-bit bytes fare in the C locale's `isalnum` | M |  |  |
| r3 6; r5 2 | Weapon types 128-249: the crash on the player's first hit and the animation group path (derived, not run); what the CS does later with a negative type | M-H/M |  |  |
| r44_cells 2.1 | MNAM (flag 0x2000) as a save-game marker; field names of the save-only subrecords | M/L |  |  |
| r46_classes 4 | Roles of record vtable slots 13, 16, 17, 20, 32, 45, 49, 50, 57, 60, 64, 65, 68, 70, 74, 75, 78; slot-9 CopyFrom semantics beyond APPA and BODY; NPC/Creature instance interfaces | L |  |  |

## The world: cells, land, water and doors ([world_and_cells.md](world_and_cells.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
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
| r11 row 1; r15 §3 | CR-only script text: does a `;` comment really swallow everything up to the next LF (the rest of the file)? | M | check.rs lone-CR and comment warnings | L |

## The game's script interpreter ([script_runtime.md](script_runtime.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r12 row 17; r75_play_plan_and_open_rows §4 | A killed script stays dead over a load in the running game (0x4ff9d0 does not write the size back). Does anything else revive it before a restart? | M | 73_wg_scripts.js dead-script map (Reset clears it) | L |
| r12 row 18; r10 §5 | An out-of-range local index (more locals than an old save holds) logs "Trying to access / set ..." and then reads or writes anyway: confirmed only from the strings and branches, not run. | M | Editor: a warning when a script's local count changes (needs the save) | |
| r12 row 5 | `set` of an overflowing value to a long gives 0x80000000 through ftol: the exact edge value was not confirmed. | M | 73_wg_scripts.js `fit()` | |
| r12 row 6 | A float local or global is stored as a 32-bit float and compared in extended precision against a double literal, so `if ( f == 0.1 )` after `set f to 0.1` is false: read, not run. | M-H | check.rs `cs_expression` warning; 73_wg_scripts.js Math.fround | |
| r12 row 7 | Short and long globals are stored as a float and truncated on read, not on write (`set g to 2.7` keeps 2.7). | M | 73_wg_scripts.js (globals cut on write) | |
| r22 §6 | Does the CS let a literal, a global or a `ref.var` through as GetSquareRoot's operand inside an expression (where the game's evaluator then fails the script)? | M | check.rs (GetSquareRoot info not done) | |
| r22 §6 | Random's 0..32767 range is the CRT rand's, taken from the runtime, not read in the exe. | M | 73_wg_scripts.js `rand15` | L |
| r69_open_rows §1; r74_todo_guesses §2 | A Random maximum with a letter low byte (65-84, or up to 8191 with a high byte under 0x20; r74: the roll is settled and warned on, fix 141 cures it) in a condition: what the reader takes past it (r74: it skips more of the expression, M). A multiple of 256: is the high byte left in the buffer always 0 (a division by zero)? | M | check.rs `game_bugs` | L |
| r91_dialogue_rank_and_playgroup §3 | Does an actor's own movement (`selectMovementAnimAndUpdate` 0x540a90) take over from a script's PlayGroup, and when? (Asked again: settled by r91) | M | TODO.md "PlayGroup and LoopGroup" | L |
| r12 row 13 | Is there any limit on the length of an elseif chain in the game? None was found (Left/Right eval are the condition errors); not tested in game. | M-L | check.rs warning at 20 elseifs ("very long chains are fragile") | |
| r86_r74_leftovers §1 | An actor held by a script's PlayGroup (mobile flag bit 28): does its last velocity go on (r88 §2: nothing found that zeroes it), and what does it do when killed (its death group is never asked for)? | M | 77_wg_ai.js `scripted` | L |
| r10 §5 | Does `ref.var` work on a ref in an unloaded cell that still has a script block in the data handler's cell list? | L | | |
| r43_script §3 | Fall: what the actor's vfunc +0x50 called with 1 does (fall / knock-down handling assumed). | M | | |
| r22 §2 | What a negative stack count means past the readers (AddItem with a negative count flips the stack sign). | M | | |
| r46_todo §2; r43_script §2.5 | The placed ref's script instance (0x4e7050) is created at placement; does its script first run on the next script pass? | M | 73_wg_scripts.js `placeatme` | |
| r72_guesses_and_rows §5; r74_todo_guesses §2.1 | Which kinds of object hang under the world object root (they block PlaceAtMe) and which under the pick root. r74: a spot per copy, the earlier copies in the world (done in `placeSpot`, a static's copies block). Left: what the level ray 0x6f3050 meets on a fresh copy (bounds or triangles), and the ray down landing on earlier copies (M): TODO.md "PlaceAtMe's spot" | M | 73_wg_scripts.js `placeatme`, `placeCopyHit` | L |
| q4_q5_script_runtime §Q5 | Where plugin INFO text, BOOK text and record names are loaded with a size (probably table-driven); no run-time limit was found. | M | verify.rs:429 (INFO 512), verify.rs:413 (BOOK 29000) | |

## Dialogue, the journal and books ([dialogue_and_journal.md](dialogue_and_journal.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r73 | The CS's new-INFO PC rank (here -1); the rest settled by r91 §1 (TODO.md "PC rank with no PC faction") | M | editcore dialogue.rs `new_response` |  |
| q3_q6_dialogue_load §"Matching IDs" | Which record tags the CS's global object table (FUN_0049a390) holds, so "Matching IDs" covers exactly them | unread | verify.rs `object_tags` | |
| r10 §4 | Does the "Dialogue CompileAndRun" compile (mode 2) go on after a bad statement (retry loop at 0x4f737d) or abort? | L-M | | |
| r10 §4 | Is there really no per-function restriction on result scripts (no mode-2 deny list beyond the mode==1 tests)? | M-L | | |
| r14 §1 | Sticky delete: does any code path clear INFO bit 5, or does a redefinition without DELE always stay deleted? | M-H | dialogue.rs `resolve` | L |
| r14 §3; OPEN.md (r14 49) | Is the global dialogue list (world +0x3c) that hyperlink marking walks in load order (list append unchecked)? | M | dialogue_graph.rs `matches`, 52_wg_dialogue_views.js | L |
| r14 §3 | Display-time link rule: a live link only when the speaker has a passing response and the player knows the topic | M-H | dialogue_graph.rs `segments`, `links_of` | L |
| r8; r9 §2 | Voice topic table address: 0x793328 (r9, 8-byte entries) or 0x79332c (r8) | L | | |
| r52_dialogue §1.2 | PC Clothing Modifier (function 42): summed value of worn armor and clothing, read through a mislabeled slot | M | | |
| r52_dialogue §5 | Lip sync reads levels as mono: does a stereo voice file index at half speed? | M | | |

## NPC and creature AI ([ai_and_actors.md](ai_and_actors.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r71_theft_and_stairs §5 | What held up the NPCs Static saw on stairs (the path-grid replay finds no fault in the rays; `room`'s push is suspected): needs a look in Play | M | 77_wg_ai.js `room`, 73_wg_scripts.js `stepTo` | H |
| r42_fight §2.4 | How the flee endings (fFleeDistance without sight, Flee 0 drop, 3 s re-decision) combine in play | M | 77_wg_ai.js `flees` | |

## Combat ([combat.md](combat.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r39_down 1b, "Remaining" | KnockOut group's key names and positions (Start, Loop Start, Loop Stop, Stop inferred from the mode code); KnockDown group length (animation data) | M-H |  |  |
| r39_wear 1.1, 5 | Would a creature carrying a weapon entry wear it? | L |  |  |
| r39_ranged 1, 4, 7 | The doubled thrown damage (own chop added as ammo) rests on one read (the reach is settled by r88 §7) | H-M | 92_wg_combat.js thrown |  |
| r39_spells 1.1 | The option byte [*0x7c67e0 + 0xb375] that presets the combat mode and stops the potion / spell / item scans (r87 §6: the byte is set only while a game is saved, loaded or started) | L |  |  |
| r40_combat 2.4; r58_open 17 | With the 3 s re-decision pulse, how often do the mode-specific buffs (Levitate, Sanctuary, Shield, Chameleon, Invisibility) actually fire? | M | 92_wg_combat.js pulse |  |
| r40_combat 2.5, 6 | Repeat-casting of mode 8 / 6 until magicka 0 rests on a byte-pattern search for other writers of +0x20 / +0x28 | M-H | 92_wg_combat.js |  |
| r39_backlog U7 | Book text bytes 0x80-0xFF: valid only if the CRT's isalnum accepts them (locale dependent) | unresolved | verify.rs:795 |  |

## Crime, guards and stealth ([crime_and_stealth.md](crime_and_stealth.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r50_stealth §1.2 | Who reads the observer's flag bits 29 and 30 that the sneak roll sets? | L | | |
| r74_todo_guesses §3; r89_play_guesses §4 | Line of sight (settled: both faces block, land every 128 units; the app's step is 64). Left: combat's ranged heights (0.7 / 0.05 of height, not given to `los` yet) and other writers of +0x2c | M | `73_wg_scripts.js` `los`, `headOf`, `landIn` | |
| r50_stealth §4 | That no path other than the ordinary combat flee makes a witness run from a crime | M | | |
| r52_dialogue §7.1 | The vanilla wording and INFO ids of the guard's arrest greeting and its Choice lines (the load order read had mods over some guard lines) | M | `95_wg_play_talk.js` | |

## Magic ([magic.md](magic.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r45_magic §2; r90_magic_and_player §1 | Effect flag 0x2000, set for Chameleon alone and tested nowhere: what is it for? | L |  |  |
| r30 §1 | A script Cast's release (0x52f790's skips settled by r90 §1): is it the cast animation's key; a dead or dying caster cancels | M | 73_wg_scripts.js Cast (animation delay not modeled) | L |
| r52_magic §"Slow Fall (0x45f840, updateConstantVelocity 0x55e7a0)" | Slow Fall above 200: how the bobbing looks in play | M | 71_wg_walk.js jump | L |

## The player: movement, cameras, skills and character creation ([player_and_progress.md](player_and_progress.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r45_magic §4; r39_backlog §S1 | Movement bits 0x1000 / 0x4000: "jumping" and "falling" are Astra's names; the code only shows both as airborne bits the jump refuses | M | 71_wg_walk.js | L |
| r74_todo_guesses §6.5; r87_storm_breath_witnesses §5 | The breath window (settled, the red, the sine and the frame art included): is the label's default color `color_normal`, and does the HUD build a fourth 65 x 12 bar as well (r50_ui §2)? | M | 95_wg_play.js `drawBreath` | L |
| r50_play_research §4 | Nothing beyond the `player` record's shirt, pants and shoes is added at the start; the release fee is a dialogue result | M | | |

## Items, services and leveled lists ([items_services_and_lists.md](items_services_and_lists.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r30 §5; r72_guesses_and_rows §3 | App: torch only at night outdoors from 20:00 to 6:00 with the dusk ramp (10, 30, 50, 70, 90%, a step each 0.06 hour), an interior torch when the cell's ambient sum is under 0.8 at any hour and sleeping is allowed there, and the first light in inventory order (any light, unpatched) | H | viewcore/src/npc.rs `choose_kit` | |
| r37 §3 | App: `auto_equip` and `choose_kit` differ from 0x4d9a20 (weapon pick, rings, raw rating, beasts, shield); one pass for both | H | commands.rs `auto_equip`, npc.rs `choose_kit` | |
| r65_leveled_spawns §1 | Disabled lights and activators get their 3D and stay hidden | M | | |
| r65_leveled_spawns §2 | A leveled item placed in the world shows nothing (no mesh) | M | 95_wg_play_spawn.js | |
| r65_leveled_spawns §3, §4 | After Dispose of Corpse the body's time runs on, so the scan frees the list and a respawning body lives again when its time is up | M | 95_wg_play_spawn.js | |
| r58_open §13 | App: containers with the Respawns flag lose their changed contents at the month's turn when `MonthsToRespawn` reaches 0 (missing in Play as of r58_open) | H | Play | |

## Animation and NIF models ([animation_and_nif.md](animation_and_nif.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r19 §5; r24 §4 | Do any per-class NIF block loaders compare against a version loaded from the stream (the immediate-compare scan cannot see that)? | M-H | gardenfell-nif | L |
| r6 §1 | A failed NIF load: is the mesh always skipped (not partly loaded) at every caller? Checked on 0x4083d0 only. | M | | |
| r6 §1 | CS NIF header and version logic (0x5ae080): same as the game's? Strings match; logic not decompiled. | M | | |
| r26 §1 | A bare-shape root (no NiNode): does its own transform apply under the wrapper node? | L | viewcore nif.rs `node_trafo` | L |
| r44_anim §3b | Bounding-box nodes: what does virtual +0x98 do on the nodes listed at 0x789498 (0x472b70)? | M-L | | |
| r44_anim §3b | General mesh loader: really no stripping of NiStencilProperty or rewriting of property flags? | M | | |
| r28 §2 | NiSortAdjustNode SUBSORT: is the node's sub-accumulator (+0xb4) the same alpha accumulator class? | M | 06_gl.js sort groups | L |
| r28 §2; r27 §1 | The geometry's DisplayInternal "register, else render" (inferred from both ends, not read). | M-H | | |
| r45_classes §1.2 | Vtable slot 1 (+0x04) role: type query? | L | | |
| r44_anim §3b; OPEN.md (TODO Creature; r19) | Skinning: NiSkinInstance / NiSkinData loaders and the bone-name lookup (0x410b00) | unread | viewcore, gardenfell-nif | L |
| r44_anim §3b; r44_anim §"Open items" | Creature groups missing in its own file: fallback to its base's animation; does a Biped creature use the NPC skeleton? | L | viewcore | L |
| r44_anim §3b | NPC skeleton per race / sex from BODY records (not re-read) | M | viewcore npc.rs | |
| r28 §"What a slot is"; r40_mcp_a (fix 132) | Does the unpatched SplitSkeletonBodyParts also drop all three sequences when one list matches no bone (r28 read the Code Patch build)? | M | viewcore anim.rs | L |
| r24 §3a | Sequence activation: is the root's controller parked in the manager (+0x2c) so its translation is not applied, and the root motion read separately? | M | | |
| r19 §4; r52_anim §"Still unread" | A looping movement group with no Loop keys: does it default Loop Start := Start, Loop Stop := Stop (r19's reading)? | M | viewcore anim.rs `windows` | L |
| r44_anim §1b | Movement word bits 8, 11, 12, 13 (walk fallback, swimming, airborne) | M | 77_wg_ai.js | L |
| r44_anim §1b | `GetMovementGroupStanceOffset`: stance offset mapping not re-read | M | | L |
| r52_misc §8; r29 §6 | OpenMW's torch / shield rule (one left-hand slot, torch at night or dark interiors) as described | M | viewcore npc.rs | L |
| r83_open_rows §7 | What sets the settings flag +0x24 bit 0x10000 that forces animation rate 1.0 (no writer found) | L | | |
| r85_data_rows §3 | Has the arm camera a light of its own? None was found; the arms are lit as any reference | M | | |
| r62_first_person §2 | Arm camera identity (import field names shifted by one) and clear flags 6 = keep colour, clear depth and stencil | M | | |
| r77_open_rows §3 | Paper doll: do a readied lockpick or probe leave the off hand its shield or light? | unread | 95_wg_play_menus.js `figure` | L |
| r63_paper_doll §4 | Shape of the window element the 512 x 512 picture is stretched to | M | 95_wg_play_menus.js `figureFrame` | |
| r63_paper_doll §6 | The stock skeleton file's Inventory group times vs the visibility windows of a skeleton's own shapes | M | viewcore npc.rs `&figure` | |
| r74_todo_guesses §4.4; r87_storm_breath_witnesses §4 | Storm wind on the walk (settled: unit ways, and at the water's surface any wind and a drift, not coded). Left: whether it is meant in the air or flying (no test seen), and the surface test's depth for actors that are not people | M | 77_wg_ai.js `stormWalk`; 06_gl.js `_walkStep` | L |

## Sky, weather and rendering ([sky_weather_and_render.md](sky_weather_and_render.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r23 §3 | Unit of dt in the weather transition step (world +0x2c): seconds assumed | M | 25_sky.js (no crossfade yet) | L |
| r43_sky §2; r52_sky §4 | Per-weather colour blenders 0x443350..0x443df0 vs `lerpSun*`/`lerpFog*` 0x442bd0..0x443ed0: exact roles and names not re-read | M |  | L |
| r27 §3; r23 §2 | Is the "SunGlare" quad (+-200, tx_sun_flash_grey_05) attached and drawn at all? r27 found no attach call; r23 put it under the sunVisNode with the disc's colour and alpha | M | 25_sky.js glare | L |
| r43_sky §3 | Glare fader fade rate (about 4 per second) after the occlusion test | M | 25_sky.js glare | L |
| r43_sky §3 | Star vertex alpha 0x43d5f0: halo vertices (grey 245) alpha 0 | M |  | L |
| r43_sky §3 | Star dome rotation multiplier chain (hour/24 x pi/2 + fmod(daysPassed, 4) x 0.25 x 2pi), read from disassembly only | M-H | 25_sky.js | L |
| r43_sky §4 | Rain's code defaults (diameter 300, height 150..200, entrance 5, max 200, land fog depth 1.5) and the pools from 0x43c030 were not re-read (the spawn rule is: r69_open_rows §6) | M-H | 43_wg_rain.js, 44_wg_precip.js | L |
| r77_open_rows §7 | Rain and snow have no depth test and are drawn after everything solid: do they show over nearer walls and roofs in the game (look at it)? | M | 44_wg_precip.js | L |
| r75_play_plan_and_open_rows §6.1, §6.4 | A blight storm's blight sits in the player's list with nothing started (0x52c9b0 never runs for it): does anything ever start its effects (the save's own spell and active-magic records were not checked)? Also the add's refusal of a spell already carried, and AddSpell starting one already in the list (TODO.md "Blight storm disease") | M | 95_wg_play_fight.js `blightStep`, `startIll` | L |
| r23 §1 | Fog depth to distance: sign of the near term; what "far" is for the main camera | M | 25_sky.js `openmwFog`, `underwaterFog` | L |
| r23 §4 | Water plane: no per-frame material change found (not every caller checked) | M | 26_water.js, 06_gl.js | L |
| r23 §4 | The pixel-shader "NVWater" water path | unread | 26_water.js | L |
| r26 §4 | A shape with no vertex colours in its data under a NiVertexColorProperty (expected: nothing to use) | open |  | L |
| r58_open §29 | Cell ring bit 0x80 = north-east (by the pattern) | M |  | L |

## Menus, HUD, load screens and videos ([ui_menus_and_video.md](ui_menus_and_video.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r50_play_research §2.1 | Do all four FindFirstFile calls in `initLoadScreens` use the same pattern (0x787938) for both passes? | M | 95_wg_play.js load screen | L |
| r50_play_research §2.2, §"Unread (topic 2)" | How the splash looks on non-4:3 screens (full-screen quad, stretched; a widescreen patch could change it) | unread | 95_wg_play.js load screen | L |
| r50_play_research §2.3 | The loading bar centered (0.5, 0.5) when `MenuNotify3` is up: read once | M | 95_wg_play.js load screen | L |
| r50_ui §2 | The nesting of the HUD bars' block (`MenuMulti_fillbars_layout`) and how its rows place it | M | 95_wg_play.js HUD | |
| r75_play_plan_and_open_rows §1 | Where tile flag 4 is set (taken to be "laid out for barter": first in the order, `menu_icon_barter`) | M | 95_wg_play_menus.js, 95_wg_play_services.js | L |
| r58_menus §7 | Which pictures the frame and scroll NIFs name (taken from the texture names) | M | | |
| r58_menus §1.4, §7 | The code page table 0x775a3c for bytes above 127 (Windows-1252 to page 437): listed as not read in full | M | | |
| r64_maps §1 | The map light's direction sign (from the west, 45 degrees up) | M | `06_gl.js` `mapPicture` | |
| r73_reading_list §2.4 | A drop onto the world (settled: the ray through the cursor, iMaxActivateDist long, the 0.5 normal test, the player's position, turned, bound items refused, OnPCDrop, not while bartering; done in `drop`, `landing`). Left: the player flag bit 21 that skips the fall-back; which shapes "skinned" leaves out and which normal the pick reads (0x590560); the height passed for "half height" (0x58f810); which box's depth raises it and whether x and y turn are copied (0x49b090); how a bound item is told; whether a stack is one reference (TODO.md "A drop onto the world") | M | 95_wg_play_menus.js `landing`, `settle`, `lift`, `boundItem` | M |

## Sound ([sound.md](sound.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r44_anim §1f; r16 §5d | Meaning of the foot-sound skip for actor+0x10 bit 10 (werewolf flag) while running with no weapon drawn; r16 had read that bit with the run bit as the sneak change | L | 91_wg_animsound.js | |
| r44_anim §1f | The key-volume factor world+0xb4ec -> +0x60 applied when the cell's flag bit 1 and a global bit are set ("interior volume mult"): its name and condition | L | | |
| r44_anim §1f | How the sound manager's distance gates animation sound events when the camera is far | M | | |
| r52_dialogue §5 | Lip sync levels are read as mono: does a stereo voice file index at half speed | M | | |

## The Construction Set's editor tools ([cs_editor.md](cs_editor.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r68_cs_editor | Whether opening the NPC dialog changes a loaded disposition over 100 (its edit box holds 0..100, OK 0..255) | M | 50_wg_editor_record.js `CS_RANGES` | L |
| q2_q7_limits §Q2 | Clamp calls whose dialog and field are not identified: 0x427 0..100 (0x420cd6); 0x400 0..2^31-1 (0x4210ac) | M | 53_wg_record_forms.js | |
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
| r42_cs §3, §6 | Render window selection box and snap-to-angle code paths not located | L | Editor | L |
| q7_pathgrid_keys | Path grid drag: X/Y lock and Z vertical inferred from the move helper's flags (0x403ad0 not decompiled); no auto-link on right click inferred (callee 0x403396 not decompiled) | M | 54_wg_pathgrid_edit.js | |
| r2_load_prefs §6 | Fix invalid points: which point of an exact duplicate pair is removed (the later one in the loop) | M | verify.rs `path_grid` | L |
| r2_load_prefs §6; r3 §5 | Fix invalid points marks the grid modified (vtable +0x14) when it fixed any; r2's "a grid loaded only for the test is unloaded" against r3's walk, which loads none | M | | L |
| r25 §R25-7; r23 §5; r13 | Landscape brush: radius x 128, falloff, 640-unit fade, 5080 skip and Land Mult x 4.0 read in part; vertex-colour and texture strokes not read; the first stroke (r23 reads DATA 9, no VCLR, no VTEX; r25 still calls it unanswered) | M | 67_wg_land.js; 72_wg_landbrush.js; places.rs `flat_land` | L |
| r42_cs §7 | Object Window: the Body Part "Part" header, the headers at 0x69437c, 0x6944d4, 0x694558, the header indexes from 8 up, and the centred flags of Creature Type and Weapon Name | M | columns.rs | |
| r42_cs §"Filter (M)", §7 | No text filter box in the 1.2 Object Window (inferred from the proc having no edit-control handling) | M | 50_wg_editor_objects.js | |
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
| r40_mcp_a A | Fix 141: the per-function token widths other than Random's (Random's settled by r74) | M | `check.rs` `game_bugs` | |
| r40_mcp_a A; r37 §2 | Console 0x5028a0: is the replaced flag-0x400 toggle ToggleCollisionBoxes; what the ToggleWater rewrite does | M | | |
| r40_mcp_a A | GetWaterLevel (fix 83): what the patch's call to 0x51d760 changes | M | | |
| r40_mcp_a B; r32 "Open" | Fix 6: the fortify totals (0x78a420) and the 0x749408-kind exception, read at M-H | M-H | (not modeled) | |
| r40_mcp_a B | Fix 8: the exact calm test (handler value vs effect +0xc) before StopCombat | L (fix H) | | |
| r40_mcp_b; r47_review | Fix 24: the extra magicka restoratives (0x736da0, item kinds 0x51, 0x4c) and the limit used | M | `92_wg_combat.js` | |
| r40_mcp_a D | Fix 1: the MCP save signature (hash of "Hrnchamd"), 0x4e5560's flag and 0x495690's list tweak (fix 1 or 102) | M-H / L | | |
| r32 "Done" | Fix 189 (land above 32767 units): not read in code | unread | `verify.rs` `land_too_high` | |
| Play 2026-12-28 | The numbers of the 14 fixes that have none (code_patch.md 10.2, "-") | unread | | L |
| Play 2026-12-28 | Fix 32: how a Water Walking caster who rises out of the water lands with the old fall height (+0x22c, 0x5295d0) | M | not in Play | L |
| Play 2026-12-28 | What fixes 27, 29, 39, 131 and 187 change on screen | L | | L |

## The Ghidra project: names and maps ([ghidra_project_names.md](ghidra_project_names.md))

| Source | Question | Conf. | App | Pri. |
|---|---|---|---|---|
| r42_cs §0 | The CS Cell View's interior/exterior switch: how it works (the window proc is 0x40efa0, template 175, found by r46_tables; the switch itself is unread) | open | | L |
| r46_tables §Table B | Dialog calls whose template id is a register (`GUESS_OpenNewObjectDialogForTab`, `OpenObjectEditDialogFromRow`, the render window creator) and object-edit tab pages that share a generic proc: which template each serves | open | | L |
| r46_tables §Table C | Menu commands not paired with a worker: Go To Cell, Compare Dialogue Conditions, Test/Fix All PathGrids, 0x4731f0 (Landscape Editing 40191 and Edit Cell Path Grid 40194); the compare-tree handlers of the render window 0x45a3f0, object window 0x451320 and script edit 0x42c6c0 were not extracted | open | | L |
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
