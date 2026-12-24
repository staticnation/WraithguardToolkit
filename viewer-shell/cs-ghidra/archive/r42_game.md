# r42: coverage map of /Morrowind.Original.exe

Program: `/Morrowind.Original.exe` (x86, base 0x400000). Read-only: only find_functions, get_functions (signature, callers, callees, decompiled text), search_strings and list_open_programs were called; nothing in Ghidra was changed.
Names file: `r42_game_names.tsv` (279 proposals: 109 high, 156 medium, 14 low; every address is currently `FUN_`).

## 0. The key finding: borrow names from `/Morrowind.exe`
`/Morrowind.exe` (the patched build) has 511 role names in app code; Original has about 250. Same layout: every address I compared has the same function start, size (24 of 27 sampled, the rest differ by a few bytes) and callers. `mcp_changed.txt` (the Code Patch diff list) says 70 of the 207 not-yet-carried names sit on functions whose bytes the patch changed (flagged in the role column; role unchanged, details such as 0x5028a0 and 0x505770 differ more than the rest). 0x50e588 (`SelectCompileAndRunScriptSlot`) has no function in Original and is left out. 207 rows are that carry-over (names written by earlier runs in Morrowind.exe); 72 are new (anchors: error strings, named neighbours, earlier r22-r40 notes re-checked by caller lists).
No call was available to find references to a string, so the string anchors below come from decompiled text of a few functions, not from a full xref sweep. That limits this run's new names.

## 1. Counts
Ghidra: 11570 functions (254 external). 11316 real:

| group | count |
|---|---|
| SEH unwind stubs `Unwind@...` (from 0x727cb0 up) | 3214 |
| still `FUN_` | 7720 |
| `thunk_FUN_` (jump stubs) | 88 |
| other named stubs/imports/CRT (VerQuery, DirectX create, malloc, ftol, ...) | about 40 |
| named app code (0x401000-0x65ffff) | about 250 (3%); 69 `GUESS_`, 5 auto (`lpStartAddress_`, `lpDialogFunc_`, `_PtFuncCompare_`) |

So about 250 of roughly 4700 app functions at 0x401000-0x66ffff carry a role name (5%). With this TSV: about 460 (10%).

Named share by 0x10000 bucket (FUN_ count left / named now / share; from the names file, so approximate +-5):
0x40 203/4/2%; 0x41 102/0; 0x42 160/1; 0x43 117/0; 0x44 88/0; 0x45 140/3; 0x46 112/14 (11%); 0x47 150/12; 0x48 140/1; 0x49 177/5; 0x4a 212/6; 0x4b 148/0; 0x4c 109/0; 0x4d 131/2; 0x4e 193/9; 0x4f 129/2; 0x50 128/8; 0x51 113/5; **0x52 122/35 (22%); 0x53 124/40 (24%); 0x54 100/31 (24%); 0x55 88/36 (29%); 0x57 92/21 (19%)**; 0x56 145/10; 0x58 169/0; 0x59 71/2; 0x5a 62/0; 0x5b 75/0; 0x5c 67/2; 0x5d 79/0; 0x5e 66/0; 0x5f 67/0; 0x60 73/1; 0x61 56/2; 0x62-0x6b 0 named of about 1750; 0x6c 258/3; 0x6d 300/0; 0x6e 338/0; 0x6f 341/0; 0x70-0x74 1008/0 (mostly library and engine code).
Only the actor/AI/combat/projectile block 0x52-0x57 is well covered; everything else is under 12%.

## 2. Subsystem map (what the unnamed bulk is)
- **0x401000-0x41ffff core and world**: stat objects, GMST getters, global scripts, game date, camera, main frame loop (`RunMainFrame` 0x41aaf0), start cell load. Vector/refcount helpers: 0x4057e0 sets three dwords, 0x40a7e0 copies them, 0x404630 and 0x40a880 are NetImmerse smart-pointer releases (decrement +4, virtual delete at zero), 0x408b30 and 0x40cde0 are empty default-virtual stubs. 0x40ff20 returns the player via world+0x5c (1739 callers).
- **0x420000-0x42ffff**: window/display start-up (loader thread entry, display-mode filter), INI reads.
- **0x430000-0x44ffff sky, weather, sun, fog**: weather manager, per-frame driver 0x4100d0 (calls the already-named ComputeSkyColor/AmbientColor/SunColor/UpdateSunPosition/ComputeStarAlpha/ComputeLandFogDepth), weather blend helpers 0x43ec20/0x443290, moon texture and "Weather %s texture not found" in 0x4415e0, underwater toggle 0x440af0.
- **0x450000-0x46bfff magic runtime**: active spell list (0x454a60-0x455880), the effect-handler table (handlers named 0x45ff20-0x462cc0, table at 0x7884b0, effect ids 14..98 including 0x463100), resist roll 0x517e40.
- **0x46c000-0x4a0000 animation, audio, scripting support, archives**: root motion, footsteps, head tracking (0x46ba30-0x46f910), animation groups (0x470df0, 0x492c70), text expression evaluator (0x478620/0x4790e0), warning/log (0x476e20, 0x477400), BSA/archive lookup and path resolve (0x47a600-0x47a960, 0x493580-0x493dd0), mesh loader (0x47d0c0, caller of the NIF loader 0x4083d0), sound manager (0x48b000 per frame, 0x48c0d0 remove, 0x48c2b0 AddTmpSound), list helpers 0x47e360-0x47e7d0.
- **0x490000-0x4bffff records and inventory**: equip/unequip 0x4958b0-0x496710, inventory add/remove (0x497cd0, 0x499550), armor rating 0x4a0fd0-0x4a1120, race, faction reaction (0x4ad6c0-0x4ad7c0), spell cost (0x4aa700, 0x4aa950), dialogue INFO (0x4ae7a0-0x4b2f80: conditions, response pick, hyperlinks, topics, voice), plugin chunk IO (0x4b6880 read, 0x4b6ba0 write "Write Error in TES file").
- **0x4c0000-0x4effff world loading**: base animation files (0x4c27c0), land (index buffer, height query, layers 0x4ca3c0-0x4cead0), leveled lists (0x4d0bd0), NPC record load (0x4d6350, 3157 bytes), body part pick, cell record load (0x4dcbb0, 0x4de380), reference object methods and flags (0x4e4ce0-0x4eee10).
- **0x4f0000-0x50ffff script engine**: bind, read locals, evaluate conditions, `ExecuteScriptStatements` 0x5028a0, opcode dispatcher 0x505770 (35 KB; table 0x50d648), actor getters 0x50f590-0x50f900.
- **0x510000-0x51ffff spells and water**: active-spell tick 0x514380, per-effect application 0x516d90, projectile spawn 0x5165b0, impact 0x5175c0, touch 0x517b40, water plane 0x51bb30 (+0x51d790 node, 0x51e240 tiles).
- **0x520000-0x55ffff actors, AI, combat** (best covered): see r38-r40 notes.
- **0x560000-0x57ffff player and projectiles**.
- **0x580000-0x5bffff UI toolkit**: 0x581440 is the menu property lookup (string "Menu Error: Memory pointer corrupt"); 0x581f30 dispatches menu events; 0x581130/0x581400/0x581210/0x5813c0/0x582de0/0x583b60/0x588980/0x588be0 have 300-1250 callers each (element and property accessors). Not named further.
- **0x590000-0x63ffff menus and UI screens**: tooltip, dialogue, barter, inventory, journal, map, stats, enchanting, training, travel, rest, level up, load/save menus. Only 0x590d90 tooltip, 0x595370, 0x5cd2a0 paper doll, 0x5ce130 inventory refresh and a few more are named.
- **0x64f000 movie playback**; 0x650000-0x66ffff import tables and runtime glue.
- **0x670000-0x6bffff**: not read; strings at 0x74c000-0x74f000 show libjpeg, libpng and zlib are linked, so image/compression code is likely here (inferred).
- **0x6c0000-0x6fffff NetImmerse scene graph and renderer**: 0x6c4460 (12969 callers) inserts into a global hash set (RTTI/registry style); 0x6c2680 is a material alpha flag setter. The 190-340 caller functions at 0x6c-0x6e (NiObject-style virtual stubs) are engine code with no strings.
- **0x700000-0x727bff**: more engine and CRT code (math, containers, MSVC runtime).

## 3. Proposals
`r42_game_names.tsv`: 207 carried names + 72 new. Confidence rule: high only where the name came from Morrowind.exe without a `GUESS_` prefix and the function is unpatched, or where I read the code or an error string here; GUESS_ carry-overs are medium; names resting on an earlier note without my re-read are medium or low.
Cautions: (1) `GUESS_` names are earlier guesses; keep the prefix when applying. (2) Rows marked "bytes differ" are functions the Code Patch rewrote; check against the Original body. (3) 0x4a60b0/0x4a6b70 as lockpick/probe loaders: which is which is not settled (low).

## 4. Remaining gaps, ranked by value for the Preview
1. **0x4f0000-0x50ffff script engine details** (named 16%): the variable binders/readers and the rest of the opcode case bodies hang off 0x505770; function-start names exist only for the top-level pieces. Behavior the Preview simulates; script-case bodies are not Ghidra functions, so they need a table label pass rather than names.
2. **0x430000-0x44ffff sky/weather** (0 named except 8 carried): about 90 unnamed helpers; this run named only the frame driver, blend helpers and fog. Weather transition (0x43ec20 family, 0x4415e0, 0x441990), cloud/rain/snow particle updates and star/moon code remain.
3. **0x4c0000-0x4effff cell and land loading and reference placement** (0.4-4% named): cell object build, exterior cell grid, reference instancing, the cell-loader thread (0x4d51b0 only hints), terrain mesh (0x4cc490).
4. **0x460000-0x4a0000 animation controller** (the 8355-byte UpdateActorAnimation 0x46c860 is named but its 112 unnamed neighbours are not): key time lookup, NIF text key parsing, blend, bone attach, head tracking. Plus NIF loading beyond 0x4083d0/0x47d0c0 (stream reader, node factory live in 0x6c-0x6f, unread).
5. **0x510000-0x51ffff magic**: remaining effect handlers (table 0x7884b0 has about 98 entries, ~35 named), spell cast flow beyond 0x514380 and 0x516d90, summon/bound/teleport/detect effects.
6. **Water and fog render path** 0x51bb30-0x51ffff, 0x488xxx light attach.
7. **0x560000-0x56ffff player** (6% named): controls 0x568910 (6 KB) and its helpers, level up, skill use, werewolf.
8. **0x580000-0x5fffff UI** (about 650 functions, almost none named): lowest value for the Preview except the dialogue (0x5be-0x5c0) and tooltip/inventory screens when cloned behaviour is needed.
9. **0x670000-0x74ffff libraries and engine math**: skip or name by pattern only (libjpeg/png/zlib), not worth Preview time.

## 5. Not done / limits
- No string-to-function xref tool was reachable (the bridge listed `get_xrefs_to` but the harness did not expose it), so I did not sweep the 521 error/debug strings; the string list was read (0x74c000 libs, 0x7746a4 DirectSound/music errors, 0x775a34 UI/cursor, 0x7767xx boot/journal/archive, 0x785xxx renderer and screenshot, 0x7864xx sky load errors, 0x788xxx spell/vfx, 0x789xxx anim/expression/warnings, 0x78a0fc cell loader thread, 0x78a420 sound lists, 0x78a7c4 AI package init, 0x791aa8 animation group action, 0x791c14 worn list, 0x7920xx ownership/script lookup, 0x792a34 enchanting). A follow-up with browser-route xrefs would raise the string-anchored count.
- The 3-of-27 size differences between the two programs mean Morrowind.exe-derived rows were not each re-read in Original.
